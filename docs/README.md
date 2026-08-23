# Contact Sheet — architecture documentation

Contact Sheet is a workspace for image generation where no version is ever lost.
The product brief is [`../mvp.md`](../mvp.md). These documents describe the code
that exists on 2026-08-23, and they mark clearly what the code does not do yet.

It is live at **<https://sheet.holisticagency.com>**, and since 2026-08-23 the
page there is the product and not the scaffold. What is missing is demo mode,
so a visitor with no key still sees an empty sheet.
[progress.md](progress.md) says where the work stands.

| Document | Read it for |
|---|---|
| [architecture.md](architecture.md) | The parts of the system, how they fit, and why the shape is what it is |
| [data-model.md](data-model.md) | The SQLite schema, the node state machine, and the tree |
| [flows.md](flows.md) | Sequence diagrams for every path a request can take |
| [frontend-primer.md](frontend-primer.md) | React, Next.js and the browser, explained from a PHP background |
| [deployment.md](deployment.md) | How the image is built, pushed and pulled, and what holds the state |
| [progress.md](progress.md) | The running record: what was built, what the work found, and what is left |
| [status-report.md](status-report.md) | A dated snapshot from Saturday afternoon. [progress.md](progress.md) is the current one |

Every document carries **info boxes** that look like this:

> **ℹ️ Frontend note — what an info box is**
>
> A short explanation of a React, Next.js or browser idea that the surrounding
> paragraph takes for granted. Skip the box if you already know the idea.

[frontend-primer.md](frontend-primer.md) uses a second marker, **🐘 From PHP**,
for a box that compares the frontend idea against how the same job works in PHP.

---

## Status

**This table is the single source of truth for status.** The other documents
describe how a thing works. They do not repeat whether it exists. Three buckets:

- **Built** — the code exists and the tests or a live run cover it.
- **Planned** — the design is settled, and nobody has written the code.
- **Undecided** — the code cannot start, because a choice is open.

### Server

| Part | File | Status |
|---|---|---|
| SQLite schema, WAL mode, column migration | `src/lib/db.ts` | Built |
| Session cookie and in-memory key map | `src/lib/session.ts` | Built |
| Black Forest Labs client | `src/lib/bfl.ts` | Built |
| Image store on disk, JPEG and PNG size reader | `src/lib/store.ts` | Built |
| Worker: submit, poll, back off, resume | `src/lib/poller.ts` | Built |
| `POST /api/session/key` | `src/app/api/session/key/route.ts` | Built |
| `POST /api/nodes` and `GET /api/nodes` | `src/app/api/nodes/route.ts` | Built |
| `GET /api/nodes/{id}/stream` (server-sent events) | `src/app/api/nodes/[id]/stream/route.ts` | Built |
| `GET /i/{imageId}` | `src/app/i/[imageId]/route.ts` | Built |
| `GET /api/health` | `src/app/api/health/route.ts` | Built. Opens SQLite, because the native module is what a standalone image gets wrong |
| `POST /api/uploads` and the `ref_image_id` column | — | Planned. Cut from the weekend scope |
| 24 hour eviction of images and sessions | — | Planned. `last_seen_at` is written, and nothing reads it |
| Demo mode with a prepared tree | — | Planned |

### Browser

