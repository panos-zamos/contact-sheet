# Data model

The source of truth is `src/lib/db.ts`. This document describes that file, and
it marks the three places where the code has moved past spec section 7. See
[README.md](README.md) for what is built and what is not.

Everything lives in one SQLite file, `data/contact-sheet.sqlite`, in WAL mode
with foreign keys on. Image bytes live beside it in `data/images/`, never inside
the database.

---

## 1. The three tables

```mermaid
erDiagram
    SESSION ||--o{ NODE : "owns"
    SESSION ||--o{ IMAGE : "owns"
    NODE ||--o{ NODE : "is parent of"
    NODE }o--o| IMAGE : "result is"
    NODE }o--o| IMAGE : "reference is"

    SESSION {
        TEXT id PK "cookie value, unguessable"
        INTEGER created_at
        INTEGER last_seen_at "drives the 24 hour eviction"
    }
    NODE {
        TEXT id PK
        TEXT session_id FK
        TEXT parent_id FK "null for a root"
        TEXT ref_image_id FK "planned, nothing writes it"
        TEXT prompt "what the visitor typed"
        TEXT effective_prompt "what the model actually ran"
        INTEGER upsample "0 or 1"
        TEXT model "flux-2-pro"
        INTEGER seed
        INTEGER width
        INTEGER height
        TEXT task_id "the vendor id"
        TEXT polling_url
        TEXT status
        REAL progress "null unless the model reports one"
        REAL cost_credits
        REAL input_mp
        REAL output_mp
        TEXT error_detail
        TEXT image_id FK
        INTEGER created_at
        INTEGER finished_at
    }
    IMAGE {
        TEXT id PK
        TEXT session_id FK
        TEXT path "relative name on disk"
        TEXT mime
        INTEGER bytes
        INTEGER width
        INTEGER height
        INTEGER created_at
    }
```

A node has at most one result image. It has none while it is still generating,
which is exactly what `Pending` against `Stored` means.

Three indexes: `node(session_id, created_at)`, `node(parent_id)` and
`image(session_id)`.

All timestamps are integer milliseconds from `Date.now()`, not SQL datetimes.

### Where the code differs from the spec

| Column | Note |
|---|---|
| `effective_prompt` | Added after the probe found the model rewrite in `result.prompt`. Spec section 7 does not list it |
| `upsample` | Added with it. Prompt upsampling is off by default, and this column records the choice per node |
| `finished_at` | Added so a frame can show how long it took after it stopped |

---

## 2. The status field

`status` carries the vendor enum plus one value this app adds.

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Pending: POST /api/nodes writes the row

    Pending --> Ready: the vendor finished
    Pending --> RequestModerated: the prompt was refused
    Pending --> ContentModerated: the image was withheld
    Pending --> Error: a final failure
    Pending --> TaskNotFound: the task aged out
    Pending --> Reasoning: documented, never observed
    Reasoning --> Generating: documented, never observed
    Generating --> Ready

    Ready --> Stored: our server downloaded the bytes

    Stored --> [*]
    RequestModerated --> [*]
    ContentModerated --> [*]
    Error --> [*]
    TaskNotFound --> [*]

    note right of Stored
        The only status that draws an image.
        Ready is a moment, not a resting state.
    end note
```

| Status | Terminal | Meaning |
|---|---|---|
| `Pending` | no | Queued or running at the vendor |
| `Reasoning` | no | Documented by the vendor. Never seen on any model we tried |
| `Generating` | no | Same |
| `Ready` | no | The vendor has a result. The bytes are not ours yet |
| `Stored` | **yes** | Not a vendor status. The bytes are on our disk |
| `Request Moderated` | **yes** | The prompt was refused before any compute ran. Nothing was charged |
| `Content Moderated` | **yes** | The image was made and then withheld. This one costs money |
| `Error` | **yes** | A final failure |
| `Task not found` | **yes** | The task expired at the vendor |

`TERMINAL` in `db.ts:99` holds the five terminal values. The worker stops on
them, the stream route closes on them, and `resumeSession` skips them.

**The two moderation states are not errors and must not look like errors.** They
are ordinary events. The design boards make both cards as calm as a stored
frame, and each one offers to edit the prompt.

`Ready` is never written to the database. `pollOnce` sees it, downloads the
bytes, and writes `Stored` in the same tick. If the download fails in a way that
can be retried, the row keeps its previous status and the worker tries again.

---

## 3. The tree

The tree is `node.parent_id` and nothing else. A root has `null`. Nothing is
ever deleted, so a branch never disappears.

```mermaid
flowchart TB
    n1["n_001 — Stored<br/>a red enamel coffee pot"]
    n2["n_002 — Stored<br/>make the light colder"]
    n3["n_003 — Content Moderated<br/>a different edit"]
    n4["n_004 — Pending<br/>same prompt, new seed"]
    n5["n_005 — Stored<br/>edit of the child"]

    n1 --> n2
    n1 --> n3
    n1 --> n4
    n2 --> n5
