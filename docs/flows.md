# Flows

Every path a request can take, drawn. The browser side of each diagram is
planned work — see [README.md](README.md) — and the server side exists today.

Participants used throughout:

| Name | Is |
|---|---|
| Browser | The sheet, the stage and the bar. Not built yet |
| Route | A file under `src/app/**/route.ts` |
| Worker | One instance of the loop in `src/lib/poller.ts` |
| DB | `data/contact-sheet.sqlite` through `src/lib/db.ts` |
| Disk | `data/images/` through `src/lib/store.ts` |
| BFL | `api.bfl.ai` |

---

## 1. The visitor enters their key

This is the first thing that happens, and it does two jobs at once. It proves
the key, and it restarts any work that a container restart interrupted.

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Route as POST /api/session/key
    participant Session as session.ts
    participant BFL
    participant Worker

    Browser->>Route: { key }
    Route->>Session: ensureSession()
    Note over Session: Sets an httpOnly cookie<br/>if the visitor has none
    Route->>BFL: GET /v1/credits with x-key
    alt the key is rejected
        BFL-->>Route: 401
        Route-->>Browser: 401 "That key was not accepted."
    else the vendor is unreachable
        BFL-->>Route: 5xx or network failure
        Route-->>Browser: 502 "Could not reach Black Forest Labs."
    else the key works
        BFL-->>Route: { credits }
        Route->>Session: setKey(sessionId, key)
        Note over Session: In a Map in process memory.<br/>Never in SQLite, never in a log
        Route->>Worker: resumeSession(sessionId)
        Note over Worker: One worker for every node<br/>that is not terminal
        Route-->>Browser: { credits, resumed }
    end
```

The key is checked before it is stored. A key that fails `GET /v1/credits` never
enters the map.

---

## 2. A root generation, end to end

The main path. A prompt goes in, and a stored image comes out.

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Nodes as POST /api/nodes
    participant DB
    participant Worker
    participant Stream as GET /api/nodes/:id/stream
    participant BFL
    participant Delivery as delivery.bfl.ai
    participant Disk
    participant Img as GET /i/:imageId

    Browser->>Nodes: { prompt }
    Nodes->>DB: INSERT node status='Pending'
    Nodes->>Worker: ensureWorker(row)
    Nodes-->>Browser: 201 { node }
    Note over Browser: The frame appears on the sheet<br/>before the vendor knows about it

    Browser->>Stream: EventSource on the new node
    Stream-->>Browser: event: state — the row as it is now

    Worker->>BFL: POST /v1/flux-2-pro { prompt, disable_pup: true }
    BFL-->>Worker: { id, polling_url, cost, input_mp, output_mp }
    Worker->>DB: UPDATE task_id, polling_url, cost_credits, input_mp, output_mp
    Note over Browser: The price is on the card now,<br/>and the image does not exist yet

    loop every 500 ms
        Worker->>BFL: GET polling_url
        BFL-->>Worker: { status: "Pending", progress: null }
        Worker-->>Stream: status event with elapsedMs
        Stream-->>Browser: event: status
    end

    Worker->>BFL: GET polling_url
    BFL-->>Worker: { status: "Ready", result: { sample, prompt, seed } }
    Worker->>Delivery: GET the signed URL
    Note over Worker,Delivery: Immediately. The URL dies in ten minutes<br/>and it never reaches the browser
    Delivery-->>Worker: the bytes
    Worker->>Disk: write data/images/i_xxx.jpg
    Worker->>DB: INSERT image row
    Worker->>DB: UPDATE node image_id, effective_prompt, seed
    Worker->>DB: UPDATE node status='Stored', finished_at
    Worker-->>Stream: done event with the full row
    Stream-->>Browser: event: done, then the stream closes

    Browser->>Img: GET the stored image
    Img-->>Browser: the bytes, cached for a year
```

Three details worth holding on to:

1. The node row exists before the vendor knows about it. That is what keeps a
   frame on the sheet when the submit has to be retried.
