# Progress

**Where the work stands: the server is complete and live, and the interface has
started. Slices 1 and 2 of ten are done.**

This is the running record. It carries what was built, what the work found, and
what is left. Two other documents sit beside it and do not repeat it:

- [README.md](README.md) holds the component inventory — every part, its file,
  and whether it is built, planned or undecided. It also holds the `mvp.md`
  section 11 gate table. Two of the nine gates are met, and the other seven wait
  on the interface.
- [status-report.md](status-report.md) is a dated snapshot from Saturday
  afternoon, written for a reader who wants the weekend in one read. It is not
  updated as the work moves.

---

## The ten slices

The interface is built as ten vertical slices, one issue each, in dependency
order. The gate column names the acceptance test in `mvp.md` section 11 that the
slice closes.

| # | Slice | Issue | Gate | State |
|---|---|---|---|---|
| 1 | The shell and the palette | [#1](https://github.com/panos-zamos/contact-sheet/issues/1) | — | **Done** 2026-08-22 |
| 2 | Key entry and the credit balance | [#2](https://github.com/panos-zamos/contact-sheet/issues/2) | — | **Done** 2026-08-23 |
| 3 | One frame, end to end | [#3](https://github.com/panos-zamos/contact-sheet/issues/3) | 1 | Not started |
| 4 | The column browser | [#4](https://github.com/panos-zamos/contact-sheet/issues/4) | 6 | Not started |
| 5 | Edit and vary | [#5](https://github.com/panos-zamos/contact-sheet/issues/5) | 2, 3 | Not started |
| 6 | The held states | [#6](https://github.com/panos-zamos/contact-sheet/issues/6) | 5 | Not started |
| 7 | The whole-tree minimap | [#7](https://github.com/panos-zamos/contact-sheet/issues/7) | — | Not started |
| 8 | Demo mode | [#8](https://github.com/panos-zamos/contact-sheet/issues/8) | 7 | Not started |
| 9 | The keyboard and accessibility pass | [#9](https://github.com/panos-zamos/contact-sheet/issues/9) | 8 | Not started |
| 10 | The README and the reviewer write-up | [#10](https://github.com/panos-zamos/contact-sheet/issues/10) | 9 | Not started |

---

## Log

### 2026-08-22 — slice 1, the shell and the palette

Issue [#1](https://github.com/panos-zamos/contact-sheet/issues/1). Every
acceptance criterion is met. The `create-next-app` scaffold is gone.

| File | What changed |
|---|---|
| `src/app/globals.css` | The palette, both themes, and the Tailwind mapping |
| `src/app/layout.tsx` | Archivo and IBM Plex Mono, the product title, the theme attribute |
| `src/app/page.tsx` | The shell that slice 4 replaces with the column browser |
| `src/app/icon.svg` | The tab icon. `favicon.ico` from the scaffold is removed |

The palette is the `:root` block of `design/miller-columns.html`, which comes
from `design/build.py` plus the two tokens that needed names — `--check-stored`
and `--dot-dim`. Both themes are present. Only dark is drawn.

#### The two decisions

1. **`data-theme` drives the theme, not `prefers-color-scheme`.** Issue #1 asked
   for this choice, and `design/handoff.md` section 7 fix 4 asked for it before
   the palette moved. The document is fixed to `data-theme="dark"`. Nobody has
   drawn or checked a light screen, so the browser must not choose one. A later
   toggle changes one attribute. This defers the `mvp.md` section 9 rule that
   light and dark are both first class. It does not break it — the values are in
   the file and one attribute turns them on.
2. **Archivo loads as the variable font.** One file covers the 400, 500, 600 and
   700 that the design uses, and the built `@font-face` reads
   `font-weight: 100 900`. IBM Plex Mono has no variable cut on Google Fonts, so
   its two weights are named. `next/font/google` self-hosts both, and the served
   HTML carries no Google Fonts link.

#### What the work found

Tailwind 4 resolves an `@theme` block once at build time, so that block cannot
hold two palettes. The values sit in `:root` and `[data-theme="light"]`. The
`@theme inline` block maps them, which keeps the `var()` reference inside the
generated utility:

```css
.bg-ground { background-color: var(--ground) }
```

A component reads a token in one of two ways. Use the utility — `bg-ground`,
`text-dim`, `border-line` — or read the custom property directly with
`var(--accent)`, which is what the drawn HTML does. `--shadow` stays a plain
custom property, because Tailwind reserves the `--shadow-*` namespace for
box-shadow utilities.

#### Found beside the slice

`public/` was empty and untracked, and the `Dockerfile` copies it. Every build so
far ran in a working copy that holds the directory, so it never failed. An image
built from a fresh clone would have failed on that line. `public/.gitkeep` is now
tracked.

#### Checked

`npx tsc --noEmit`, `npm run lint` and `npm test` pass — 39 cases. `npm run
build` is the real gate for this slice, because the test suite covers the server
only. After the build:

- the CSS carries the accent `#e8913a` and the utilities that read the tokens
- the HTML carries the title `Contact Sheet`, three self-hosted `woff2`
  preloads, and no request to `fonts.googleapis.com`
- the page was opened at `localhost:3100` and read against the drawn ground,
  panel and accent

### 2026-08-23 — slice 2, key entry and the credit balance

Issue [#2](https://github.com/panos-zamos/contact-sheet/issues/2). Every
acceptance criterion is met. Built by a subagent, verified here. This is the
first slice where the browser talks to the server.

| File | What changed |
|---|---|
| `src/components/key-panel.tsx` | The panel. Five phases: checking, prompt, sending, accepted, held |
| `src/lib/key-outcome.ts` | The response-to-outcome mapping, away from React so it tests under the node environment |
| `src/app/api/session/key/route.ts` | A `GET` that answers whether the session holds a key, and the corrected failure mapping |
| `src/lib/bfl.ts` | `isKeyRejection`, which holds the measured vendor statuses |
| `src/app/page.tsx` | The panel replaces the slice 1 placeholder line, which was no longer true |
| `src/lib/poller.ts` | `resumeSession` counts only the frames it restarted |

#### The decisions

1. **The panel is a client component that asks a new `GET /api/session/key`.**
   A server component could read the key holder with no flash, but it would
   import `src/lib/db.ts`, which opens SQLite when the module loads. Under
   `output: "standalone"` that runs during the build prerender pass. The build
   confirms the choice — `/` still prerenders as static.
2. **The key never enters React state.** The input is uncontrolled, the value is
   read once from the `FormData` of the submit, and `preventDefault` stops the
   browser from putting it in the query string.
3. **The field is cleared on 200 and 401, and kept on 400 and 502.** A rejected
   key is worth nothing. A key that reached no vendor was never checked, and a
   visitor who must paste it again reads an outage as their own mistake.

#### What the work found

**The vendor never answers 401.** Measured against `GET /v1/credits` on
2026-08-23: a well-formed key the vendor does not know returns **403 `Not
authenticated`**, and a key it cannot parse returns **422 `Invalid API key
format`**. The route tested `err.status === 401` alone, so every rejected key
reached the visitor as "Could not reach Black Forest Labs." — the opposite of
what the issue asked for. `bfl.isKeyRejection` now holds the measured set, and
the route still answers 401 outward. `create` must not reuse it: that call
carries a body, so a 422 there means a bad prompt, not a bad key.

**`hasKey` now has two sources.** `GET /api/nodes` already returned it. The new
`GET /api/session/key` returns it too, because the nodes route reads the whole
tree for one boolean and returns no balance. Slice 4 should collapse them.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
56 cases, up from 39. `/` still prerenders as static, which proves no session or
database code reached the page bundle.

The three paths were driven by hand in Chrome against a production build, not
the dev server. A real key returned a real balance. A junk key returned "That
key was not accepted." and cleared the field. A vendor outage was simulated with
a local server answering 500, and it reads differently from a rejection and
keeps the key in the field.

The key does not leak. It is never in the serialised DOM, because the `value`
attribute is never set. `localStorage`, `sessionStorage` and IndexedDB are all
empty. `fetch`, `XMLHttpRequest` and `sendBeacon` were wrapped before the
submit, and exactly one request carried the key — the one POST. The address bar
stays clean. The server log and the SQLite file were grepped for the key and are
clean.

#### Found beside the slice

A high-effort code review of the tree found four defects, all of them older than
this slice. Two are fixed, and the two in `scripts/deploy.sh` are open — see
*What is left*.

---

### 2026-08-23 — the give-up clock destroyed the frame it protects

`src/lib/poller.ts` read the ten-minute give-up clock **before** the key check.
A container restart drops every key from memory, the frame waits for the visitor
to enter one, and after ten minutes of waiting the worker called it `Error`.
`Error` is terminal and `resumeSession` skips it, so entering the key never
revived the frame. The comment beside the wait says nothing is lost except the
wait. The code lost the frame.

The clock now measures work, not waiting: every tick that finds no key pushes
`workerStartedAt` forward. A frame that truly hangs with a key in hand still
gives up after ten minutes.

The old test advanced 5000 ms against a ten-minute clock, so it could not see
this. The new test advances eleven minutes. It was run against the unfixed file
first and fails there, which proves it covers the defect and not the fix.

---

---

## What is left

### Open defects, both older than slice 2

1. **`scripts/deploy.sh` does not forward `IMAGE_TAG` to the droplet.** The
   remote command passes `IMAGE` alone, so Compose falls back to `latest` from
   the droplet `.env`. `IMAGE_TAG=v2 ./scripts/deploy.sh` builds and ships `v2`,
   then starts a stale `latest` and reports success. This matters at slice 9.
2. **`scripts/deploy.sh --via` with no value exits silently.** The trailing
   `shift` fails under `set -e` before the usage message can print.

Both are recorded on issue
[#9](https://github.com/panos-zamos/contact-sheet/issues/9), which is the slice
that deploys and can prove the fix.

The third defect, the give-up clock in `src/lib/poller.ts`, is fixed — see the
log entry below.

### The rest

1. **Eight slices**, from the first frame to the write-up. Seven of the nine
   section 11 gates depend on them.
2. **The light theme is unbuilt.** The values are held in `globals.css` and
   nothing shows them. Turning it on needs a control and one checked screen.
3. **The shell holds no header and no chrome bar**, because the drawn 1440×900
   frame has neither. Slice 4 replaces the whole block.
