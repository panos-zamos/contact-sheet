# Architecture

How the parts fit, why the shape is what it is, and what happens on each path a
request can take. [README.md](README.md) is the component map. The product brief
is [`../mvp.md`](../mvp.md).

---

## 1. The shape in one paragraph

Contact Sheet is a single Next.js process with a SQLite file and a directory of
image bytes beside it. The browser never talks to Black Forest Labs. It posts a
prompt to our server, and our server owns the whole life of that job — the
submit, the polling, the download of the finished bytes, and the storage. The
browser learns what happened over a server-sent event stream, and it draws every
image from our own `/i/{imageId}` route.

Three constraints forced that shape, and section 3 traces each one.

---

## 2. The parts

```mermaid
flowchart TB
    subgraph browser["The browser"]
        sheet["The column browser<br/>components/browser.tsx"]
        composer["The composer<br/>components/composer.tsx"]
        map["The map<br/>components/minimap.tsx"]
        frames["useFrames<br/>lib/use-frames.ts"]
    end

    subgraph server["The Next.js server"]
        subgraph routes["Route handlers"]
            rkey["POST /api/session/key"]
            rnodes["POST /api/nodes<br/>GET /api/nodes"]
            rstream["GET /api/nodes/:id/stream"]
            rimg["GET /i/:imageId"]
        end
        subgraph lib["src/lib"]
            session["session.ts<br/>cookie plus key map"]
            poller["poller.ts<br/>one worker per node"]
            bfl["bfl.ts<br/>vendor client"]
            store["store.ts<br/>image bytes"]
            dbmod["db.ts<br/>schema and handle"]
        end
    end

    subgraph state["State on the volume"]
        sqlite[("SQLite<br/>contact-sheet.sqlite")]
        files[/"data/images/*.jpg"/]
        keys["Key map<br/>in memory only"]
    end

    vendor["api.bfl.ai<br/>Black Forest Labs"]
    delivery["delivery.*.bfl.ai<br/>signed URL, 10 minute life"]

    sheet --> frames
    composer --> rnodes
    map --> sheet
    frames --> rnodes
    frames --> rstream
    sheet --> rimg

    rkey --> session
    rkey --> bfl
    rnodes --> session
    rnodes --> poller
    rstream --> poller
    rimg --> store

    poller --> bfl
    poller --> store
    poller --> dbmod
    session --> keys
    session --> dbmod
    store --> files
    store --> dbmod
    dbmod --> sqlite

    bfl -->|"POST, then poll"| vendor
    bfl -->|"fetch the bytes once"| delivery
```

---

## 3. The three constraints, and what each one forced

### 3.1 The result URL dies in ten minutes

Black Forest Labs returns the finished image as a signed URL under
`delivery.*.bfl.ai`. It expires after ten minutes, sends no CORS header, and is
not meant for end users. A tree of images whose sources expire that fast is a
wall of broken images at minute eleven. So the rule is absolute:

> The moment a task reaches `Ready`, the server downloads the bytes, writes them
> to disk, and returns an identifier for its own route. The delivery URL never
> reaches the browser.

`poller.ts` does this inside the poll, before it marks the node finished.
`store.ts` writes the file **before** the database row, so a row can never point
at a file that is missing.

The download has to happen on the server for a second reason. A browser refuses a
cross-origin response that carries no permission header, so browser code could not
read those bytes even while the URL is alive.

This constraint also rules out a serverless host. The filesystem must survive the
request, because both the SQLite file and the image directory live on it.

### 3.2 A generation takes time and can fail in five ways

The vendor API is asynchronous. A `POST` returns a `polling_url`, and the result
arrives later or never. Two of the terminal states are moderation, which are
ordinary events and not errors — [data-model.md](data-model.md) has the full
machine. So some component must keep asking. That component is a **worker**, it
lives on the server, and there is exactly one per unfinished node.

### 3.3 An edit is a generation with parents

FLUX.2 uses one endpoint for both. `POST /v1/flux-2-pro` with a prompt makes an
image, and the same endpoint with `input_image` set edits one. So there is no
"generate" type and no "edit" type here. There is one `node` table, a node has
zero or one parent, the tree is `node.parent_id`, and nothing is ever deleted.

---

## 4. The worker

`src/lib/poller.ts` is the heart of the server. Read it first.

### 4.1 One worker owns both phases

A node with no `polling_url` has not reached the vendor yet, so the worker
submits it. A node with one is polled. One worker does both, because both phases
share the key lookup, the concurrency ceiling, the back-off and the give-up
clock.