```

`n_002`, `n_003` and `n_004` are siblings. All three came from selecting `n_001`
and typing something different. None of them replaced another. That is the whole
product in one picture.

`GET /api/nodes` returns every node for the session ordered by `created_at`. A
parent is always created before its child, so the client can build the tree in
one pass with no sorting and no second query.

> **ℹ️ Frontend note — building a tree from a flat list**
>
> The server sends an array, and React needs nested data to render nested
> markup. The one-pass build looks like this:
>
> ```ts
> const byId = new Map(nodes.map(n => [n.id, { ...n, children: [] }]));
> const roots = [];
> for (const n of byId.values()) {
>   if (n.parent_id) byId.get(n.parent_id).children.push(n);
>   else roots.push(n);
> }
> ```
>
> This only works because a parent always appears before its child in the array.
> That is why the route orders by `created_at`.

> **ℹ️ Frontend note — why every frame needs a stable id**
>
> When React draws a list it wants a `key` on each item, and that key must stay
> the same for the same item across redraws. Use `node.id`. Never use the array
> position, because a new sibling shifts every position after it, and React then
> reuses the wrong element — a running frame would show another frame's elapsed
> time.

---

## 4. Money

Three numbers arrive with the `POST` response, before the image does. That is
why a frame can show its price while it is still generating.

| Column | Meaning |
|---|---|
| `cost_credits` | The price of this job. One credit is one US cent |
| `input_mp` | Megapixels billed in. Zero on a generation |
| `output_mp` | Megapixels billed out |

`input_mp` above zero on an edit is proof from the vendor's own side that the
parent image reached the model. Nothing else in the response confirms it.

The [pro] price: 3 credits for the first megapixel out, 1.5 for each one after
it, and 1.5 for each megapixel in. One megapixel is the smallest billed unit, so
a 0.25 megapixel edit costs the same 4.5 credits as a full one.

---

## 5. Progress, and why it is nullable

`progress` is a `REAL` that is usually `null`, and that is deliberate.

Measured on 2026-08-22 across five models:

- `flux-dev` climbs 0.1 to 1 in ten steps over 18 seconds.
- `flux-pro-1.1` reports it too.
- `flux-2-pro` stayed `null` across 36 polls of a 17 second job.
- `flux-2-flex` stayed `null` with 50 steps.
- `preview` was `null` on every poll of all five.

So progress is a property of the model, not of our polling. The rule that comes
out of it: **draw the bar when, and only when, a real number exists.** The
poller stores the value as it arrives. On `flux-2-pro` today that means no bar,
and the day the vendor turns the field on the bar appears with no new code.

When there is no number, the card shows the state in words and the elapsed time.
The elapsed time is a real number the app owns. See
[frontend-primer.md](frontend-primer.md) section 5 for how it is counted.

---

## 6. Migrations

`CREATE TABLE IF NOT EXISTS` leaves an existing table alone. A column added to
the schema therefore never appears on a database written before it, and the
droplet will hold such a database as soon as the app ships.

`db.ts:62` holds a short list of columns added after the first write:

```ts
const ADDED_COLUMNS = [
  ['node', 'progress', 'REAL'],
  ['node', 'input_mp', 'REAL'],
  ['node', 'output_mp', 'REAL'],
];
```

`migrate()` runs on every open. For each entry it reads `PRAGMA table_info` and
adds the column only if it is missing. Running it twice does nothing the second
time. `tests/store.test.ts` covers exactly this case, because a normal test run
opens a fresh database where the migration has nothing to do.

**When you add a column, add it in two places** — the `CREATE TABLE` block and
the `ADDED_COLUMNS` list.