2. `cost`, `input_mp` and `output_mp` arrive with the `POST`, not with the
   image. The card shows a price while it is still generating.
3. The file is written before the image row. A row whose file is missing would
   draw a broken frame. A file with no row is only wasted disk.

---

## 3. The 429 asymmetry

The same status code means two opposite things, and getting it backwards costs
real money. The vendor states both halves.

```mermaid
sequenceDiagram
    autonumber
    participant Worker
    participant BFL

    Note over Worker,BFL: Case A — 429 on the submit

    Worker->>BFL: POST /v1/flux-2-pro
    BFL-->>Worker: 429 Too Many Requests
    Note over Worker: No task was created.<br/>The frame stays Pending.<br/>error_detail records why it waits
    Worker->>Worker: back off, doubling to 30 s
    Worker->>BFL: POST the same body again
    BFL-->>Worker: 200 { id, polling_url }
    Note over Worker: error_detail cleared

    Note over Worker,BFL: Case B — 429 on the poll

    Worker->>BFL: GET polling_url
    BFL-->>Worker: 429 Too Many Requests
    Note over Worker: The task is still running.<br/>A resubmit here would pay<br/>for a second render
    Worker->>Worker: back off. Never resubmit
    Worker->>BFL: GET the same polling_url
    BFL-->>Worker: 200 { status: "Pending" }
```

The worker separates the two by one test: a node with no `polling_url` is
submitted, a node with one is polled. `pollOnce` never calls `create`.

Concurrency is counted per key across a whole organisation. A visitor's key can
be at the ceiling because of work this app cannot see, so a full queue must
never destroy a version.

---

## 4. An edit

An edit is a generation with a parent. The same endpoint, plus one field.

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Nodes as POST /api/nodes
    participant DB
    participant Disk
    participant Worker
    participant BFL

    Browser->>Nodes: { prompt, parentId }
    Nodes->>DB: SELECT the parent for this session
    alt the parent is not on this sheet
        Nodes-->>Browser: 404 "That frame is not on your sheet."
    else the parent has no image yet
        Nodes-->>Browser: 409 "That frame has no image to edit."
    else the file is gone
        Nodes-->>Browser: 410 "That image is no longer stored."
    else all good
        Nodes->>DB: INSERT node with parent_id
        Nodes->>Worker: ensureWorker(row)
        Nodes-->>Browser: 201 { node }
    end

    Worker->>DB: read the parent row
    Worker->>Disk: read the parent image bytes
    Worker->>Worker: encode as base64, then wrap as a data URI
    Worker->>BFL: POST { prompt, input_image: dataUri }
    Note over Worker,BFL: Measured on 2026-08-21.<br/>An inline data URI is accepted.<br/>No public URL is needed
    BFL-->>Worker: { id, polling_url, input_mp: 1 }
    Note over Worker: input_mp above zero is the vendor's<br/>own proof that the parent image arrived
```

The three parent checks run in the route, not in the worker. A bad parent should
be an answer to the request, not a frame that fails a moment later.

The worker still repeats the check. If the parent image has gone by the time the
worker runs, it raises a final failure rather than retrying for ten minutes,
because no retry can ever succeed.

> **ℹ️ Frontend note — why base64 and not a URL**
>
> The vendor accepts either. Neither URL this app could offer works. Our own
> `/i/{imageId}` is session private and needs a cookie, so the vendor could not
> fetch it. The vendor's own delivery URL dies after ten minutes, while a tree
> stays editable for the life of the session. Inline bytes avoid both problems,
> at the cost of a larger request body.

### The three ways to make a frame

There is one endpoint. The controls differ only in what they put in the body.

```mermaid
flowchart TD
    A[The visitor acts] --> B{Which control}

    B -->|Start a new frame| R["POST /api/nodes<br/>prompt: typed<br/>parentId: null"]
    B -->|Generate| C["POST /api/nodes<br/>prompt: typed<br/>parentId: the selection"]
    B -->|Vary this| V["POST /api/nodes<br/>prompt: the selection's own<br/>parentId: the selection's PARENT<br/>seed: none"]

    R --> R2["A new root.<br/>Nothing above it"]
    C --> C2["A child of the selection.<br/>The selection's image<br/>goes to the model"]
    V --> V2["A sibling of the selection.<br/>The same prompt at a new seed"]