```mermaid
stateDiagram-v2
    [*] --> Sleeping: ensureWorker
    Sleeping --> NoKey: no key for this session
    NoKey --> Sleeping: wait 2s
    Sleeping --> Queued: 24 requests already in flight
    Queued --> Sleeping: wait 1s
    Sleeping --> Submit: node has no polling_url
    Sleeping --> Poll: node has a polling_url
    Submit --> Sleeping: task recorded, wait 500ms
    Poll --> Sleeping: not terminal yet, wait 500ms
    Submit --> Backoff: retryable failure
    Poll --> Backoff: retryable failure
    Backoff --> Sleeping: wait, doubling to 30s
    Submit --> [*]: final failure
    Poll --> [*]: terminal status or Stored
    Sleeping --> [*]: ten minutes gone
```

### 4.2 The 429 asymmetry

This is the most important rule in the file, and it is easy to get backwards.
The vendor states both halves.

| Where the 429 arrives | What it means | What the worker does |
|---|---|---|
| On the submit | No task was created | Send the same body again |
| On the poll | The task is running and is queued | Never resubmit. Poll again later |

A resubmit after a 429 on a poll pays for a second render of the same frame. The
worker separates the two by one test: a node with no `polling_url` is submitted,
a node with one is polled, and `pollOnce` never calls `create`.

Concurrency is counted per key across a whole organisation. A visitor's key can
be at the ceiling because of work this app cannot see, so a full queue must never
destroy a version.

### 4.3 A transient failure is not an outcome

`mvp.md` section 8 states the rule: a full queue must never destroy a version.
The worker keeps the frame on the sheet as `Pending`, writes the reason into
`error_detail`, and tries again for ten minutes. Only a final answer from the
vendor — a 400, a moderation status, or `Error` — ends a frame.

`error_detail` therefore has two meanings, and the status tells them apart. On an
unfinished node it is why the frame waits. On a finished node it is why the frame
failed. `pollOnce` clears the stale value as soon as the vendor answers.

### 4.4 Two counters that look right and are not

1. **The give-up clock measures the worker run, not the age of the frame.** A
   frame resumed after a restart would otherwise fail on its first tick.
2. **The concurrency counter counts requests at the vendor, not workers alive.**
   A worker sleeps between requests, so counting workers would stall all of them
   as soon as the twenty-fifth frame appeared.

### 4.5 The registry lives on `globalThis`

```ts
const holder = globalThis as unknown as { __csPoll?: Registry };
const reg = holder.__csPoll ?? (holder.__csPoll = { handles: new Map(), inFlight: 0 });
```

The same pattern holds the database handle in `db.ts` and the key map in
`session.ts`.

In development, Next.js reloads a changed module without restarting the process.
A value in a normal module variable is created again on every reload, so a second
database connection opens and a running worker is orphaned. `globalThis` is the
one object that survives the reload.

---

## 5. Where the API key lives

The visitor brings their own key. It is posted once to `POST /api/session/key`,
proved with `GET /v1/credits` before it is accepted, and held in a `Map` keyed by
session id in the process memory. It is never written to SQLite, never written to
a log, and never sent to the browser.

A container restart drops every key. The visitor enters it again, and
`resumeSession` restarts every unfinished frame. Nothing is lost except the wait.
That trade is deliberate — a key on disk is a key in a backup.

The session itself is an `httpOnly` cookie holding an unguessable id. It is not
an account, and it has no password.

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
        Route-->>Browser: { credits, resumed }
    end
```

The key is checked before it is stored. A key that fails `GET /v1/credits` never
enters the map.

---

## 6. The stream

`GET /api/nodes/{id}/stream` is server-sent events, not a WebSocket.

The route sends the current node row first, under the event name `state`, so a
client that reconnects does not wait for the next change. A terminal node closes
the route at once. Otherwise it attaches a listener to the worker and forwards
`status`, `done` and `failed`. A comment line every 20 seconds stops an idle
proxy closing a long generation.

### 6.1 A contract the frontend must honour

**`GET /api/nodes` starts no worker.** It reads rows and returns them. Workers
start in exactly three places:

1. `POST /api/nodes`, for the frame just created.
2. `GET /api/nodes/{id}/stream`, for the node being watched.
3. `resumeSession`, called when a visitor enters their key.

So after a page reload, the sheet must open a stream for every node that is not
terminal. If it does not, those frames sit at `Pending` for ever, because nothing
polls them. `hasKey` in the `GET /api/nodes` response tells the browser whether to
ask for the key first.

---

## 7. A generation, end to end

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
        BFL-->>Worker: { status: "Pending" }
        Worker-->>Stream: status event with elapsedMs
        Stream-->>Browser: event: status
    end

    Worker->>BFL: GET polling_url
    BFL-->>Worker: { status: "Ready", result: { sample, prompt, seed } }
    Worker->>Delivery: GET the signed URL
    Note over Worker,Delivery: Immediately. The URL dies in ten minutes<br/>and it never reaches the browser
    Delivery-->>Worker: the bytes
    Worker->>Disk: write data/images/i_xxx.jpg
    Worker->>DB: INSERT image row, then UPDATE node to 'Stored'
    Worker-->>Stream: done event with the full row
    Stream-->>Browser: event: done, then the stream closes

    Browser->>Img: GET the stored image
    Img-->>Browser: the bytes, cached for a year
```

