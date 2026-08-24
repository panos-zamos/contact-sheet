# Contact Sheet — architecture documentation

Contact Sheet is a workspace for image generation where no version is ever lost.
The product brief is [`../mvp.md`](../mvp.md). These documents describe the code
that exists on 2026-08-23, and they mark clearly what the code does not do yet.

It is live at **<https://sheet.holisticagency.com>**, and since 2026-08-23 the
page there is the product and not the scaffold. The deployed image is built from
commit `68798f0`, which carries every slice and the fixes that followed, so the
live site and the code agree.
The page states its own commit in the top corner and in a `build` meta tag.
[progress.md](progress.md) says where the work stands, and the root
[`../README.md`](../README.md) is the front door.

| Document | Read it for |
|---|---|
| [architecture.md](architecture.md) | The parts of the system, how they fit, and why the shape is what it is |
| [data-model.md](data-model.md) | The SQLite schema, the node state machine, and the tree |
| [flows.md](flows.md) | Sequence diagrams for every path a request can take |
| [frontend-primer.md](frontend-primer.md) | React, Next.js and the browser, explained from a PHP background |
| [deployment.md](deployment.md) | How the image is built, pushed and pulled, and what holds the state |
| [progress.md](progress.md) | The running record: what was built, what the work found, and what is left |
| [status-report.md](status-report.md) | Two dated snapshots, Saturday and Sunday. Kept as history and never rewritten. [progress.md](progress.md) is the current record |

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
| Prepared demo images, served with no session | `public/demo/*.jpg` | Built. Slice 8. Seven files, 2.6 MB, copied out of `data/images/`. `public/` is copied whole into the runner stage, so they need no route |

### Browser