```

Four things this settles:

1. **`Start a new frame` sends what is already typed.** It is the only way to
   make a root once the sheet holds a frame, because the column browser draws
   five columns around one selection and has no state with nothing selected.
   `Edit this` was dropped on 2026-08-23 for the same reason the browser needs
   this button: the composer already sits under the selection, so a control that
   only moved the focus there did nothing the visitor could not see.
2. **`Vary this` takes the selection's parent, not the selection.** That one
   difference is what makes a variation a sibling instead of a child. A vary of
   a root makes another root.
3. **`Vary this` sends no seed**, so the server picks one and returns it.
   Section 5.1 of the specification found `result.seed` in the poll response for
   this reason. Without it a variation cannot be told from a repeat.
4. **A variation repeats the run, not the typing.** It sends the frame's own
   prompt and its `upsample` flag together. Section 5 keeps upsampling off by
   default, so the typed prompt and the prompt that ran are normally the same
   string.

Gate 3 of section 11 — a second edit makes a sibling and both survive — closes
through either path. A second Generate against the same parent gives a sibling,
and so does one press of `Vary this`.

> **Where this comes from.** Section 9 of the specification names the two
> actions and defines a variation as "same prompt, new seed". It does not say
> which parent a variation takes. Sibling is the reading taken here, because a
> variation that took the selection as its parent would send the selection's
> image to the model, which is an edit and not a variation.

---

## 5. A page reload, and a container restart

These two look alike from the browser and are different underneath.

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Nodes as GET /api/nodes
    participant Stream as GET /api/nodes/:id/stream
    participant Worker
    participant DB

    Note over Browser: The visitor reloads the page

    Browser->>Nodes: GET
    Nodes->>DB: SELECT every node for the session ORDER BY created_at
    Nodes-->>Browser: { nodes, hasKey }
    Note over Nodes: This route starts no worker.<br/>It only reads

    Browser->>Browser: build the tree in one pass

    loop for every node that is not terminal
        Browser->>Stream: EventSource
        Stream-->>Browser: event: state
        alt a worker is still running
            Stream->>Worker: attach a listener
            Note over Worker: The same worker.<br/>The frame is never worked twice
        else the process restarted and the key is back
            Stream->>Worker: ensureWorker starts a new one
        else the process restarted and no key yet
            Note over Worker: The worker waits 2 s at a time<br/>until the visitor enters the key
        end
    end
```

**This is a requirement on the frontend, not a suggestion.** `GET /api/nodes`
starts nothing. If the sheet does not open a stream for each unfinished frame,
those frames sit at `Pending` for ever after a reload.

`hasKey` in the response tells the browser whether to ask for the key first.

---

## 6. Serving an image

The simplest route, and the one that makes the whole product work.

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Route as GET /i/:imageId
    participant Session
    participant DB
    participant Disk

    Browser->>Route: GET /i/i_xxx
    Route->>Session: currentSession()
    alt no cookie
        Route-->>Browser: 401
    end
    Route->>DB: SELECT the image row
    Route->>Disk: read the file
    alt the row or the file is missing
        Route-->>Browser: 404
    else the image belongs to another session
        Route-->>Browser: 404
    else
        Route-->>Browser: the bytes, Cache-Control private immutable, one year
    end
```

An image from another session returns 404, not 403. A 403 would confirm that the
id exists.

The long immutable cache is safe because the bytes behind an id never change.
The browser fetches each frame once, and the sheet can hold a hundred thumbnails
without a hundred requests on every redraw.