Three details worth holding on to:

1. The node row exists before the vendor knows about it. That is what keeps a
   frame on the sheet when the submit has to be retried.
2. `cost`, `input_mp` and `output_mp` arrive with the `POST`, not with the image,
   so the card shows a price while the frame is still generating.
3. The file is written before the image row. A row whose file is missing draws a
   broken frame. A file with no row is only wasted disk.

### 7.1 An edit

An edit is the same path plus one field. `POST /api/nodes` takes a `parentId`,
and the route checks it before inserting anything: a parent on another sheet
answers 404, a parent with no image yet answers 409, and a parent whose file is
gone answers 410. A bad parent must be an answer to the request, not a frame that
fails a moment later. The worker repeats the check and raises a final failure,
because no retry can succeed.

The worker reads the parent bytes and sends them as a base64 data URI in
`input_image`. Measured on 2026-08-21: an inline data URI is accepted. Neither
URL this app could offer works — `/i/{imageId}` needs a cookie the vendor does
not have, and the delivery URL dies in ten minutes while a tree stays editable
for the session. `input_mp` above zero is the vendor's own proof that the parent
image arrived.

### 7.2 The three ways to make a frame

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

1. **`Start a new frame` sends what is already typed.** It is the only way to
   make a root once the sheet holds a frame, because the browser draws five
   columns around one selection and has no state with nothing selected.
2. **`Vary this` takes the selection's parent, not the selection.** That is what
   makes a variation a sibling instead of a child. A vary of a root makes another
   root.
3. **`Vary this` sends no seed**, so the server picks one and returns it.
4. **A variation repeats the run, not the typing.** It sends the frame's own
   prompt and its `upsample` flag together.

`mvp.md` section 9 defines a variation as "same prompt, new seed" and does not say
which parent it takes. Sibling is the reading taken here: a variation parented on
the selection would send the selection's image to the model, which is an edit.

### 7.3 Serving an image

`GET /i/{imageId}` answers 401 with no cookie and 404 when the row or the file is
missing. An image owned by another session also answers 404 and not 403, because
a 403 would confirm that the id exists.

The bytes go out with `Cache-Control: private, immutable`, for a year. That is
safe because the bytes behind an id never change, so the sheet can hold a hundred
thumbnails without a hundred requests on every redraw.

Demo mode does not use this route. The seven prepared images are committed files
under `public/demo/`, served with no session and no database row. `imageHref` in
`src/lib/frame-view.ts` is the only place that knows a demo id from a stored one.

---

## 8. Module map

```mermaid
flowchart LR
    route_key["api/session/key"] --> session
    route_key --> bfl
    route_key --> poller
    route_nodes["api/nodes"] --> session
    route_nodes --> poller
    route_nodes --> store
    route_nodes --> ids
    route_nodes --> db
    route_stream["api/nodes/:id/stream"] --> session
    route_stream --> poller
    route_stream --> db
    route_img["i/:imageId"] --> session
    route_img --> store
    poller --> bfl
    poller --> store
    poller --> session
    poller --> db
    store --> db
    store --> ids
    session --> db
    session --> ids
```

`db.ts` is the only module that imports `better-sqlite3`, and `bfl.ts` is the
only one that calls the vendor. Nothing in `src/lib` imports from `src/app`, so
the whole server core is testable with no HTTP layer, and the suite does that.

---

## 9. Testing

Run `npm test` for the current count. The suite covers the vendor client, the
image store, the worker, the image route, the demo tree, the tree walk, the
clock, the key outcome, the frame view, the drafts, the map projection and the
theme.

`tests/image-route.test.ts` is the only one that drives a route module. It mocks
`next/headers`, so the cookie jar is a value the test sets and the ownership
check is proved with no running server.

The tests mock the global `fetch` and not the `bfl` module, which keeps the
request body itself under test. That is where the measured API facts live.

Each run gets a fresh database in a temporary directory. Files run one at a time,
because several tests use the real SQLite file on purpose.

---

## 10. Deployment

```mermaid
flowchart LR
    user["Visitor"] --> caddy["Caddy on the droplet<br/>automatic HTTPS"]
    caddy --> app["Docker container<br/>next start"]
    app --> vol[/"Mounted volume<br/>SQLite plus images"/]
    app --> bfl["api.bfl.ai"]
```

`DATA_DIR` is the one knob. `db.ts` reads it and falls back to `./data`, and
`IMAGE_DIR` is `DATA_DIR/images`. The container needs one volume and one
environment variable. Images live on the mounted volume, not in the container and
not in the database.

`store.ts` marks the image path with `/*turbopackIgnore: true*/`. Without it the
build traces the whole project into the server output, and the container image
grows far beyond what it needs to be.

[deployment.md](deployment.md) has the build, the ship and the health check.
