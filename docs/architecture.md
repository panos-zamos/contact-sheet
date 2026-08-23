# Architecture

Read [README.md](README.md) first for what exists and what does not. This
document explains how the parts fit and why they are shaped the way they are.

---

## 1. The shape in one paragraph

Contact Sheet is a single Next.js process with a SQLite file and a directory of
image bytes beside it. The browser never talks to Black Forest Labs. It posts a
prompt to our server, and our server owns the whole life of that job — the
submit, the polling, the download of the finished bytes, and the storage. The
browser learns what happened over a server-sent event stream, and it draws every
image from our own `/i/{imageId}` route.

Three constraints forced that shape, and section 3 below traces each one.

> **ℹ️ Frontend note — what "a Next.js process" means**
>
> Next.js is both a web server and a build tool for the browser code. One
> `node` process serves the HTML, runs your server code, and serves the
> JavaScript bundle that the browser then runs. There is no Apache or nginx in
> front of it during development, and no separate PHP-FPM style worker pool. In
> production a reverse proxy sits in front, and it only forwards requests.

---

## 2. The parts

```mermaid
flowchart TB
    subgraph browser["The browser — mostly planned"]
        sheet["The sheet<br/>tree of frames"]
        stage["The stage<br/>selected image"]
        bar["The bar<br/>prompt and generate"]
        elapsed["useElapsed<br/>src/lib/elapsed.ts"]
    end

    subgraph server["The Next.js server — built"]
        subgraph routes["Route handlers"]
            rkey["POST /api/session/key"]
            rnodes["POST /api/nodes<br/>GET /api/nodes"]
            rstream["GET /api/nodes/:id/stream"]
            rimg["GET /i/:imageId"]
            rup["POST /api/uploads"]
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

    sheet --> rnodes
    sheet --> rstream
    sheet --> rimg
    stage --> rimg
    bar --> rnodes
    rstream -.->|"elapsedMs anchor"| elapsed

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

    classDef planned stroke-dasharray: 6 4,color:#888
    class sheet,stage,bar,rup planned
```

Dashed outline means planned. Everything else exists today.

> **ℹ️ Frontend note — reading the diagram**
>
> `src/lib/*` is ordinary server-side TypeScript. It is the same kind of code
> you would write in PHP behind a controller. `src/app/**/route.ts` files are
> the controllers. The three dashed boxes at the top are React components that
> nobody has written yet.

---

## 3. The three constraints, and what each one forced

### 3.1 The result URL dies in ten minutes

Black Forest Labs returns the finished image as a signed URL under
`delivery.*.bfl.ai`. It expires after ten minutes, it sends no CORS header, and
the vendor states that it is not meant for end users.

A tree of images whose sources expire in ten minutes is a wall of broken images
at minute eleven. So the rule is absolute:

> The moment a task reaches `Ready`, the server downloads the bytes, writes them
> to disk, and returns an identifier for its own route. The delivery URL never
> reaches the browser.

`src/lib/poller.ts:154-165` does this inside the poll, before it marks the node
finished. `src/lib/store.ts:42` writes the file **before** the database row, so
a row can never point at a file that is missing.

This one constraint also rules out Vercel. A serverless filesystem does not
survive the request, and both the SQLite file and the image directory must.

> **ℹ️ Frontend note — CORS**
>
> A browser refuses to read a response from another origin unless that origin
> sends a header giving permission. The delivery URL sends no such header, so
> browser code could not read those bytes even while the URL is alive. Server
> code has no such restriction, which is a second reason the download belongs
> on the server.

### 3.2 A generation takes time and can fail in five ways

The vendor API is asynchronous. A `POST` returns a `polling_url`, and the result
arrives later or never. The status field is a state machine, and two of its
terminal states are moderation, which are ordinary events and not errors.

See [data-model.md](data-model.md) for the full state machine.

The consequence for the architecture: some component must keep asking. That
component is a **worker**, it lives on the server, and there is exactly one per
unfinished node.

### 3.3 An edit is a generation with parents

FLUX.2 uses one endpoint for both. `POST /v1/flux-2-pro` with a prompt makes an
image. The same endpoint with `input_image` set edits one.

So there is no "generate" type and no "edit" type in this codebase. There is one
`node` table, and a node has zero or one parent. The tree is `node.parent_id`,
and nothing is ever deleted.

---

## 4. The worker