| Part | File | Status |
|---|---|---|
| Elapsed-time counter (`useElapsed`) | `src/lib/elapsed.ts` | Built and wired. The clock is anchored from the server, never from the browser |
| App shell, palette tokens and fonts | `src/app/layout.tsx`, `src/app/globals.css` | Built. Slice 1. Dark only, and the light values are held |
| Key entry and credit balance | `src/components/key-panel.tsx`, `src/lib/key-outcome.ts` | Built. Slice 2 |
| The frame tile, at four size tiers | `src/components/frame-tile.tsx`, `src/lib/frame-view.ts` | Built. Slices 3 and 4 |
| The column browser — five columns, one per generation | `src/components/browser.tsx`, `src/lib/miller.ts` | Built. Slice 4. It replaces the sheet, the stage and the bar |
| The tree, the window and the minimap projection | `src/lib/miller.ts` | Built. Ported from `design/miller-tree.js` |
| The stream loop and the tree read | `src/lib/use-frames.ts` | Built. One `EventSource` per unfinished frame |
| The composer | `src/components/composer.tsx` | Built. Slice 5 gave it the parent and the two sibling actions. It sits under the selected card, in the same `role="listitem"` as the card |
| `Vary this` and `Start a new frame` actions | `src/components/composer.tsx` | Built. Slice 5. Both sit beside Generate in the selected block. `Edit this` was dropped on 2026-08-23 — the composer already sits under the selection |
| The held states — moderation, error, not found | `src/lib/frame-view.ts`, `src/components/browser.tsx`, `src/components/composer.tsx` | Built. Slice 6. The glyphs were already in the tile. `heldState` adds the words and the action, and `requestParent` sends the next request to the held frame's parent |
| `Edit prompt`, `Try again` and `Run it again` actions | `src/components/composer.tsx` | Built. Slice 6. One button, which replaces `Vary this` while the selection is held. It is in the selected block and never on the card |
| The whole-tree minimap | — | Planned, slice 7. `assign`, `mx` and `my` are ported and tested |
| The details drawer — seed, cost, model, size, lineage, download | — | Planned, [#12](https://github.com/panos-zamos/contact-sheet/issues/12). No slice owned it. `Vary this` lives in it in the design, so slice 5 put that button in the selected block instead |
| Deepen or branch, measured | — | Planned, [#13](https://github.com/panos-zamos/contact-sheet/issues/13). It tests the rule that the selection follows the new child |
| Demo mode with a prepared tree | — | Planned, slice 8 |
| Keyboard operation and a Lighthouse accessibility score of 95 | — | Planned, slice 9. The list structure, the roving `tabIndex` and the focus after a key press are in place. What is left is the arrows, the focus lost after every Generate, and the colour contrast |
| Visual direction | `design/miller-columns.html` | **Decided** on 2026-08-22 — Miller columns, a five-column browser. The three earlier directions are stale. See `design/handoff.md` |
| Tree shape | — | **Settled by the direction.** The column browser never draws the whole tree at full size, so the question the outline answered does not arise |

The page is the column browser and nothing else. `src/components/sheet.tsx` was
deleted in slice 4. [progress.md](progress.md) records every slice.

### Around the code

| Part | Status |
|---|---|
| Test suite — 104 cases over the client, the store and the worker | Built. All 104 pass on 2026-08-23 |
| CI — type check, lint, test, build | Built (`.github/workflows/ci.yml`) |
| Interface design — six artboards | Built (`design/*.dc.html`) |
| API probe scripts | Built (`scripts/probe-*.sh`) |
| Provenance trace | Built (`.agents/trace/trace-1.jsonl`) |
| PostHog events from spec section 12 | Planned. The names are chosen, and nothing sends them |
| Analytics host — PostHog Cloud, EU region, free tier | Planned. Self-hosting was investigated and rejected. The droplet has 526 MB free, and every self-hosted funnel product needs ClickHouse |
| Consent banner, or none | **Undecided**. PostHog Cloud makes PostHog a processor. Spec section 12 calls the no-banner argument a design intent, not a legal conclusion, and asks for a check before launch |
| Dockerfile, compose file, Caddy site block, deploy script | Built, and the interface is deployed since 2026-08-23. The two deploy-script defects are fixed and proved, and the image was run and health-checked here before it was shipped. See [deployment.md](deployment.md) |

### The section 11 gate

Spec section 11 says v1 is finished only when it is deployed. Current state:

**The deployed site is the code.** The deploy ran on 2026-08-23 at 16:36 UTC,
from commit `4cef6b6`. <https://sheet.holisticagency.com> answers 200 in 0.18
seconds, its title is `Contact Sheet`, `/api/health` answers `{"ok":true}` and
no scaffold marker is left in the page.

**A gate is still met where it was measured.** Gates 1, 2, 3 and 5 need a Black
Forest Labs key in the key panel, and no key has been entered on the deployed
site. The code that met them on a laptop is the code that is live, and that is
not the same as the gate being seen there. The table says which is which.

| # | Gate | Status |
|---|---|---|
| 1 | A visitor with a key generates an image | **Met locally**, slice 3 on 2026-08-23. Two real frames seen on screen. The same code is live since 16:36 UTC. **Not yet seen on the deployed site** — it needs a key |
| 2 | That visitor edits it and gets a child | **Met locally**, slice 5 on 2026-08-23. The root `n_WhJsl_8d`, "group of people looking at the big moon", got the child `n_I8bsxrEu`, "with flying aircraft over", at seed 3034057105. Two more frames deepen from that child. The same code is live. **Not yet seen on the deployed site** |
| 3 | A second edit makes a sibling, and both survive | **Met locally**, slice 5 on 2026-08-23. One press of `Vary this` made `n_fq_xJV7m`, a second child of the **same root** with the **same prompt**, at seed 3767674380, 19 seconds after the first. Both are `Stored` and hold an image. The same code is live. **Not yet seen on the deployed site** |
| 4 | Every image still loads thirty minutes later | **Met.** An image made live at 10:25 UTC served in full at 14:23 UTC, 3 hours 58 minutes later, against a vendor URL that dies in 10 minutes |
| 5 | A moderated prompt gives a neutral card | **Met on this machine, against a fixture row**, slice 6 on 2026-08-23. Both moderation states draw a neutral card and a note with no blame, and `Edit prompt` brings the visitor's own words back to the field. **No live moderated generation exists.** No prompt has been sent that Black Forest Labs actually held, so the vendor half of the gate is untested. The same code is live, and one live moderated prompt on the deployed site closes both halves at once |
| 6 | A page reload restores the tree | **Met locally**, slice 4 on 2026-08-23. Read off the screen at `1:39` and `4:29`. The same code is live. **Not yet seen on the deployed site** — a tree needs a key first |
| 7 | Demo mode works with no key | Not started — slice 8 |
| 8 | Lighthouse accessibility 95, full keyboard operation | Not started — slice 9. The deploy moved ahead of it, to its own step between slices 6 and 7 |
| 9 | Live at an HTTPS URL | **Met**, in the letter and in the spirit, on 2026-08-23. <https://sheet.holisticagency.com> answers with a Let's Encrypt certificate and serves the column browser. The scaffold is gone |

---

## Provenance

These documents describe the working tree on 2026-08-23, after slice 6, the deploy, and the
held states. The reasoning behind every commit is in
`.agents/trace/trace-1.jsonl`.

## How to run it

```bash
npm run dev      # development server on port 3000
npm test         # 104 cases, each run gets a fresh database in a temp directory
npm run lint
npx tsc --noEmit
npm run build
```

The app needs no environment variable to start. The visitor brings the Black
Forest Labs key through the interface, and the server holds it in memory only.

One variable matters for deployment. `DATA_DIR` sets where the SQLite file and
the image directory live, and it defaults to `./data`. The container sets it to
`/app/data`, which is the mounted volume. `vitest.config.mts` already uses it to give
every test run a fresh database in a temporary directory.

`.env.local` holds a `BFL_API_KEY`. No file under `src/` reads it. It exists
only for the probe scripts in `scripts/`, which call the vendor API directly.
The server never has a key of its own.
