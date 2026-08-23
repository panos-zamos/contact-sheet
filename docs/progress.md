# Progress

**Where the work stands: the server is complete and live, and the interface has
started. Slices 1 to 4 of ten are done, and gates 1 and 6 are met on this
machine.**

**Nothing built today is deployed.** Section 11 opens with "done means
deployed", so a gate met on a laptop is not met. The last deploy ran on Saturday
afternoon and the live URL still serves the `create-next-app` scaffold. The
deploy is scheduled for slice 9, where the Lighthouse gate needs it.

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

## The ten slices and one checkpoint

The interface is built as ten vertical slices, one issue each, in dependency
order. The gate column names the acceptance test in `mvp.md` section 11 that the
slice closes.

**The deploy is its own step, between slices 6 and 7.** It was inside slice 9
until 2026-08-23. It moved because two gates were sitting met-on-a-laptop with
nothing but a deploy between them and being real, and slice 9 is second to last
in the queue — a first deploy that went wrong there would have had nothing
behind it.

| # | Slice | Issue | Gate | State |
|---|---|---|---|---|
| 1 | The shell and the palette | [#1](https://github.com/panos-zamos/contact-sheet/issues/1) | — | **Done** 2026-08-22 |
| 2 | Key entry and the credit balance | [#2](https://github.com/panos-zamos/contact-sheet/issues/2) | — | **Done** 2026-08-23 |
| 3 | One frame, end to end | [#3](https://github.com/panos-zamos/contact-sheet/issues/3) | 1 | **Done** 2026-08-23 |
| 4 | The column browser | [#4](https://github.com/panos-zamos/contact-sheet/issues/4) | 6 | **Done** 2026-08-23 |
| 5 | Edit and vary | [#5](https://github.com/panos-zamos/contact-sheet/issues/5) | 2, 3 | Not started |
| 6 | The held states | [#6](https://github.com/panos-zamos/contact-sheet/issues/6) | 5 | Not started |
| — | **Deploy the interface** | [#11](https://github.com/panos-zamos/contact-sheet/issues/11) | 1, 2, 3, 5, 6, 9 on the deployed site | Not started |
| 7 | The whole-tree minimap | [#7](https://github.com/panos-zamos/contact-sheet/issues/7) | — | Not started |
| 8 | Demo mode | [#8](https://github.com/panos-zamos/contact-sheet/issues/8) | 7 | Not started |
| 9 | The keyboard and accessibility pass | [#9](https://github.com/panos-zamos/contact-sheet/issues/9) | 8 | Not started |
| 10 | The README and the reviewer write-up | [#10](https://github.com/panos-zamos/contact-sheet/issues/10) | 9 | Not started |

Two issues sit outside the run and close no gate. [#12](https://github.com/panos-zamos/contact-sheet/issues/12) builds the details drawer, which no slice owned. [#13](https://github.com/panos-zamos/contact-sheet/issues/13) measures whether visitors deepen or branch, which is the rule slice 5 takes on trust.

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

### 2026-08-23 — slice 4, the column browser

Issue [#4](https://github.com/panos-zamos/contact-sheet/issues/4). Every
acceptance criterion is met, and **gate 6 is closed** — a reload restores the
tree with generating frames still counting.

The sheet, the stage and the prompt bar are gone. The page is the browser and
nothing else.

| File | What changed |
|---|---|
| `src/lib/miller.ts` | The port of `design/miller-tree.js` — the width rule, the tree, the five-column window, the packing and the minimap projection |
| `src/lib/use-frames.ts` | The stream loop from slice 3, moved out of the view, plus the `hasKey` read |
| `src/components/browser.tsx` | The five columns, the selection, the held slots and the selected block |
| `src/app/globals.css` | The tile and column CSS of `design/miller-columns.html`, in a components layer |
| `src/components/frame-tile.tsx` | Four size tiers, `role="option"`, a composed accessible name |
| `src/components/key-panel.tsx` | Takes `held` as a prop and fetches nothing of its own |
| `src/app/api/session/key/route.ts` | The `GET` is removed. `hasKey` has one source again |
| `src/components/sheet.tsx` | Deleted |

#### The three decisions worth reading

1. **Real CSS classes, not four tiers of Tailwind utilities.** Slice 3 chose
   utilities at one tier and said to weigh it again here. The three things the
   browser needs cannot be a plain utility: per-tier typography is a descendant
   selector, state styling is an attribute selector on the tile, and the focus
   ring changes with the tier. Slice 6 needs the second and slice 9 the third.
2. **The prompt and the composer sit outside the listbox.** Each column is a
   `listbox` and each card an `option`. A form inside an option is unreachable
   once a screen reader enters the list, and a non-option child of a listbox
   fails the `aria-required-children` audit that gate 8 reads. The block sticks
   to the bottom of the selected column instead — still the selection's own
   composer, and still not a global bar.
3. **The newest frame is the selection until the visitor picks one.** This is
   what closes gate 6. The selection is not persisted, so a reload always lands
   on the newest frame, which is the one whose clock the visitor came back to
   read.

#### What the work found

**The generation subtraction belongs inside `tree()`, not in the labels.**
`mx()` projects the generation number onto the minimap across seven columns. Had
the synthetic root been subtracted only where generations are displayed, every
minimap dot would have sat one column right and the deepest generation would
have fallen out of the box. Slice 7 would have inherited that silently.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
104 cases, up from 75. `/` still prerenders as static, which proves the tree
code reached the browser without pulling SQLite in.

The column behaviour was measured in Chrome, not inferred: widths `68, 136,
272, 544, 272`, the selected column at x=810 in a 1920 viewport, which is 122px
right of centre and correct. The selected column held its x across selections at
generation 5, generation 2, generation 1 and a root. Gate 6 was read off the
screen twice — a reloaded tile read `1:39`, and on a later reload `4:29`, seeded
from the server and never `0.0s`.

#### Found beside the slice, and fixed

1. **One failed read lost two answers.** `hasKey` now comes from
   `GET /api/nodes`, which is the right shape, but it coupled two answers to one
   request. A transient failure told the visitor both that they had no frames
   and that they held no key, and neither was ever corrected. A failed read is
   now a state of its own, with a **Try again** that makes the page recoverable.
2. **A keyless worker ran for ever.** The fix earlier today stopped the give-up
   clock destroying a frame that waits for a key, but pushing the clock forward
   on every keyless tick meant it could never fire at all. A visitor who opened
   the page after a restart and closed the tab left a two-second timer per frame
   running for the life of the process. A worker that nothing watches is now
   reaped after ten minutes — reaped and not failed, so the row stays unfinished
   and entering a key revives it.

#### Not verified, and said plainly

- A 68px tile in the clock state was never painted. Every 68px tile in the
  fixture was `Stored`.
- `:focus-visible` has never been drawn at either tier. The CSS is written.
  Slice 9 owns the pass.
- Below about a 1150px viewport the strip scrolls sideways. The body never
  scrolls horizontally and 1200px measures correctly, but narrower cases are
  unverified.

#### One anomaly left on purpose

The composer sits under the selection, but slice 4 does not send a `parentId` —
that is slice 5. So Generate makes a root, and the browser jumps back to
generation 0. Masking it for one slice would hide a real gap and then need
unpicking. **Slice 5 wires `parentId` and it disappears.**

---

### 2026-08-23 — slice 3, one frame end to end

Issue [#3](https://github.com/panos-zamos/contact-sheet/issues/3). Every
acceptance criterion is met, and **gate 1 is closed** — a visitor with a key
generates an image. Two real frames were generated and seen on screen, for 6
credits, about six US cents.

| File | What changed |
|---|---|
| `src/lib/node.ts` | The node vocabulary, in a module that imports nothing |
| `src/lib/db.ts` | Re-exports that vocabulary, so server code keeps one import |
| `src/lib/frame-view.ts` | Which drawn state a row is in, and whether its clock runs |
| `src/components/frame-tile.tsx` | The tile, ported from the drawn design |
| `src/components/composer.tsx` | One field and one Generate button |
| `src/components/sheet.tsx` | The grid, one stream per unfinished frame, and the clock anchoring |
| `src/lib/key-outcome.ts` | Extended with a second table for the nodes route |
| `src/app/api/nodes/[id]/stream/route.ts` | The `state` event carries `elapsedMs` |

#### The decision that shaped the slice

**`TERMINAL` is a value, not a type.** It lived in `src/lib/db.ts`, which opens
SQLite when the module loads, so a browser component could not read it without
pulling the database into the client bundle. It moved to `src/lib/node.ts`,
which imports nothing, and `db.ts` re-exports it. The build proves the split
held: `/` still prerenders as static.

#### What the work found

**A frame can run from `Pending` to `Ready` with no status event at all.** The
worker emits a status event only when the status changes, and on FLUX.2
`progress` is always null. A reloaded page therefore had nothing to anchor its
clock to. The `state` event the stream opens with now carries `elapsedMs`,
measured on the server. The browser clock is never the source — it can be
minutes off.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
75 cases, up from 57.

The clock was proved across a reload with real numbers: 3.3s before, 5.3s
after, with 2.200s of wall clock between the readings. A clock that restarted
would have read about 0.5s. The minute form was proved at no cost, by writing a
`Pending` row 95 seconds old into a scratch database and reading `1:52` off the
tile.

#### Found beside the slice, and fixed

A high-effort code review found seven defects. Four were fixed:

1. **`formatElapsed` drew `60.0s`** — a reading the format has no meaning for.
   `toFixed(1)` rounded after the branch read the raw value, so 59_950 ms to
   59_999 ms fell in the seconds form and rounded up. It now rounds to tenths
   first, so the reading and the branch read the same number.
2. **A message claimed "Nothing was spent"** when a generation failed to
   answer. `POST /api/nodes` inserts the frame and starts the worker before it
   responds, so a lost response leaves a frame that is running and will be
   billed. The message now says the frame may have started.
3. **A stream that closed on a status was never reopened.** The dead entry
   stayed in the open-streams map, so the guard refused every reopen for the
   life of the page while the tile counted up with nothing listening. The entry
   now leaves the map and a doubling backoff reopens it.
4. **`resumeSession` returned a structural zero.** The sheet opens a stream for
   every unfinished frame at mount, which registers a worker before any key
   exists, so the "frames already running" skip added in slice 2 skipped
   everything. The count is now every unfinished frame the key unblocks, and
   the route sends 0 when the session already held a key.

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

### Open defects

1. **`src/lib/poller.ts` can bill a generation twice.** A failure from
   `bfl.create` that is not a `BflError` — a socket reset, a timeout — is
   treated as retryable. If the vendor accepted the task and the response was
   lost, the next tick sends the identical body again: two tasks billed, and the
   first orphaned with no `polling_url`. It needs an idempotency design and the
   vendor may not support one. **Logged on purpose, not fixed.** It needs a
   network failure at an exact moment.
2. **One stream per frame meets the six-connection cap on HTTP/1.1.** In
   `next dev` over plain HTTP the seventh frame stalls everything, images
   included. Production runs behind Caddy over HTTP/2 and never meets the cap,
   so this is a dev-loop annoyance. **Left as it is.**
3. **`reg.inFlight` is global but documented as per-key.** The concurrency
   ceiling counts requests across every session, so one visitor with many frames
   in flight throttles another whose key has nothing outstanding at the vendor.
   Keying the counter by session would match the documented limit. **Logged, not
   fixed.**
4. **`scripts/deploy.sh` does not forward `IMAGE_TAG` to the droplet.** The
   remote command passes `IMAGE` alone, so Compose falls back to `latest` from
   the droplet `.env`. `IMAGE_TAG=v2 ./scripts/deploy.sh` builds and ships `v2`,
   then starts a stale `latest` and reports success. This matters at slice 9.
5. **`scripts/deploy.sh --via` with no value exits silently.** The trailing
   `shift` fails under `set -e` before the usage message can print.

The last two are recorded on issue
[#9](https://github.com/panos-zamos/contact-sheet/issues/9), which is the slice
that deploys and can prove the fix.

The third defect, the give-up clock in `src/lib/poller.ts`, is fixed — see the
log entry below.

### The rest

1. **Six slices and one deploy**, from edit and vary to the write-up. Five of
   the nine section 11 gates depend on the slices, and four more gates only
   become true where section 11 asks for them once the deploy runs.
2. **The light theme is unbuilt.** The values are held in `globals.css` and
   nothing shows them. Turning it on needs a control and one checked screen.
3. **The shell holds no header and no chrome bar**, because the drawn 1440×900
   frame has neither. Slice 4 replaces the whole block.