`src/lib/poller.ts` is the heart of the server. Read it first.

### 4.1 One worker owns both phases

A node with no `polling_url` has not reached the vendor yet, so the worker
submits it. A node with one is polled. The same worker does both, because both
phases share the key lookup, the concurrency ceiling, the back-off rules and the
give-up clock.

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
The vendor states both halves:

| Where the 429 arrives | What it means | What the worker does |
|---|---|---|
| On the submit | No task was created | Send the same body again |
| On the poll | The task is running and is queued | Never resubmit. Poll again later |

A resubmit after a 429 on a poll pays for a second render of the same frame.
`pollOnce` therefore never calls `create`, and the two paths reach the same
back-off through different doors. [flows.md](flows.md) draws this.

### 4.3 A transient failure is not an outcome

Spec section 8 states the rule: a full queue must never destroy a version. The
worker keeps the frame on the sheet as `Pending`, writes the reason into
`error_detail`, and tries again for ten minutes. Only a final answer from the
vendor — a 400, a moderation status, or `Error` — ends a frame.

The `error_detail` column therefore has two meanings, and the status tells them
apart. On an unfinished node it is the transient reason the frame is waiting.
On a finished node it is the reason the frame failed. `pollOnce` clears the
stale value as soon as the vendor answers.

### 4.4 Two counters that were wrong once

Both were repaired on 2026-08-22, and both are worth knowing because the naive
version looks right:

1. **The give-up clock measures the worker run, not the age of the frame.** If
   it measured the age, a frame resumed after a container restart would fail on
   its first tick, before it was ever sent.
2. **The concurrency counter counts requests at the vendor, not workers alive.**
   A worker sleeps between requests. Counting workers would stall every one of
   them as soon as the twenty-fifth frame appeared, and none could finish.

### 4.5 The registry lives on `globalThis`

```ts
const holder = globalThis as unknown as { __csPoll?: Registry };
const reg = holder.__csPoll ?? (holder.__csPoll = { handles: new Map(), inFlight: 0 });
```

The same pattern holds the database handle (`db.ts:90`) and the key map
(`session.ts:10`).

> **ℹ️ Frontend note — why `globalThis`**
>
> In development, Next.js reloads a changed module without restarting the
> process. A value held in a normal module variable is created again on every
> reload, so a second database connection opens and the first one leaks. A
> running worker would be orphaned the same way. `globalThis` is the one object
> that survives a module reload, so anything that must exist once per process
> is attached to it. This has no equivalent in PHP, where every request starts
> from nothing.

---

## 5. Where the API key lives

The visitor brings their own key. The key is:

- posted once to `POST /api/session/key`
- proved with `GET /v1/credits` before it is accepted
- held in a `Map` keyed by session id, in the process memory
- never written to SQLite, never written to a log, never sent to the browser

A container restart drops every key. The visitor enters it again, and
`resumeSession` restarts every unfinished frame. Nothing is lost except the
wait. That trade is deliberate — a key on disk is a key in a backup.

The session itself is an `httpOnly` cookie holding an unguessable id. It is not
an account, and it has no password.

> **ℹ️ Frontend note — `httpOnly`**
>
> A cookie marked `httpOnly` is sent with every request to the server, and
> JavaScript in the page cannot read it. That removes a whole class of theft
> through injected script. The browser attaches it automatically, so no
> frontend code ever handles a session id.

---

## 6. The stream

`GET /api/nodes/{id}/stream` is server-sent events, not a WebSocket.

The route sends the current node row first, under the event name `state`. A
client that reconnects must not have to wait for the next change. If the node is
already terminal, the route closes immediately. Otherwise it attaches a listener
to the worker and forwards `status`, `done` and `failed` events.

A comment line every 20 seconds stops an idle proxy closing a long generation.

> **ℹ️ Frontend note — server-sent events**
>
> An SSE response is one long-lived HTTP response that the server keeps writing
> to. The browser API is `new EventSource(url)`, and it reconnects on its own if
> the connection drops. It is one-way, server to browser, which is all this app
> needs. A WebSocket would add a second protocol and a second failure mode for
> no gain.

### 6.1 A contract the frontend must honour

**`GET /api/nodes` does not start any worker.** It reads rows and returns them.

Workers start in exactly three places:

1. `POST /api/nodes`, for the frame just created.
2. `GET /api/nodes/{id}/stream`, for the node being watched.
3. `resumeSession`, called when a visitor enters their key.

So after a page reload, the sheet must open a stream for every node that is not
terminal. If it does not, those frames sit at `Pending` and never move, because
nothing is polling them.

---

## 7. Module map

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

`db.ts` is the only module that imports `better-sqlite3`. `bfl.ts` is the only
module that calls the vendor. Nothing in `src/lib` imports anything from
`src/app`, so the whole server core can be tested with no HTTP layer, and the
test suite does exactly that.

---

## 8. Testing

130 cases across nine files, all passing on 2026-08-23.

| File | Cases | Covers |
|---|---|---|
| `tests/bfl.test.ts` | 15 | Request shape, the `x-key` header, the data URI, retryable against final failures |
| `tests/store.test.ts` | 7 | File before row ordering, header size reading, the column migration |
| `tests/worker.test.ts` | 20 | Both answers to a 429, the ten minute give-up, thirty concurrent frames, resume |
| `tests/elapsed.test.ts` | 7 | The server anchor and the format |
| `tests/key-outcome.test.ts` | 21 | Every answer the key panel and the composer can draw |
| `tests/miller.test.ts` | 27 | The tree, the five-column window, the width rule, the minimap projection |
| `tests/frame-view.test.ts` | 16 | Which drawn state a row is in, the held states, and the tone guard |
| `tests/demo-tree.test.ts` | 11 | The prepared tree, its shape, and a file under `public/demo/` for every image id |
| `tests/image-route.test.ts` | 6 | `GET /i/{imageId}`: the owner gets the bytes, a stranger gets 404, no cookie gets 401 |

`tests/image-route.test.ts` is the only one that drives a route module. It mocks
`next/headers` so the cookie jar is a value the test sets, which is what lets it
prove the ownership check without a running server.

The tests mock the global `fetch`, not the `bfl` module. That keeps the request
body itself under test, which is where the measured API facts live.

Each run gets a fresh database in a temporary directory, so a test never touches
the data a development server holds open. Files run one at a time, because
several tests use the real SQLite file on purpose.

---

## 9. Deployment — planned, nothing built

Spec section 10 describes the target and no code implements it yet:

```mermaid
flowchart LR
    user["Visitor"] --> caddy["Caddy on the droplet<br/>automatic HTTPS"]
    caddy --> app["Docker container<br/>next start"]
    app --> vol[/"Mounted volume<br/>SQLite plus images"/]
    app --> bfl["api.bfl.ai"]

    classDef planned stroke-dasharray: 6 4,color:#888
    class caddy,app,vol planned
```

Three things this needs and does not have: a `Dockerfile`, a compose file, and a
Caddy site block. Images must live on the mounted volume, not in the container
and not in the database.

`DATA_DIR` is the knob that does it. `db.ts:5` reads it and falls back to
`./data`, and `IMAGE_DIR` is `DATA_DIR/images`. So the container needs one
volume and one environment variable, and nothing else about the paths changes.

One deployment detail already handled: `store.ts` marks the image path with
`/*turbopackIgnore: true*/`. Without it the build traces the whole project into
the server output, which makes the container image far larger than it needs to
be.

---

## 10. Known gaps in the code as written

Small findings, outside what this document was asked to describe:

1. `src/app/i/[imageId]/route.ts:22` justifies the `immutable` cache header with
   "The id is derived from the content". It is not. The id comes from
   `randomBytes` in `ids.ts`. The header is still correct, because the bytes
   behind a given id never change, and the stated reason is wrong.
2. `/i/{imageId}` requires a session cookie that matches the image owner, and
   that stays true. **Slice 8 gave demo mode the second path it needed** rather
   than an exception here: the seven prepared images are committed files under
   `public/demo/`, which the site serves at its own path with no session and no
   database row. `imageHref` in `src/lib/frame-view.ts` is the only place that
   knows a demo image id from a stored one, and `tests/image-route.test.ts`
   holds this guard shut — no cookie answers 401, and a stranger who holds a
   session of their own answers 404.
3. `node.ref_image_id` exists in the schema, and no code writes it. It belongs
   to the reference-image upload that the weekend scope cut.
4. Nothing reads `session.last_seen_at`. The 24 hour eviction that spec section
   4.2 promises the visitor has no implementation, and the banner that states
   the promise has no implementation either.