| Part | File | Status |
|---|---|---|
| Elapsed-time counter (`useElapsed`) | `src/lib/elapsed.ts` | Built and wired. The clock is anchored from the server, never from the browser |
| App shell, palette tokens and fonts | `src/app/layout.tsx`, `src/app/globals.css` | Built. Slice 1 drew the tokens, and [#26](https://github.com/panos-zamos/contact-sheet/issues/26) ships both palettes on 2026-08-24. Every value is named once and three arms map them |
| The dark and light theme, and the switch | `src/lib/theme.ts`, `src/components/theme-switch.tsx` | Built. [#26](https://github.com/panos-zamos/contact-sheet/issues/26). The stylesheet answers the system preference and one inline script applies a stored choice, so neither page can flash |
| Key entry and credit balance | `src/app/key/page.tsx`, `src/components/key-form.tsx`, `src/lib/key-outcome.ts` | Built. Slice 2 drew the panel in the band above the columns, and [#23](https://github.com/panos-zamos/contact-sheet/issues/23) moved the form to a page of its own on 2026-08-24 |
| The row above the columns — the key state, and the way to the key page | `src/components/key-row.tsx`, `src/lib/key-lapse.ts` | Built. [#23](https://github.com/panos-zamos/contact-sheet/issues/23). One line at one height in three states, so the first tile starts 90.5px down and not 320.5px |
| What survives the trip to the key page | `src/lib/handoff.ts` | Built. [#23](https://github.com/panos-zamos/contact-sheet/issues/23). The drafts and the outcome travel in `sessionStorage`. The key never does |
| The frame tile, at four size tiers | `src/components/frame-tile.tsx`, `src/lib/frame-view.ts` | Built. Slices 3 and 4 |
| The column browser — five columns, one per generation | `src/components/browser.tsx`, `src/lib/miller.ts` | Built. Slice 4. It replaces the sheet, the stage and the bar |
| The tree, the window and the map projection | `src/lib/miller.ts` | Built. Ported from `design/miller-tree.js`. `assign`, `mx` and `my` were dead code from the cut of 2026-08-23 until [#7](https://github.com/panos-zamos/contact-sheet/issues/7) shipped the map on 2026-08-24 |
| The stream loop and the tree read | `src/lib/use-frames.ts` | Built. One `EventSource` per unfinished frame |
| The composer | `src/components/composer.tsx`, `src/lib/drafts.ts` | Built. Every frame carries its own typed draft — [#16](https://github.com/panos-zamos/contact-sheet/issues/16). Slice 5 gave it the parent and the two sibling actions. It sits under the selected card, in the same `role="listitem"` as the card |
| `Vary this` and `Start a new frame` actions | `src/components/composer.tsx` | Built. Slice 5. Both sit beside Generate in the selected block. `Edit this` was dropped on 2026-08-23 — the composer already sits under the selection |
| The held states — moderation, error, not found | `src/lib/frame-view.ts`, `src/components/browser.tsx`, `src/components/composer.tsx` | Built. Slice 6. The glyphs were already in the tile. `heldState` adds the words and the action, and `requestParent` sends the next request to the held frame's parent |
| `Edit prompt`, `Try again` and `Run it again` actions | `src/components/composer.tsx` | Built. Slice 6. One button, which replaces `Vary this` while the selection is held. It is in the selected block and never on the card |
| The whole-tree map | `src/components/minimap.tsx`, `src/lib/minimap.ts` | Built. [#7](https://github.com/panos-zamos/contact-sheet/issues/7), which absorbed [#31](https://github.com/panos-zamos/contact-sheet/issues/31). Cut on 2026-08-23 and reopened on 2026-08-24, because `last made` answers "take me back to what I just made" and nothing reached the deep end of a sheet. A fixed panel in the bottom-right corner draws the real tree. Pressing it opens a modal map and jumps nowhere, and pressing a dot selects that frame. The open box grows until the dot centres are 24px apart. The closed panel lifts out of its corner where it would otherwise cover a control of the composer |
| The details drawer — seed, cost, model, size, lineage, download | — | Planned, [#12](https://github.com/panos-zamos/contact-sheet/issues/12). No slice owned it. `Vary this` lives in it in the design, so slice 5 put that button in the selected block instead |
| Deepen or branch, measured | — | Planned, [#13](https://github.com/panos-zamos/contact-sheet/issues/13). It tests the rule that the selection follows the new child |
| Demo mode — the prepared tree, the banner and the shut controls | `src/lib/demo-tree.ts`, `src/components/browser.tsx`, `src/components/composer.tsx` | Built. Slice 8. Seven real frames with their real prompts, seeds and costs. `imageHref` in `src/lib/frame-view.ts` is the only place that knows a demo image from a stored one |
| Keyboard operation and a Lighthouse accessibility score of 95 | `src/lib/miller.ts`, `src/components/frame-tile.tsx`, `src/components/browser.tsx`, `src/app/globals.css` | Built. Slice 9. `neighbour` walks the tree for the four arrow keys, the roving `tabIndex` follows the selection, the focus ring is drawn at both tiers, one live region carries the clock politely, and the focus lands in the prompt field after every Generate. axe reports zero violations, and Lighthouse scores 100 on the deployed site |
| Visual direction | `design/miller-columns.html` | **Decided** on 2026-08-22 — Miller columns, a five-column browser. The three earlier directions are stale. See `design/handoff.md` |
| Tree shape | — | **Settled by the direction.** The column browser never draws the whole tree at full size, so the question the outline answered does not arise |

The page is the column browser and nothing else. `src/components/sheet.tsx` was
deleted in slice 4. [progress.md](progress.md) records every slice.

### Around the code

| Part | Status |
|---|---|
| Test suite — 166 cases over ten files: the client, the store, the worker, the image route, the demo tree, the tree walk, the clock, the key outcome, the frame view and the drafts | Built. All 166 pass on 2026-08-23 |
| CI — type check, lint, test, build | Built (`.github/workflows/ci.yml`) |
| Interface design — six artboards | Built (`design/*.dc.html`) |
| API probe scripts | Built (`scripts/probe-*.sh`) |
| Provenance trace | Built (`.agents/trace/trace-1.jsonl`). 274 records at the last commit of the build |
| Root README and the process write-up | Built. Slice 10. [`../README.md`](../README.md) holds the numbers, the gate table and the stories |
| PostHog events from spec section 12 | Planned. The names are chosen, and nothing sends them |
| Analytics host — PostHog Cloud, EU region, free tier | Planned. Self-hosting was investigated and rejected. The droplet has 526 MB free, and every self-hosted funnel product needs ClickHouse |
| Consent banner, or none | **Undecided**. PostHog Cloud makes PostHog a processor. Spec section 12 calls the no-banner argument a design intent, not a legal conclusion, and asks for a check before launch |
| Build identity on the page — the commit and the build time, in the header and in a `meta` tag | Built. Baked in as a Docker build argument, because the droplet never builds |
| Dockerfile, compose file, Caddy site block, deploy script | Built, and the interface is deployed since 2026-08-23. The two deploy-script defects are fixed and proved, and the image was run and health-checked here before it was shipped. See [deployment.md](deployment.md) |

### The section 11 gate

Spec section 11 says v1 is finished only when it is deployed. Current state:

**All nine gates are met, and the deployed site is the code.** The first deploy
ran on 2026-08-23 at 16:36 UTC from commit `4cef6b6`, and further deploys
followed as the last slices landed. The image that answers today is `68798f0`, and
the page states that commit itself. <https://sheet.holisticagency.com> answers
200, its title is `Contact Sheet`, and `/api/health` answers
`{"ok":true,"build":"68798f0","builtAt":"2026-08-24T09:31Z"}` — the deploy
script reads that `build` field and stops when it is not the build it shipped.

**Each row below says where its gate was measured.** Gates 1, 2, 3, 5 and 6 need
a Black Forest Labs key in the key panel, so Panos closed them by hand on the
deployed site with his own key. Gates 4, 7, 8 and 9 need no key.

| # | Gate | Status |
|---|---|---|
| 1 | A visitor with a key generates an image | **Met on the deployed site**, 2026-08-23, by Panos with his own key. He made several roots at <https://sheet.holisticagency.com>. The gate no longer rests on a laptop |
| 2 | That visitor edits it and gets a child | **Met on the deployed site**, 2026-08-23, by Panos with his own key. He edited a frame and got a child, then edited the child and got another. That is the deepen flow decision 4 of #5 is built for |
| 3 | A second edit makes a sibling, and both survive | **Met on the deployed site**, 2026-08-23, by Panos with his own key. He went back to a parent that already had a child and edited it again, which made a second sibling. Both survive. `Vary this` was exercised in the same walk |
| 4 | Every image still loads thirty minutes later | **Met.** An image made live at 10:25 UTC served in full at 14:23 UTC, 3 hours 58 minutes later, against a vendor URL that dies in 10 minutes |
| 5 | A moderated prompt gives a neutral card | **Met on the deployed site**, 2026-08-23, by Panos with his own key. A real prompt came back `Request Moderated` and drew the neutral card with no blame. **The vendor half is closed** — this is the one gate no fixture could stand in for. The prompt that does it is on [#11](https://github.com/panos-zamos/contact-sheet/issues/11). `Content Moderated` stays proved against a fixture row only: the vendor filter is a pre-check, so nothing benign reaches it |
| 6 | A page reload restores the tree | **Met on the deployed site**, 2026-08-23, by Panos with his own key. He reloaded while a frame was still generating, and the counter carried on from the server clock. That is the half of the gate a finished tree cannot show |
| 7 | Demo mode works with no key | **Met**, slice 8 on 2026-08-23. A visitor with no cookie lands on seven real frames, selects them, moves between columns and reads every prompt. All seven images answer 200 with no cookie, and `/i/{imageId}` still answers 401 to a caller with no session and 404 to one who holds another. Generate, `Start a new frame` and `Vary this` carry `aria-disabled` and one visible reason. **Seen on the deployed site** at 17:33 UTC: all seven images answer 200 at full length with no cookie, and `/i/{imageId}` answers 401 there with no cookie and 401 to a made-up one. This is the one gate that needs no key, so it is met where section 11 asks for it |
| 8 | Lighthouse accessibility 95, full keyboard operation | **Lighthouse 100 on the deployed site**, 2026-08-23, against a target of 95 — Lighthouse 13.4.1, `--only-categories=accessibility`, 26 audits passed. axe-core reports **zero WCAG violations** on a real sheet and in demo mode. One Lighthouse audit is red at **weight 0**, `label-content-name-mismatch`: the drawn meta line is not a substring of the accessible name, and every fix for it makes the name worse for the visitor the rule protects. **The keyboard half is confirmed by structure, not by hand**: no positive `tabindex`, one roving stop per column, and a tab stop count that follows the sheet — one for each column the window draws, plus the prompt field and the buttons of the composer, plus the quick move of issue #21 in the selected head, plus the one link in the row above the columns and the `more` control beside it in demo mode. [#23](https://github.com/panos-zamos/contact-sheet/issues/23) moved the key field and Continue to `/key` on 2026-08-24, so the band gives one stop where it gave two: measured on one three-frame sheet with no key, **6 before and 5 after**, and 11 in demo mode either way, because the two controls of the row replace the two of the form. The earlier readings were 12 on a sheet of 14 frames on 2026-08-24, and 6 on the five-frame sheet of slice 9. All four arrows `preventDefault` and move the focus with the selection, Space reaches the prompt field and Escape returns to the card with the typing kept. Those were driven by dispatched key events, because real key delivery failed in two independent browser sessions. **The manual walk closed it on the deployed site**: Panos confirmed on 2026-08-23 that he drove <https://sheet.holisticagency.com> with the arrow keys, Tab, Space and Escape, and that all of them work |
| 9 | Live at an HTTPS URL | **Met**, in the letter and in the spirit, on 2026-08-23. <https://sheet.holisticagency.com> answers with a Let's Encrypt certificate and serves the column browser. The scaffold is gone |

---

## Provenance

These documents describe the working tree on 2026-08-23, after every slice: the
held states, the deploy, demo mode, the keyboard pass, the per-frame drafts, the
build identity and the write-up. The reasoning behind every commit is in
`.agents/trace/trace-1.jsonl`.

## How to run it

```bash
npm run dev      # development server on port 3000
npm test         # 166 cases, each run gets a fresh database in a temp directory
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
