# Contact Sheet — the documentation

Contact Sheet is a workspace for image generation where no version is ever lost.
The product brief is [`../mvp.md`](../mvp.md), the front door is
[`../README.md`](../README.md), and the live site is
<https://sheet.holisticagency.com>.

This directory describes the code that is deployed there. The page states its own
commit in the top corner and in a `build` meta tag, and `/api/health` answers the
same value, so the live site names its own version rather than a document doing
it.

| Document | Read it for |
|---|---|
| [architecture.md](architecture.md) | The parts, the worker, the key, the stream, and every request path drawn |
| [data-model.md](data-model.md) | The SQLite schema, the node state machine, and the tree |
| [deployment.md](deployment.md) | How the image is built, pushed and pulled, and what holds the state |

Open work is on the
[issue tracker](https://github.com/panos-zamos/contact-sheet/issues).

---

## The component map

Where each part of the product lives. The reasoning behind each one is in
[architecture.md](architecture.md) and in `.agents/trace/trace-1.jsonl`.

### Server

| Part | File |
|---|---|
| SQLite schema, WAL mode, column migration | `src/lib/db.ts` |
| Session cookie and in-memory key map | `src/lib/session.ts` |
| Black Forest Labs client | `src/lib/bfl.ts` |
| Image store on disk, JPEG and PNG size reader | `src/lib/store.ts` |
| Worker: submit, poll, back off, resume | `src/lib/poller.ts` |
| `POST /api/session/key` | `src/app/api/session/key/route.ts` |
| `POST /api/nodes` and `GET /api/nodes` | `src/app/api/nodes/route.ts` |
| `GET /api/nodes/{id}/stream`, server-sent events | `src/app/api/nodes/[id]/stream/route.ts` |
| `GET /i/{imageId}` | `src/app/i/[imageId]/route.ts` |
| `GET /api/health` | `src/app/api/health/route.ts` |
| The seven prepared demo images | `public/demo/*.jpg` |

`GET /api/health` opens SQLite on purpose. The native module is what a standalone
container image gets wrong, so a health check that does not touch it proves
nothing. `public/` is copied whole into the runner stage, so the demo images need
no route of their own.

### Browser

| Part | File |
|---|---|
| App shell, palette tokens and fonts | `src/app/layout.tsx`, `src/app/globals.css` |
| The dark and light theme, and the switch | `src/lib/theme.ts`, `src/components/theme-switch.tsx` |
| Key entry and credit balance | `src/app/key/page.tsx`, `src/components/key-form.tsx`, `src/lib/key-outcome.ts` |
| The row above the columns — key state and the way to the key page | `src/components/key-row.tsx`, `src/lib/key-lapse.ts` |
| What survives the trip to the key page | `src/lib/handoff.ts` |
| The frame tile, at four size tiers | `src/components/frame-tile.tsx`, `src/lib/frame-view.ts` |
| The column browser — five columns, one generation in each | `src/components/browser.tsx` |
| The tree, the window and the map projection | `src/lib/miller.ts` |
| The stream loop and the tree read | `src/lib/use-frames.ts` |
| The composer, and the per-frame draft | `src/components/composer.tsx`, `src/lib/drafts.ts` |
| The whole-tree map | `src/components/minimap.tsx`, `src/lib/minimap.ts` |
| The quick move to the newest frame | `src/lib/quick-nav.ts` |
| The elapsed-time counter | `src/lib/elapsed.ts` |
| Demo mode — the prepared tree, the banner, the shut controls | `src/lib/demo-tree.ts` |
| Build identity on the page | `src/lib/build-id.ts` |

Four rules about this list are worth stating, because the file names do not say
them:

1. **The composer sits under the selected card, inside the same
   `role="listitem"`.** Every frame carries its own typed draft, so moving the
   selection never carries words to the wrong parent.
2. **`imageHref` in `src/lib/frame-view.ts` is the only place that knows a demo
   image from a stored one.** Demo mode needed no exception in `/i/{imageId}`.
3. **The theme cannot flash.** The stylesheet answers the system preference, and
   one inline script applies a stored choice before the first paint.
4. **The map opens as a modal and jumps nowhere.** Pressing a dot selects that
   frame. The closed panel lifts out of its corner where it would otherwise cover
   a control of the composer.

### Around the code

| Part | Where |
|---|---|
| Test suite | `tests/`. Run `npm test` for the count |
| CI — type check, lint, test, build | `.github/workflows/ci.yml` |
| Interface design — six artboards | `design/*.dc.html` |
| The column browser rule | `design/handoff.md` |
| API probe scripts | `scripts/probe-*.sh` |
| Provenance trace | `.agents/trace/*.jsonl` |
| Docker image, compose file, Caddy site block, deploy script | `Dockerfile`, `deploy/`, `scripts/deploy.sh` |

`.env.local` holds a `BFL_API_KEY`. No file under `src/` reads it. It exists only
for the probe scripts in `scripts/`, which call the vendor API directly. The
server never has a key of its own.

---

## The nine gates, and where each was measured

`mvp.md` section 11 says v1 is finished only when it is deployed. All nine tests
are met on <https://sheet.holisticagency.com>. Gates 1, 2, 3, 5 and 6 need a
Black Forest Labs key, so Panos closed them by hand on the deployed site with his
own key on 2026-08-23. Gates 4, 7, 8 and 9 need no key.

| # | Gate | Measurement |
|---|---|---|
| 1 | A visitor with a key generates an image | Several roots made on the deployed site |
| 2 | That visitor edits it and gets a child | A frame edited to a child, then the child edited again |
| 3 | A second edit makes a sibling, and both survive | A parent that already had a child edited again. Both survive. `Vary this` exercised in the same walk |
| 4 | Every image still loads thirty minutes later | An image made at 10:25 UTC served in full at 14:23 UTC — 3 h 58 min, against a vendor URL that dies in 10 minutes |
| 5 | A moderated prompt gives a neutral card | A real prompt came back `Request Moderated` and drew the neutral card with no blame. This is the one gate no fixture could stand in for. `Content Moderated` stays proved against a fixture row only, because the vendor filter is a pre-check and nothing benign reaches it |
| 6 | A page reload restores the tree | Reloaded while a frame was still generating. The counter carried on from the server clock — the half of the gate a finished tree cannot show |
| 7 | Demo mode works with no key | All seven images answer 200 at full length with no cookie. `/i/{imageId}` answers 401 with no cookie and 401 to a made-up one. Generate, `Start a new frame` and `Vary this` carry `aria-disabled` and one visible reason |
| 8 | Lighthouse accessibility 95, full keyboard operation | **Lighthouse 100** against a target of 95 — Lighthouse 13.4.1, `--only-categories=accessibility`, 26 audits passed. axe-core reports **zero WCAG violations** on a real sheet and in demo mode. See the note below |
| 9 | Live at an HTTPS URL | Answers with a Let's Encrypt certificate and serves the column browser |

**Two notes on gate 8.** One Lighthouse audit is red at **weight 0**,
`label-content-name-mismatch`: the drawn meta line is not a substring of the
accessible name, and every fix for it makes the name worse for the visitor the
rule protects. And the keyboard half is confirmed twice over. By structure: no
positive `tabindex`, one roving stop per column, and a tab stop count that
follows the sheet. By hand: Panos drove the deployed site with the four arrows,
Tab, Space and Escape, and confirmed all of them work. The four arrows
`preventDefault` and move the focus with the selection, Space reaches the prompt
field, and Escape returns to the card with the typing kept.

---

## How to run it

```bash
npm run dev      # development server on port 3000
npm test         # each run gets a fresh database in a temp directory
npm run lint
npx tsc --noEmit
npm run build
```

The app needs no environment variable to start. The visitor brings the Black
Forest Labs key through the interface, and the server holds it in memory only.

One variable matters for deployment. `DATA_DIR` sets where the SQLite file and
the image directory live, and it defaults to `./data`. The container sets it to
`/app/data`, which is the mounted volume. `vitest.config.mts` uses it to give
every test run a fresh database in a temporary directory.

---

## Provenance

`.agents/trace/trace-1.jsonl` is the reasoning behind every commit of the build,
written as the work happened. Each decision record carries the alternatives that
lost and the reason each one lost. Later sessions are in `trace-2.jsonl` and the
files after it.
