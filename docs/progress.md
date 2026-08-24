# Progress

**Where the work stands: v1 is finished. Slices 1 to 6 and slices 8, 9 and 10
are done, and slice 7 is cut. All nine gates of `mvp.md` section 11 are met, and
the deployed site is the code.**

**Section 11 opens with "done means deployed", so a gate met on a laptop is not
met.** The interface first went live on 2026-08-23 at 16:36 UTC, from commit
`4cef6b6`, and further deploys followed as the last slices landed. The image that
answers today is built from `68798f0`, and the page states that commit in the top
corner and in a `build` meta tag.

This is the running record. It carries what was built, what the work found, and
what is left. Three other documents sit beside it and do not repeat it:

- [../README.md](../README.md) is the front door. It holds the product, the run
  commands, the nine gates in one table, and the write-up of how the weekend went
  — the numbers, the trace and the decisions that were overturned.
- [README.md](README.md) holds the component inventory — every part, its file,
  and whether it is built, planned or undecided. It also holds the `mvp.md`
  section 11 gate table with the measurement behind every row.
- [status-report.md](status-report.md) holds two dated snapshots, Saturday and
  Sunday, written for a reader who wants the weekend in one read. Neither is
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
| 5 | Edit and vary | [#5](https://github.com/panos-zamos/contact-sheet/issues/5) | 2, 3 | **Done** 2026-08-23. Gates 2 and 3 are met on the deployed site |
| 6 | The held states | [#6](https://github.com/panos-zamos/contact-sheet/issues/6) | 5 | **Done** 2026-08-23. Gate 5 is met on the deployed site against a real `Request Moderated`. `Content Moderated` stays proved against a fixture row |
| — | **Deploy the interface** | [#11](https://github.com/panos-zamos/contact-sheet/issues/11) | 9 | **Done** 2026-08-23. The interface is live, and later deploys carried the last slices. Gates 1, 2, 3, 5 and 6 were then closed there by hand, with a key |
| 7 | The whole-tree minimap | [#7](https://github.com/panos-zamos/contact-sheet/issues/7) | — | **Cut** at 18:00 on 2026-08-23, by the owner, to buy demo mode. It closes no gate, and the column browser answers the question it was for. The need behind it now sits on [#21](https://github.com/panos-zamos/contact-sheet/issues/21) |
| 8 | Demo mode | [#8](https://github.com/panos-zamos/contact-sheet/issues/8) | 7 | **Done** 2026-08-23 and deployed. Gate 7 is closed on the deployed site. Seven real frames, copied out of `data/` and committed |
| 9 | The keyboard and accessibility pass | [#9](https://github.com/panos-zamos/contact-sheet/issues/9) | 8 | **Done** 2026-08-23. Zero axe violations, and a Lighthouse accessibility score of 100 on the deployed site against a target of 95. The owner walked the keyboard path there as well |
| 10 | The README and the reviewer write-up | [#10](https://github.com/panos-zamos/contact-sheet/issues/10) | 9 | **Done** 2026-08-23. The root README carries the product, the nine gates and the write-up of the weekend |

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

### 2026-08-24 — the first screen, and the key form on a page of its own

Issue [#23](https://github.com/panos-zamos/contact-sheet/issues/23). Panos calls
this the first impression, and the measurement agreed with him. On the deployed
image at 1920×932 the first tile started **320.5px** down — 34.4% of the screen,
and 40% of an 800px laptop. The key form was 166.5px of that and the demo banner
97.5px. **The form was the bigger thief.** A visitor who had not yet decided
they wanted in was shown the whole of it, privacy paragraph included, above the
example sheet that is the thing worth showing.

The band draws one row now, at 24px inside 12px of padding, in every state.

| State | Band, before | Band, after |
|---|---|---|
| Demo, no key and no frames | 320.5px | **90.5px** |
| Key held, with frames | 320.5px | **90.5px** |
| Key lapsed, frames and no key | 320.5px | **90.5px** |
| Key accepted, with the credits and the frames that poll again | 320.5px | **90.5px** |

Measured in Chrome at 1920×932 and at 1440×800, against a production build. The
row holds one line at both widths in every state, including the widest one — the
state that carries the label, the balance and the count of frames that poll
again. The first tile is 9.7% of a 932px screen and 11.3% of an 800px laptop,
against a target of about 104px. The row wraps and never clips, so a 390px phone
draws three lines and the first tile starts at 144px, and no number is cut.

#### The three parts

1. **The form left the band.** `src/components/key-row.tsx` draws the state, the
   words and one link. It holds no phase and seeds nothing: the sheet answers
   `hasKey`, the browser derives the lapse note and demo mode, and the row draws
   what it is given. The panel it replaces seeded its phase once at mount so a
   guess could not stand for the life of the page — a row with no state of its
   own cannot make that guess at all.
2. **The form moved to `/key`.** `src/app/key/page.tsx` and
   `src/components/key-form.tsx`. Every property of the panel is carried:
   `event.preventDefault()`, an uncontrolled `type="password"` field, and the
   value read once from the `FormData` of the submit. The form also carries
   `method="post"`, which is new and which this page needs — see the defect
   below. In demo mode the Generate button is a link to the same page reading
   `Add key to generate`, so a shut control with a reason became a live one with
   a destination. Enter in the prompt field follows it, because the button draws
   the key.
3. **The demo note is one line that keeps the numbers.** Seven frames, 28.5
   credits, about $0.29. The second paragraph sits behind a `more` control,
   closed on the first paint. Open, it costs 88px, which is the visitor's own
   choice and less than the banner cost everybody always.

#### The funnel now runs through one page load

Section 11 of `mvp.md` makes the funnel demo mode → key entered → first
generation. It still does, and it now crosses a page. `mvp.md` is the record of
the MVP as delivered and is not rewritten, so the change is recorded here.

`/` is still the landing for a visitor with no key, and it still prerenders as
static. `/key` prerenders as static as well and reads no session. The route
table was read before and after the work.

#### The draft that survives the trip

Issue [#16](https://github.com/panos-zamos/contact-sheet/issues/16) carries what
the visitor typed in demo mode across to their own empty sheet, and Panos
overruled a decision to get it. A page load destroys every piece of client
state, so the drafts travel in `sessionStorage` through `src/lib/handoff.ts` —
19 cases in `tests/handoff.test.ts`.

**The key travels in none of it.** The module has no field for one, `decode`
drops every field the shape does not name, and two tests hold both. What travels
is the prompt text, the field it belongs to, where the trip started, and what
the server said about the balance. The store is the visitor's own browser, so
every value read back is tested and a store that throws answers "no trip".

The sheet decides whether a key is held and the trip only decorates that answer.
A store the visitor can write to must never be able to say a key is held when
the server says it is not.

#### Where the focus goes

A page load leaves the focus on the body, which strands a keyboard visitor at
the top of the document. Three answers, all watched in Chrome:

1. **Into the key page** — the field. The page is one field and one button, and
   a lapsed key explains itself in the description of that field, so a screen
   reader reads the reason on arrival. The page carries a title of its own,
   `Add your key`, which is what the router announces.
2. **Back with a key** — the prompt field. Their words are in it and Generate is
   the next act.
3. **Back with no key** — the link in the row that took them away. Escape on the
   key page is the same way out as the link beside it.

#### One defect the page created, and the fix

The panel was mounted by React after the sheet had answered, so a form of its
own could never be submitted before the handler existed. **A prerendered page
can be.** A visitor who presses Enter before the JavaScript arrives gets a
native submit, and the default method is GET — which puts the key in the address
bar, the one thing `event.preventDefault()` exists to stop. `method="post"`
answers it. Walked with JavaScript switched off: the field is in the HTML, the
submit leaves the address bar clean, and the way back is a real link.

#### What was measured

- **The funnel, end to end, in a headless Chrome**: land with no cookie, read
  the example sheet, type into a demo prompt field, press `Add key to
  generate`, paste a key at `/key`, and come back. The sheet is empty, the row
  says the key is accepted with the balance beside it, the typed words are still
  in the field, and the focus is in that field. A cancelled trip keeps the words
  as well, and so does the trip that Enter starts.
- **The keyboard**: Enter in the demo prompt field opens the key page and the
  words come back. Enter on the row link opens it too and lands in the key
  field, and Escape there returns to the sheet with the focus on the link that
  opened it. Both new controls are 24px targets — 52×24 and 39×24 — and both
  draw the accent ring at 2px offset when the focus arrives by Tab.
- **The tab stops**: the band gives one stop where it gave two. Measured on one
  three-frame sheet with no key, 6 before and 5 after, and 11 in demo mode
  either way.
- **axe-core 4.13.0**: zero violations on `/` with the row closed and open, and
  on `/key` before and after a rejected key.
- **Lighthouse 13.4.1**: accessibility 100 on both pages, with `target-size` at
  1. The one red is the `label-content-name-mismatch` of the frame cards, at
  weight 0, which is the reading the deployed site already has.
- `npm run lint`, `npx tsc --noEmit`, `npm test` (206 cases, 19 of them new) and
  `npm run build`, all clean.

The `/demo` route half of the issue waits. Panos deferred it on 2026-08-24.

---

### 2026-08-24 — a dark and a light theme, and the switch between them

Issue [#26](https://github.com/panos-zamos/contact-sheet/issues/26). The light
palette has been in `src/app/globals.css` since slice 1, and slice 9 fixed its
contrast beside the dark one. Nothing selected it. This slice ships it.

**The stylesheet carries the default and the script carries the override.** That
one sentence is the whole of the no-flash answer.

| Arm | Selector | Palette |
|---|---|---|
| 1 | `:root` | dark |
| 2 | `@media (prefers-color-scheme: light)` on `:root:not([data-theme="dark"])` | light |
| 3 | `:root[data-theme="light"]` | light |

A visitor who never presses the switch matches arm 1 or arm 2, and no script
runs before their first paint. Nothing can flash, by construction. Only a
visitor who pressed the switch carries the attribute, and one line of JavaScript
puts it there. `src/app/layout.tsx` no longer writes `data-theme="dark"` on
`<html>` — the attribute has to be absent, or arm 2 never fires.

**The no-flash claim is proved in the built HTML and not in a screenshot.** A
settled screenshot says nothing about the first paint. `.next/server/app/`
carries this, byte for byte, in `index.html` and in `key.html`:

```html
<script>try{var t=localStorage.getItem("cs.theme.v1");if(["light","dark"].indexOf(t)>-1)document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
```

No `async`, no `defer` and no `type="module"`. In `index.html` the stylesheet
link is at byte 642, this script at byte 1668 and `<body>` at byte 1909. The
script therefore runs after the stylesheet and before any element that paints.

**No hex is written twice.** Every value is named once, as `--dark-*` or
`--light-*`, and each contrast note stays beside the value it measures. The
three arms carry mappings only, and `color-scheme` follows the same three way
rule, so a system-light visitor gets light scrollbars and a light key field.

#### Two claims in the brief that the measurement did not support

1. **The light `--check-stored` was said to fail at 4.29 on `--panel`.** The
   arithmetic is right and the pair is not drawn. Chrome reports both uses of
   the token on `--ground` at 4.60: the check mark of a Stored frame in the meta
   line, and the key label in the band. The token is unchanged, and the note now
   sits beside the value.
2. **`suppressHydrationWarning` was expected on `<html>`.** The script sets an
   attribute the server never rendered, which is a mismatch. React 19.2 keeps
   the value and says nothing. Measured in a development build with a stored
   palette against the opposite system preference, with the prop and without it.
   Neither run wrote a word to the console, so the prop is not there.

#### The control

The switch rides in the row above the columns, `src/components/key-row.tsx`, in
all three states of that row. It is 24px, which is the target WCAG 2.5.8 asks
for, and it carries the same 2px accent ring at 2px offset as every other
control in the line.

It is the last item in the row and it is not pushed to the right end.
`.build-badge` is fixed in that corner at `z-index: 2` and would paint over it.

The name never changes. The button is a toggle called `Dark theme` and
`aria-pressed` carries the state, so nothing about the drawn text differs
between the server and the browser. Both glyphs sit in the markup and the
palette arms choose between them, which is why a visitor on a light system —
who carries no attribute at all — still sees the sun.

`src/lib/theme.ts` holds every rule and imports nothing. The inline script is
built from the same constants, so the key name, the attribute and the two
palette names cannot drift. 17 cases in `tests/theme.test.ts`, and five of them
run the inline script itself under `node:vm`.

#### What was measured

- **The band did not move.** First-tile offset at 1920×932, 1440×800, 1280 and
  390 wide, in four states of the row — demo, demo with `more` open, lapsed and
  key held. Every one of the sixteen numbers is the number the same build gives
  without the switch: 90.5px at the three desktop widths, 144px at 390, and
  178.5px and 286px with the disclosure open. **One number in the record is out
  by a pixel.** Issue #23 wrote the 390px band as 102.5px. Both builds measure
  it at 101.5px, before the switch and after it, so 101.5px is the reading.
- **One more tab stop in the band.** Demo gives three — `more`, `Add a key` and
  the switch — where it gave two, and the lapsed and held rows give two where
  they gave one. Nine Tab presses reach the switch from the top of the demo
  page.
- **axe-core 4.13.0**: zero violations in ten runs — `/` in four row states and
  `/key`, each one in both palettes. `target-size` was also run on its own and
  reports 14 passes and no violation.
- **Lighthouse 13.4.1**: accessibility 100 on `/` and on `/key`, in light and in
  dark, with `target-size` at 1 and `color-contrast` at 1. The one red is still
  the `label-content-name-mismatch` of the frame cards, at weight 0.
- **The ring is painted, not assumed.** Nine Tab presses reach the switch,
  `:focus-visible` matches, and a 40×40 clip holds 0 accent pixels before the
  focus and 195 after it in dark, 196 in light. No ancestor of the control
  clips.
- **The choice survives a reload**, in both directions, and a new tab of the
  same browser draws it on `/key` as well. A browser that throws when a script
  touches `localStorage` still draws the page, still lets the switch be pressed,
  and forgets the choice at the next load.
- `npm run lint`, `npx tsc --noEmit`, `npm test` (223 cases, 17 of them new) and
  `npm run build`, all clean. `/` and `/key` are still `○ Static`.

#### What this slice does not do

There is no third state. A visitor who presses once is pinned to their choice
until they press again, and nothing takes them back to "follow the system". The
switch is also on `/` alone. `/key` draws the chosen palette and carries no
control of its own, because the row that holds the switch belongs to the sheet.

---

### 2026-08-24 — four issues from the tracker, and the deploy that proves them

The first work after the ten slices. Panos set the order: the deploy and the
small interface items first, and the demo wording as the one that matters,
because it is the first impression.

**Gate 8 says where the keyboard walk happened.** Panos confirmed that he drove
the arrow keys, Tab, Space and Escape on the deployed site. The two gate rows
had said only that he reported the keys work, because the message before it
could read as an intention. `f8a7782`.

#### [#17] The server forgets the key on every restart and says nothing

`src/lib/session.ts` holds every visitor key in the memory of the process, which
section 6 of `mvp.md` requires. So a restart drops the key while the cookie and
the frames stay, and the visitor meets a panel that asks for a key in the words
of a first visit. **The design is right and the silence is the defect.**

`src/lib/key-lapse.ts` answers the words or null from three facts the browser
already holds — `read === 'ready' && !hasKey && frames > 0`. `KeyPanel` takes
them as a prop and never as a phase, because the phase is read once at mount and
a phase would stand for the life of the page. The note counts the visitor's own
frames, so demo mode and a first visit are excluded by construction and no
second guard is needed. Watched on screen in all three states against a scratch
database. `82e0044`, and `c89dada` gave the note the quiet rule after Panos
chose it: the accent means act here, and the rejection under the field is the
block that asks for a new answer.

#### [#28] The health check cannot tell you what is running

`GET /api/health` answered `{"ok":true}` and never said which build sent it, so
the deploy script could report a good deploy while the droplet served the
previous image. The route now answers the build identity, on the 503 path as
well. `scripts/verify-build.sh` reads the `build` field from the public URL and
compares it with the `NEXT_PUBLIC_BUILD_ID` of the image that ships.

Two details carry the value. **The expected build comes from `docker image
inspect` and never from `HEAD`** — with `--no-build` the image was made from an
older commit, so a check against `HEAD` would fail a correct deploy and replace
a false success with a false alarm. **An empty expected id exits 2, not 1**,
because an empty string compared with an empty answer matches and proves
nothing. `969125e`.

#### [#21] Quick navigation to the newest generation

`End` on a card, and a `newest` button in the head of the selected column.
`src/lib/quick-nav.ts` holds the rule, and one predicate serves both, so the
shut button and the refusing key can never disagree. The control rides in a row
that already exists and the band above the columns pays for it, so the tree
keeps its height — a constraint that came from [#23], where the band already
takes a third of the first screen.

Two defects came out of this one.

1. **A 13.5px button scores Lighthouse 96, not 100.** WCAG 2.5.8 asks for a 24px
   target, and the spacing exception cannot save a control under a sticky head
   because a tile scrolls beneath it. The head band is 24px for that reason.
   **The default axe run never sees this rule. Only Lighthouse does.**
2. **The focus ring was clipped along its top edge**, found in review. `.col-head`
   carries `overflow: hidden` for its ellipsis, and that clips the outline of a
   descendant. `align-items: center` seated a 24px button in a 24px line box
   flush on the head's top edge, leaving **0px of the 4px** the ring needs. The
   same class of defect as the slice 4 scrollport clip. Fixed with `padding: 4px 0`
   on `.col-head`, paid back out of `.col`, so the band and every tile stay put.

**Why it was missed the first time is worth keeping.** `:focus-visible` does not
match on programmatic focus in Chrome, so a forced-focus screenshot draws no
ring at all, and a full-page screenshot renders 2px too small to read. It was
settled by forcing the rule on and counting painted accent pixels per row.
`909c123`, `d52a893`, `68798f0`.

#### The deploy

One deploy carried all four, and it is the first exercise of the check that
[#28] added. The container reported healthy, and then the script asked
<https://sheet.holisticagency.com/api/health> which build answered:
`68798f0 answered. The build that shipped is the build that runs.`

Measured on the deployed site afterwards: the health route answers
`{"ok":true,"build":"68798f0","builtAt":"2026-08-24T09:31Z"}`, the `build` meta
tag agrees, **Lighthouse accessibility is 100** with `target-size` scoring 1 and
one red at weight 0, the three demo images answer 200 with no cookie and
`/i/{imageId}` answers 401 to a caller with no session. The three neighbour
containers were untouched, at 39 and 47 hours of uptime.

---

### 2026-08-24 — the whole-tree map

Issue [#7](https://github.com/panos-zamos/contact-sheet/issues/7), which absorbed
[#31](https://github.com/panos-zamos/contact-sheet/issues/31). Cut at 18:00 on
the Sunday and reopened a day later, because the site proved the hole the cut
left. Panos: *"I want to be able to jump to the youngest, to the far right, not
to the one that was last generated but is actually at the root."*

`last made` (issue #21) takes a visitor to the last row in creation order, and
after `Start a new frame` that row is a root. The five-column window shows five
generations around one selection. Neither reaches the far right of a sheet, and
neither shows the shape of the whole thing. A map answers both, because a dot a
visitor can see is a dot they can press.

| File | What changed |
|---|---|
| `src/lib/minimap.ts` | New. The geometry, the fit rule, the lift rule, the arrow rule and the words. 53 cases |
| `src/components/minimap.tsx` | New. The closed panel and the open map |
| `src/components/browser.tsx` | The panel is mounted, and a dot selects through `select` |
| `src/app/globals.css` | `--dot-dim` raised in both palettes, `--scrim` added, and the map rules |
| `tests/minimap.test.ts` | New |

#### The size comes from the packing, not from a number

A 4px dot can never be a 24px target, so the map has to open. The rule is short,
and it holds in both axes at once:

1. Two dots in different generations sit at different x, one `colGap` apart or
   more.
2. Two dots in one generation own disjoint, ordered bands of leaf slots, because
   that is what `assign` guarantees. They are one `rowGap` apart or more.

So holding both gaps at or above 24 is the whole of WCAG 2.5.8 here. `fit` takes
the room the window gives, grows the gaps into it up to a 44px cap, and never
goes under 24. Where 24 does not fit the box scrolls and the dots keep their
target — a map that shrank them would ship overlapping controls.

Measured in Chrome against a production build: 24 by 24 CSS pixels for every
dot, a smallest centre-to-centre distance of 44px at seven frames and at thirty,
and no pair under 24 anywhere. At 1440x932 the map holds 33 leaves without
scrolling and starts to scroll at 34, where the smallest gap is exactly 24.

#### `--dot-dim` failed WCAG 1.4.11 in both palettes

The dim dots are the frames the five columns cannot reach, which is the reason
this issue exists, so they are not decoration. `#4b443e` read 2.06 on the dark
`--ground` and `#a9a094` read 2.35 on the light one. Both are under the 3:1 that
a graphical object needs, and in the open map every dot is a control as well.
The two values are `#6d6660` and `#8a8175` now, which read 3.48 and 3.49 on
`--ground`, 3.41 and 3.25 on `--panel`, and 3.19 and 3.83 on `--raised`. Both
keep the channel steps of the old value, so the hue does not move, and both stay
under `--faint`.

#### The map is a modal dialog, and the reason is measurable

Every column keeps one tab stop, and the map floats over the strip. Without a
trap, Tab can put the focus on a card the map hides completely, which fails WCAG
2.4.11. axe has no rule for it and Lighthouse does not read it. The map is
`role="dialog"` with `aria-modal="true"`, two tab stops and a wrap, Escape
closes it and the focus goes back to the panel. Nothing is hidden with
`aria-hidden`, which would trip `aria-hidden-focus` with the focus inside.

#### The focus ring on a dot is `:focus` and not `:focus-visible`

A pointer press on the panel opens the map and puts the focus on a dot by
script. Measured in Chrome: `:focus-visible` does **not** match there, so the
ring would not have been drawn on the pointer path at all. It matches on the
keyboard path. `:focus` draws in both, and a dot is reachable only while a modal
map is open. Counted in painted pixels around the focused dot: 308 accent pixels
in dark and 315 in light, against 0 around an unfocused one.

#### The panel lifts, rather than covering the one control that matters

The panel floats over the strip, which Panos asked for, so it covers tiles. It
also reached the composer. Measured at seven widths: at 1920 and 1440 it covers
nothing, at 1280 it covers 13% of the Generate button with the centre still
pressable, and at 1200 and below it took the press.

No size and no inset fixes that. The composer sits at a y the layout decides
from the top of the page, and the panel sits at a y the window decides from the
bottom, so the two bands cross at some window height whatever the numbers are.
A right gutter on the strip would fix it and would cost the columns width.

Panos decided the panel lifts. It keeps its corner, its 22px insets and its
size, and it slides up far enough to clear the control, plus 8px. It covers a
tile instead, and tiles are large and there are many. `liftOf` in
`src/lib/minimap.ts` is the rule, with eleven cases of its own.

**Why it cannot oscillate.** A rule that asked what is under the panel would
read a layout the panel is part of: lift, nothing collides, drop, collide. Two
things stop it. Every input is independent of the answer — the resting rect
comes from the window and the size of the panel, never from where the panel is
now. And the controls to clear are chosen on the x axis, which a lift never
changes, so the panel rises above the topmost of them and the answer does not
depend on which one it happens to touch. A test feeds the lifted panel back in
as the resting one and gets zero, at the ceiling as well as below it.

Nothing is animated. A transition would chase a card that is still loading.

Measured at 1920, 1440, 1280, 1200, 1024 and 390, in the demo state and with a
sheet of thirty frames: `elementFromPoint` at the centre of every composer
control answers that control and never the panel. The panel reads `bottom: 22px`
where nothing collides and 156.5px to 158.6px where the lift is active, it stays
whole and inside the window, and the first tile does not move from 90.5px.
Twelve forced remeasures give one value, and a walk through six window sizes
returns the same number for the same size.

The open map does not lift. It is modal over a scrim, so every control under it
is already out of reach, and its size is worked out from the room between its
corner and the top of the window — a lift pushed it 70px past the top of an
800px window. It stays in its corner, where it still covers the lifted panel.

#### Found beside the slice

`scroll-padding` on the scrolling box. The scrollport clips at its padding box,
and `focus()` scrolls with `nearest`, which stops the moment the 24px target is
visible and leaves the ring half outside. At 34 and 35 leaves — the two
densities where the content overflows by less than the ring needs — the ring had
2px and 0px of room. It has 4px at every density now. Same defect as slice 4 and
issue #21, in a third place.

---

### 2026-08-23 — slice 10, the README and the write-up

Issue [#10](https://github.com/panos-zamos/contact-sheet/issues/10). The root
`README.md` was rewritten from the scaffold text it still carried. It now holds
the product, the live URL, a screenshot of demo mode, the run commands, the four
decisions that shape the code, the nine gates in one table, and the write-up of
the weekend that Panos asked for by name.

| File | What changed |
|---|---|
| `README.md` | Rewritten. It said "the interface is not complete" and "39 cases", both a day out of date |
| `docs/screenshot.jpg` | New. Demo mode at 1440 px, taken against a production build with an empty database |
| `docs/README.md` | The stale deploy paragraph, the test count, the minimap row and two rows that read "on this machine" |
| `docs/progress.md` | This entry, the header, five rows of the slice table and *What is left* |

**The screenshot is in `docs/` and not in `public/`.** `public/` is copied whole
into the runner stage and served at the site root, which is the trap that put an
axe-core build one deploy away from the live site during slice 5. A README image
has no reason to ship inside the container.

**Every number in the write-up is measured at commit `4f12761`**, the last commit
of the build, and the README says so. A figure measured at a named commit stays
checkable. A figure measured "now" is wrong as soon as the next commit lands.

#### What the work found

**The turn count and the token count are not in the trace.** They are in the
Claude Code transcripts for this project directory. Panos typed **45**
instructions over the weekend, 9,569 characters in total, and the sessions
carried **649.7 million** tokens. Of those, 627.6 million are cache reads — the
same context read again on the next turn — and 3.55 million are output. The
output is the figure that maps to written work.

**The Sunday is the shape worth seeing.** It carried 36 of the 58 commits on 18
typed instructions, because that is the morning the work moved to subagents. One
issue each, one at a time.

**One contradiction was found and fixed.** This file still said gate 8 waited for
a deploy, while `docs/README.md` said Lighthouse scored 100 on the deployed site.
The live `build` meta tag settles it — the deployed image is `43d3648`, and the
commits after it change documentation only.

**`docs/status-report.md` stays as it is.** Issue #10 asks for that, the file
already names itself as two dated snapshots, and it states that neither is
rewritten after the fact. A labelled snapshot contradicts nothing.

---

### 2026-08-23 — a draft for each frame

Issue [#16](https://github.com/panos-zamos/contact-sheet/issues/16). Not a
slice. The typed prompt was one string for the whole browser, so the words typed
under frame 004 were in the field of frame 007 as well, ready to go to the wrong
parent. Every frame carries its own draft now.

| File | What changed |
|---|---|
| `src/lib/drafts.ts` | New. The map, the key of the empty sheet, and the four rules that move a draft |
| `src/components/browser.tsx` | The map replaces the one string, and one key and one setter serve both composers |
| `src/components/composer.tsx` | Comments only. The component still reads one value and calls one setter |
| `tests/drafts.test.ts` | New. 19 cases over the map, the key of the empty sheet, and the hand-over from demo mode |

#### The decisions worth reading

1. **The map stays in the browser, beside the selection.** The reason slice 5
   lifted the prompt out of the composer has not gone away: the block sits under
   the selected card, so it remounts on every change of selection, and a string
   held in the composer is lost on every click. Measured rather than taken on
   trust — the input element is a different DOM node before and after an arrow
   key. State pushed back into the composer would have cost slice 5 its commit.
2. **The composer keeps its signature.** It reads one value and calls one
   setter, and the browser decides which frame the pair belongs to. A composer
   that took the map and the id would have to know the rule for the empty sheet
   as well, and two components would then hold one rule between them.
3. **The pair is bound at the render that drew the field.** That is what makes
   the child of a Generate start empty for nothing. The composer answers a 201
   by choosing the new frame and then clearing, and the setter it calls still
   names the frame the request went from. A key read from a ref would name the
   selection of the moment, which is the child, so the clear would land in the
   field the visitor is about to type in.
4. **The empty sheet gets a key of its own, `@new`.** `src/lib/ids.ts` mints a
   node id as `n_` and base64url, whose alphabet holds no `@`, so no frame can
   ever carry that name. The `@` matches `SYNTHETIC_ROOT` in
   `src/lib/miller.ts`, which is the same idea one file along.
5. **The draft of the demo frame moves to the empty sheet, and every other demo
   draft goes.** Slice 8 decision 4 promises that what a visitor types in demo
   mode is still in the field after the key is accepted, and a map keyed by node
   id breaks that promise on its own — the demo ids go, and the empty sheet
   names no frame. So the browser moves that one draft when the key is accepted.
   The rest name frames that cannot come back, because demo mode is derived and
   a key is a one-way door.

Which action clears a draft is the issue's own list. Generate and `Start a new
frame` clear the draft they were sent from, because both read the field.
`Vary this` reads no field, so it clears nothing. `Edit prompt` still overwrites
the draft of the frame it acts on — slice 6 decision 4 is unchanged.

#### What the work found

**The post-Generate case needed no rule at all.** A new frame carries a new id,
and no id can hold a draft that was never typed. Generate already empties the
field on success, so the parent loses its draft and the child starts with none.
The map made the second half free.

**A second origin cannot drive this app in development.** `http://127.0.0.1:3000`
serves the page and answers the API, and the HMR socket never connects, so the
client never hydrates and the sheet reads `Reading your sheet…` for ever. The
cause is `allowedDevOrigins`, which `next.config.ts` does not set. It costs
nothing in production and it blocks a second session in development, which is
the only way to reach demo mode on a machine whose dev server already holds a
key. **Logged, not fixed** — `next.config.ts` was in another agent's hands.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
166 cases, up from 147. `/` still prerenders as static.

The behaviour was measured in Chrome against the dev server, on the five real
frames of this machine. **Nothing was sent to Black Forest Labs.** `fetch` was
stubbed in the page, the stub answered every `POST` itself and refused any
request it did not recognise, and the key form was intercepted with a fixture
string. No fixture row was written: the node, image and session counts are 7, 7
and 8, the same three numbers as before the work. `public/axe-tmp.js` is removed.

Five measurements, in the words of the issue:

1. Type on 002, arrow to 003 — 003 is empty while 002 holds the words.
2. Arrow back to 002 — the words are still there. That is the case slice 5
   exists for, and it still holds.
3. The composer really does remount. The input element is a different DOM node
   after every change of selection, so the hard case is the one that was tested.
4. `Vary this` from 002 sent the frame's own prompt to the frame's parent, and
   the draft of 002 came through it untouched.
5. A prompt typed before the first frame exists reached the request that made
   it, and the new frame opened with an empty field.

axe-core 4.13.0 in the running page: **zero violations**, on the five-frame sheet
and again on a sheet with one new frame. The keyboard path is unchanged — the
arrows move the selection, Space reaches the field, and Escape returns to the
card with the typing kept. The hand-over from demo mode was walked as well: with
words in the field of a demo frame, an accepted key drew the empty sheet with
those same words in it.

### 2026-08-23 — three fixes from the owner list

Not a slice. Three faults the owner found by using the deployed site.

| File | What changed |
|---|---|
| `src/app/layout.tsx` | The build identity, as a `contentinfo` footer and as a `build` meta tag |
| `src/app/globals.css` | The `.build-badge` rule — fixed, top right, over the header band |
| `Dockerfile` | `BUILD_ID` and `BUILT_AT` build arguments in both the builder and the runner stage |
| `scripts/deploy.sh` | The build arguments, from the `COMMIT_TAG` the script already computes |
| `src/components/key-panel.tsx` | One row for `accepted` and `held`, a Cancel control, Escape, and the focus moves |

#### 1. The page says what it is

Nobody could read the deployed commit from the site. The droplet never builds,
so nothing at run time can read git: `scripts/deploy.sh` makes the image on a
laptop and ships it with `docker save | ssh 'docker load'`. The commit therefore
enters as a Docker build argument, the Dockerfile turns it into a
`NEXT_PUBLIC_` variable, and `next build` inlines it. The string is the same
`COMMIT_TAG` that names the second image tag, so the badge and the tag cannot
disagree.

It shows in two places. The top right corner of the header band carries it for a
person, and `<meta name="build">` carries it for `curl`. `npm run dev` sets no
build argument and shows `dev`. A `-dirty` suffix is drawn as it comes, because
it is true — `.claude/skills/prototype/` is untracked, so the tree is never
clean.

Proved in a built image, not only in the dev server. `docker build` with
`BUILD_ID=fcdbf64-dirty` and `BUILT_AT=2026-08-23T19:39Z`, run on port 3099 with
no volume: the served HTML carries both the meta tag and the visible badge, and
`printenv` in the container answers with the same two values. The container, the
image and the port are gone again.

#### 2. The key panel drew two heights for one fact

The accepted state was 195px and the held state was 48px, so a key that was
accepted took 147px from the column strip and a reload gave them back. The panel
disagreed with itself.

The phase logic is right and was left alone. `held` is seeded once at mount on
purpose, and the comment at the head of the file says why. `accepted` and `held`
are the same fact — the server holds a key — so they now draw the same row and
differ in one word. The credits join the row when they are known. Both states
measure **48px**.

The privacy paragraph left with the tall block. The prompt phase makes the same
statement above the field, which the visitor has just read, so the repeat cost
90px and said nothing new. **This is a content change and not only a layout
change**, and it removes two things and not one. The rate — *at one US cent a
credit* — went with the paragraph, and it is now written nowhere. The row still
says `— about $47.22`, so the money is there and the arithmetic behind it is
not. **This needs a decision:** put the rate back in the row, or let the dollar
figure stand alone.

#### 3. `Use a different key` had no way back

Two doors, and both were needed. Cancel sits beside Continue, so a visitor who
has never met the idiom can see it. Escape does the same thing, which is what
the composer already does to leave a block. The Escape handler is on the form
and not on the field, because the focus can also be on Continue or on Cancel.

Both doors are shut while a request is out, and Cancel is drawn only when the
server already holds a key. Cancel carries `type="button"`: it is inside the
form, and the default type would post the key the visitor is trying to keep.

The focus is the load-bearing half. Measured before the fix: pressing `Use a
different key` left the focus on the body, and so did a key that was accepted.
One effect now moves it — to the field when the form opens, and to `Use a
different key` when the form closes. Every path was walked: Cancel by click,
Escape from the field, and Escape from the Cancel button. All three land on
`Use a different key` and none lands on the body.

#### Checked

1. `npm run lint`, `npx tsc --noEmit`, `npm test` (166 cases over 10 files) and
   `npm run build` all pass. `/` still prerenders as static.
2. **axe-core 4.13.0 reports zero violations** in four states: held, prompt with
   Cancel, accepted, and held after a cancel.
3. The first draft of the badge was a `<p>` in the body and it was the only
   content of the page outside a landmark. axe reported one `region` violation
   for it. A `<footer>` is the `contentinfo` landmark, and the count returned to
   zero.
4. Nothing was sent to Black Forest Labs. `POST /api/session/key` was stubbed in
   the page for every run of the accepted path, and the stub counted one call it
   answered itself.
5. The badge stays inside the header band at every width. Checked with the strip
   scrolling: no column head and no tile is under it, and `pointer-events: none`
   means it can never take a click.
6. `public/axe-tmp.js` is removed, and `/app/public` in the built image holds
   `.gitkeep` and `demo/` only.

#### Found beside the fixes

1. **`GET /api/health` answers `{"ok":true}` and does not say what is
   running.** `scripts/deploy.sh` waits for that route, so a deploy can report
   success while the droplet serves the previous image. The build identity is
   now in the page and could be in the health answer, which would let the script
   check what it really shipped. The route is outside these three fixes and was
   not touched.
2. **The key field uses `disabled` while a request is out.** A disabled field
   cannot hold the focus, so the focus falls to the body for the length of the
   request. `src/components/composer.tsx` met the same fault in slice 9 and
   fixed it with `readOnly`. The key panel still has it. It is a pre-existing
   fault and it is left alone, because `submit` has no second-request guard and
   the change needs one.

---

### 2026-08-23 — slice 9, the keyboard and accessibility pass

Issue [#9](https://github.com/panos-zamos/contact-sheet/issues/9). Every
acceptance criterion is met on this machine. **Gate 8 is not closed**, because
section 11 says done means deployed and the deploy comes after review.

Measured here: **axe-core 4.13.0 reports zero violations**, on a real five-frame
sheet and in demo mode, down from `color-contrast` on 12 nodes and
`page-has-heading-one` on 1. **Lighthouse 13.4.1 scores accessibility 100**
against a local production build, where the gate asks for 95.

| File | What changed |
|---|---|
| `src/app/globals.css` | `--faint` in both palettes, the column gutter that stops the focus ring being clipped, and the ring on a selected tile |
| `src/lib/miller.ts` | `neighbour`, the pure tree walk the four arrow keys read. It holds the three edges |
| `src/lib/elapsed.ts` | `ANNOUNCE_MS`, `announceStep` and `spokenElapsed`, and a tick rate on `useElapsed` |
| `src/components/frame-tile.tsx` | The four arrows, Space to the prompt field, and `onMove` |
| `src/components/browser.tsx` | The move, the live region, the hidden `h1`, the focus after Generate, `--col-w` and the return from Escape |
| `src/components/composer.tsx` | `readOnly` while a request is out, `aria-disabled` on the two buttons, and Escape |
| `tests/miller.test.ts` | 9 cases over `neighbour` and its edges |
| `tests/elapsed.test.ts` | 8 cases over the announcement cadence and the spoken reading |

#### The decisions worth reading

1. **`--faint` is `#89827a`, not the `#817a6f` the issue offered.** The issue
   measured the token against `--ground` at 3.375:1. `--panel` is lighter than
   `--ground`, so it is the harder test, and there are two more grounds:
   `--raised` on the tile and `--on-accent` in the prompt row. `#817a6f`
   measures 4.63, 4.54, **4.24** and **4.46** on the four, so it fails two of
   them. `#89827a` is the old value with 31 added to every channel — the hue
   does not move at all — and it measures 5.19, 5.08, 4.75 and 4.99. The ladder
   holds at 16.70 > 6.92 > 5.19. The light palette had the same defect the
   other way round and needed a **darker** value, not a lighter one.
2. **The arrow keys are a pure function in `miller.ts`.** `neighbour(tree, id,
   direction)` answers the frame an arrow moves to. Up and down are the
   siblings, which are the items of the column. Left is the parent and right is
   the first child. Three edges: no wrap at either end of a column, nothing for
   left in generation 0, and nothing for right on a frame with no edits. The
   component reports a direction and never sees the tree, so `tests/miller.test.ts`
   holds the edges instead of a claim.
3. **Every arrow moves the selection and never the focus.** The tab stop of a
   column is derived from the selection, so moving the selection is what makes
   the roving `tabIndex` follow, and the `[selectedId]` effect is what brings
   the column into view and puts the focus back on a card that remounted. An
   arrow that focused a card directly would leave the tab stop behind.
4. **One live region, mounted once, off screen.** It never says the selection —
   the card announces its own name when the focus lands on it, so the region
   would double every arrow key. It says two things: the clock of the selected
   frame while it runs, rounded down to ten seconds, and one sentence when any
   frame stops. Over a two minute run the drawn number changes 1200 times and
   the words change 12.
5. **The prompt field is `readOnly` while a request is out.** A disabled field
   cannot hold the focus, so Generate dropped the focus to the body for the
   length of the request and the composer then remounted under the new child.
   `created()` now raises the same flag a pointer click raises, so the focus
   lands in the prompt field of the new frame. The two buttons take
   `aria-disabled` for the same reason, which is the pattern demo mode already
   uses.
6. **One hidden `h1`.** Lighthouse does not run `page-has-heading-one` in the
   accessibility category — the run confirmed it, so the heading buys no score.
   It is built for the reading: the page carries no name on screen, so a
   visitor who navigates by heading had nothing to arrive at, and the column
   heads were level two under no level one.

#### What the work found

**The focus ring of slice 4 was cut in half, and nobody could see it.** A tile
is `width: 100%` of its column, and `.col` clips both axes — `overflow-y: auto`
forces `overflow-x` to `hidden`, and CSS gives no third option, because a
`visible` or `clip` value on one axis computes to the scrolling value of the
other. So the ring was painted outside the scrollport on the left and the right
and reached the screen as two horizontal bars. It was measured with an 8px probe
ring: the top and the bottom drew, and neither side did.

The column carries an 8px gutter on each side now. `--col-w` holds the width
that `miller.ts` decides, the border box is that width plus the two gutters, and
a matching negative margin keeps the outer size. The content box, the drawn tile
sizes and the 20px strip gaps are all unchanged, and the clip box gains the room
a 3px ring at 4px offset needs. Measured after the change: 68, 136, 272 and 534
px of tile, and 20px between the content boxes, exactly as before.

**Focused and selected drew the same thing.** A selected tile carries a 2px
`--accent` border, so an accent ring one gap outside it is the same colour
twice. The ring on a selected tile is `--text` now, which also reads on a
photograph — a surface the stylesheet did not choose.

**One Lighthouse audit still fails, at weight 0.** `label-content-name-mismatch`
says the visible meta line of a card — `003 Stored 2 edits ›` — is not inside
its accessible name, `Frame 003, Stored, 2 edits, group of people…`. Three fixes
were tried in the running page: the meta line copied into the name verbatim, the
same without the chevron, and the chevron hidden from the accessibility tree.
None of them clears the rule. The only thing that would is to drop the frame
word and the prompt from the name, which is worse for the visitor the rule
protects. The rule is `experimental` in axe, it does not run by default, and
Lighthouse gives it weight 0, so the score is 100 with it failing. **Left as it
is, on purpose.**

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
147 cases, up from 130. `/` still prerenders as static.

1. **axe-core 4.13.0 in the running page.** Zero violations on the real
   five-frame sheet at `localhost:3000`, and zero in demo mode against a
   production build. Before the work: `color-contrast`, serious, `wcag2aa` and
   `wcag143`, on 12 nodes, and `page-has-heading-one`, moderate,
   `best-practice`, on 1.
2. **Lighthouse 13.4.1**, `--only-categories=accessibility`, against
   `next build` plus `next start` on port 3001 with a temporary `DATA_DIR`, so
   the run met demo mode and `data/` was never opened. **Accessibility 100.**
   26 audits pass, 49 do not apply, and the one that fails carries weight 0.
3. **The arrow keys, on both sheets.** Left in generation 0, up on the first
   card and down on the last all move nothing and all call `preventDefault`.
   Right crosses to the first child and left to the parent. The tab stop count
   follows the selection at every step.
4. **The column comes into view and the browser does not jump.** Measured in a
   900px scrollport with a 1440px strip: the first arrow across a column moved
   the strip 204px, which is the least that brings the 544px column into view,
   and four more arrows moved it no further.
5. **The focus after Generate.** `POST /api/nodes` was stubbed in the page and
   answered a fabricated 201, so nothing reached Black Forest Labs and nothing
   was written to `data/`. While the request was out the focus stayed in the
   field, which reported `readOnly` and `aria-busy`, and Generate reported
   `aria-disabled` and not `disabled`. After the answer the focus was in the
   prompt field of the new frame.
6. **The live region.** A row that changed from `Pending` to `Stored` put
   `Frame 006 stopped. Stored.` in the one `aria-live="polite"` region, which is
   `sr-only` and mounted in the header.

**Real key delivery through the browser tool stopped part way through the
session.** Two real Tab presses were recorded first, and the second of them drew
the ring that proved `:focus-visible` on a real keyboard focus. After that no
key or click reached the page, in three tabs and after a reconnect. The rest of
the walk was driven by `KeyboardEvent` dispatch on the focused element, which
runs the same React handlers and the same state path, and the tab order was
enumerated from the DOM — there is no positive `tabindex` anywhere, so the tab
order is the DOM order of the tabbable elements. What that method does not prove
is the browser's own default action on an arrow key, and every arrow calls
`preventDefault` for exactly that reason.

---

### 2026-08-23 — the second deploy, demo mode

Demo mode is live. The image grew from 294 MB to 296 MB, which is the seven
prepared JPEGs.

The one thing slice 8 could not prove on this machine was proved before the
deploy and again after it: `public/demo/` reaches the served root of the
production image. All seven files answer 200 at full byte length inside the
container, and again over HTTPS with no cookie. The guard they must not weaken
holds — `/i/{imageId}` answers 401 with no cookie and 401 to a made-up one.

The bytes that were checked are the bytes that shipped: the image was built,
run, health-checked with the compose command, and then sent with `--no-build`.

`a-apps-caddy`, `a-apps-projects` and `a-apps-todo-list` were up 23 and 31 hours
before the deploy and up after it.

**Gate 7 is the first gate met on the deployed site**, because it is the only
one that needs no key.

### 2026-08-23 — the deploy

The interface is live. <https://sheet.holisticagency.com> served the
`create-next-app` scaffold for a day and a half, and it now serves the column
browser. Gate 9 is true in the spirit as well as the letter.

**The two deploy-script defects were fixed first, and proved without a
droplet.** A `PATH` stub of `ssh`, `scp` and `docker` caught the composed remote
command, and real Compose v2.21.0 confirmed that a command-line `IMAGE_TAG`
beats the `IMAGE_TAG=latest` in the droplet `.env`. `--via` with no value now
prints why it stops.

**The image was run here before it was shipped.** Built from the working tree,
started with the compose environment, and checked with the compose health
command word for word: `/api/health` answered `{"ok":true}`, `/api/nodes`
answered, the title was `Contact Sheet`, and SQLite made its WAL in the volume.
The deploy then ran with `--no-build`, so the bytes that were checked are the
bytes that shipped. 294 MB in the image, about 110 MB over the wire.

**Nothing else on the droplet moved.** `a-apps-caddy`, `a-apps-projects` and
`a-apps-todo-list` were up 22 and 30 hours before the deploy and are up after
it. The apex answers 200. No `--remove-orphans`, and no Caddyfile was touched.

**One risk was closed on the way.** `public/` is copied whole into the image and
everything in it is served at the site root. An axe-core build sat there twice
during the accessibility work of slice 5, and a deploy in that window would have
published 580 KB at the root of the live site. `.gitignore` and `.dockerignore`
now catch it.

**What the deploy did not prove.** Gates 1, 2, 3, 5 and 6 all need a Black
Forest Labs key in the key panel of the deployed site. The code that met them
here is the code that is live, and that is not the same as seeing them there.
One generation and one moderated prompt on the live site closes all five.

### 2026-08-23 — slice 8, demo mode

Issue [#8](https://github.com/panos-zamos/contact-sheet/issues/8). Every
acceptance criterion is met, and **gate 7 is closed**. A visitor with no key
lands on a tree of seven real frames, moves through it, and reads every prompt.
The three controls that spend money are shut and say why.

**Nothing was generated for this.** Seven frames made with a real key on this
machine already held the whole argument, so they were copied out of `data/` and
committed. The prompts, the seeds, the costs and the timings are the ones the
vendor returned. `mvp.md` section 6 asks for about a dozen nodes and this is
seven, because seven frames a person made say more than twelve an agent
commissions.

| File | What changed |
|---|---|
| `public/demo/*.jpg` | Seven images, 2.6 MB, copied out of `data/images/`. `public/` is served at the site root, so they need no route and no session |
| `src/lib/demo-tree.ts` | The seven rows, with the real metadata. It imports a type and nothing else |
| `src/lib/frame-view.ts` | `imageHref` maps an image id to `/demo/{id}.jpg` or to `/i/{id}`. It is the only place that knows the difference |
| `src/components/frame-tile.tsx` | The tile draws from `imageHref` and no longer builds the URL itself |
| `src/components/composer.tsx` | The `reason` prop. It refuses all three actions and names the paragraph that says why |
| `src/components/browser.tsx` | The demo rows, the banner, the landing selection, and one line for the visitor who just left the demo |
| `src/app/globals.css` | `.demo-note` and its two children |
| `tests/demo-tree.test.ts` | 11 cases over the fixture and the tree it makes |
| `tests/image-route.test.ts` | 6 cases over `GET /i/{imageId}`, the guard demo mode must not weaken |

#### The decisions worth reading

1. **The images are committed files under `public/`, not a second route.**
   `public/` is copied whole into the runner stage and every file in it is
   served at the site root with no cookie. A `/demo/i/{id}` route would be a
   path check and a cache header to write again for bytes a static file server
   already gives away. The alternative that was rejected outright is a demo
   branch inside `/i/{imageId}` — that guard is the one thing keeping a
   stranger away from a visitor's images, and it takes no exceptions.
2. **Demo mode is derived, and there is no way back to it.** Three facts the
   browser already holds decide it: the read answered, this visitor has no
   frames, and the server holds no key. No flag can then disagree with the
   sheet, and nothing has to be cleared when a key arrives. A way back would be
   a trap: with a key held and a demo frame selected, Generate would post the
   id of a node that is not on the visitor's sheet, and the route would answer
   404. Section 11 names the funnel in one direction.
3. **The three controls carry `aria-disabled`, not `disabled`.** The disabled
   control is the invitation, so it has to be reachable. A real `disabled`
   attribute takes a button out of the tab order, and a keyboard visitor would
   meet three buttons that do nothing and no words that say why — gate 8
   working against gate 7. The callbacks refuse the work instead, and all three
   buttons name the reason with `aria-describedby`.
4. **The prompt field stays live.** What the visitor types in demo mode is
   still in the field after the key is accepted, because the prompt string
   belongs to the browser component and not to the composer. Slice 5 put it
   there for a different reason and this slice gets it for nothing.
5. **The landing frame is generation 2, not the newest.** A real sheet opens on
   the newest frame. The newest of the seven is the end of a chain, and the
   window around it hides the branch. Frame 006 fills four of the five columns
   and puts both answers to "with flying aircraft over" side by side at 272 px.

#### What the work found

**A session id is a credential, and a fixture is a public file.** The rows carry
`s_demo` and not the two real session ids they were copied from. A session id is
the value of the `cs_session` cookie, and one in a client bundle is a bearer
token in a client bundle. Nothing in the interface reads the field, so the
substitution costs nothing.

**A demo image id can never be a real one.** `src/lib/ids.ts` mints `i_` for a
stored image and nothing else, so the `d_` prefix is safe by construction. A
test asserts both halves rather than trusting the reading.

**The rename is the failure to guard against.** Every demo image is a committed
file that no route and no row protects, so an id changed in the module with a
file left behind under `public/demo/` is a wall of broken images on the landing
page, and the type system cannot see it. Two tests close it: every id has a file
of more than 1 kB, and `public/demo/` holds no file that no id names.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
**130 cases over 9 files**, up from 113. `/` still prerenders as static.

Measured in Chrome against the development server, on a host with no session
cookie:

1. **The images serve with no cookie.** All seven answer 200 with
   `Content-Type: image/jpeg` and their full length, on a request that carries
   no cookie at all. The six that the landing window draws all report
   `naturalWidth` 1024.
2. **The private route is unchanged.** `/i/{imageId}` answers 401 with no
   cookie and 401 for a cookie that names no session row. **The 404 to a
   stranger who holds a session of their own is proved by
   `tests/image-route.test.ts` against a temporary database, not against the
   development server.** A request with a valid cookie makes `currentSession`
   write `last_seen_at`, and `data/` is state this work must not touch. The
   test drives the route module itself with a mocked cookie jar, so the code
   under test is the code that ships.
3. **Nothing that spends money can be pressed.** All three controls report
   `aria-disabled="true"`, `disabled` false and `tabIndex` 0. Three clicks, a
   form submit and Enter in the field sent **zero** requests, read off a
   `fetch` stub in the page.
4. **Selecting and moving work.** A pointer selection moved the browser to
   frame 005 and sent the focus into the prompt field. Enter on frame 001 moved
   it two generations back and left the focus on the card. The five column
   widths stayed 68, 136, 272, 544 and 272 through both moves.
5. **Entering a key ends demo mode and loses nothing.** With `fetch` stubbed to
   answer the key post and never leave the page, the tree and the banner went,
   "No frames yet" arrived with the line that says the example sheet is gone,
   Generate lost its `aria-disabled`, and the prompt typed in demo mode was
   still in the field.
6. **A visitor with frames never sees the demo.** On the host that holds a real
   session, the sheet drew its own five frames, no banner, no locked control,
   and every image came from `/i/` and none from `/demo/`.
7. **axe-core 4.13.0 in the running page.** Two violations, both pre-existing:
   `color-contrast` at serious impact on 13 nodes, and `page-has-heading-one`
   at moderate impact on 1. Every one of the 13 is an existing `--faint`
   foreground — the two labels, the key panel paragraph, three column heads,
   five edit counts and the composer hint. **No word added by this slice is in
   the list**, because the banner and the reason use `--dim`, `--text` and
   `--accent` only. `nested-interactive` passed on 16 nodes and
   `aria-required-children` on 4. Nothing focusable sits inside a card, every
   child of every `role="list"` is a `listitem`, and no element carries
   `aria-current="false"`.

**Nothing was sent to Black Forest Labs and nothing was written to `data/`.**
The `fetch` stub answered every request that could have reached the vendor. The
node, image and session counts in the live database are unchanged at 7, 7 and 8,
and the seven image files still carry their original checksums.

#### Not verified, and said plainly

- **The accepted key path was not run against the vendor.** `POST
  /api/session/key` calls `ensureSession` before it validates, so a visitor with
  no cookie gets a row and a cookie, and `resumeSession` returns 0 for a session
  that has no frames. That is read from the route and from the browser half
  above, not seen end to end. Gate 7 does not ask for it.
- **Demo mode is not seen on the deployed site.** The images are committed and
  the runner stage copies `public/` whole, so the next deploy carries them.
  Nobody has loaded <https://sheet.holisticagency.com> since this change.
- **A real pointer click could not be delivered** by the browser tool on the
  cookie-free host, so the two selections were driven by dispatched events with
  the click count the tile reads. The code path is the one slice 5 measured with
  a real click and it is unchanged.

#### Found beside the slice

**The head of this file was stale before this slice and is corrected here.** It
said that nothing built that day was deployed and that the live URL served the
`create-next-app` scaffold. The deploy entry below it says the opposite, and the
deploy entry is right.

**`public/` files are served with `Cache-Control: public, max-age=0`.** Every
visit therefore revalidates 2.6 MB of images, and the answer is a 304 against
the `ETag`. It costs a round trip per image per visit and no bytes. Caddy sits
in front of the container and adds no cache header of its own. Outside this
slice, and worth a `Cache-Control` on the demo path later.

### 2026-08-23 — slice 6, the held states

Issue [#6](https://github.com/panos-zamos/contact-sheet/issues/6). Every
acceptance criterion is met, and **gate 5 is met on this machine against a
fixture row**. No prompt was sent that Black Forest Labs held, so the vendor
half of the gate is untested — see *Not verified* below.

The four glyphs were already in the tile from slice 3. What this slice adds is
the words, the one action beside `Generate`, and the change to the composer that
makes the action lead anywhere.

| File | What changed |
|---|---|
| `src/lib/frame-view.ts` | `heldState` gives each held kind its action, its note and its hint. `requestParent` decides what a new request hangs from |
| `src/components/composer.tsx` | The target of `Generate`, the third button that replaces `Vary this`, and `recover` for `Edit prompt` |
| `src/components/browser.tsx` | The held note in the selected block, above the composer |
| `src/app/globals.css` | `.held-note`, `.held-state` and `.held-detail` |
| `tests/frame-view.test.ts` | Nine cases for `heldState` and `requestParent` |

#### The decisions worth reading

1. **A request made from a held frame goes to that frame's parent.** This is the
   whole slice in one line. `POST /api/nodes` answers 409 for any parent that
   holds no image, and a held frame never gets one, so `Edit prompt` would have
   put the visitor's words in a field whose `Generate` button could never work.
   The new frame arrives **beside** the held one and not under it, which is the
   request the visitor meant: the same edit of the same image, in different
   words. A held root has no parent, so it makes another root.
2. **`Try again` and `Vary this` are one callback.** A held frame carries its
   `prompt`, its `parent_id` and its `upsample`, and it holds no seed, because
   the worker records a seed only from a result. So the body of a repeat is the
   body of a variation, to the byte. `Run it again` is the same request under
   the third word the issue draws.
3. **The held action replaces `Vary this` rather than joining it.** Two buttons
   that send identical bodies under different words is a worse interface than
   one. There is nothing to vary in a frame that made no image, and a repeat of
   words the model held would be held again — so a held frame has one way on.
4. **`Edit prompt` overwrites what is typed.** Slice 5 decision 2 protects a
   typed prompt from a **change of selection**, which is incidental. This is an
   explicit press of a button that says what it does, so it fills the field with
   the frame's own `prompt` and moves the focus there.
5. **The action is in the block and never on the card.** The drawn file puts an
   underlined `.ph-action` button inside the tile. The card is a `role="button"`
   now, so a button inside it is the axe `nested-interactive` failure that gate
   8 reads. The action sits beside `Generate` and `Start a new frame`, where
   slice 5 put the other two. **This is the one deliberate departure from
   `design/miller-columns.html`.**
6. **The note is a plain paragraph, never `role="alert"`.** An assertive
   interruption is the opposite of the neutral card gate 5 asks for, and the
   state word is already in the accessible name of the card above.

#### What the work found

**`mvp.md` writes these events for a developer, and the card must not.** Section
4.1 says the prompt was "refused" and the image "withheld". Those are accurate
and they read as an accusation. The card says what happened instead — "The model
held these words and made no image" — and a test now fails on `refuse`,
`reject`, `withheld`, `fail` and `violate` in any note or hint, so the tone
cannot drift back by accident.

**A `Stored` row that lost its image gets the same way out as an `Error`.**
`heldState` reads the drawn kind and not the status column, so that defect row
is recoverable rather than a dead card. The words are chosen to be true of both:
no image was stored, whatever the status says.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
113 cases, up from 104. `/` still prerenders as static.

The behaviour was measured in Chrome against the dev server, on nine fixture
rows that were inserted for the read and removed after it. **Nothing was sent to
Black Forest Labs.** The dev server still held a key in memory, so `fetch` was
stubbed in the page and every `POST /api/nodes` was read off the stub.

1. **All four states render at every tier.** One chain of five frames carried
   the four held frames as children of its root. Selecting each frame of the
   chain in turn drew that one column at 544px, 272px, 136px and 68px. At 68px
   the state word leaves the screen and the glyph and the frame number stay,
   which is `design/handoff.md` section 7 fix 3.
2. **The two moderation states differ in shape only.** Both glyphs compute to
   the same colour, `rgb(160, 152, 144)`. `Request Moderated` is
   `fill="none"` with a stroked bar and `Content Moderated` is
   `fill="currentColor"` with a bar in the panel colour. The accessible names
   carry the state word at every tier.
3. **The three actions send the right bodies.** `Edit prompt` sent nothing and
   filled the field with the frame's own prompt, and the active element became
   `cs-prompt`. `Generate` then sent `parentId` of the **parent**, not of the
   moderated frame. `Try again` sent
   `{ prompt, parentId: the parent, upsample: true }` and **no seed**.
   `Run it again` sent the same shape.
4. **The 409 that decision 1 exists for was measured.** A real
   `POST /api/nodes` with the held frame as the parent answered **409, "That
   frame has no image to edit."** and created no row. The route checks the
   parent before the insert, so the proof cost nothing.
5. **axe-core 4.13.0 is clean.** With a held frame selected, the violations are
   `color-contrast` on 9 nodes and `page-has-heading-one` on 1 — the two that
   were there before. Every contrast node is the one pre-existing foreground
   `#6b645c`, and none is a new element. `nested-interactive` counted **0**, and
   every child of a `role="list"` is a `role="listitem"`.

#### Not verified, and said plainly

- **No live moderated generation exists.** The four held rows were written by
  hand. The drawing does not care how a row arrived, and `worker.test.ts`
  already covers the poller writing those statuses, so the card is proved. What
  no fixture can witness is Black Forest Labs answering `Request Moderated` for
  a real prompt. **One live moderated generation closes the rest of gate 5.**
- Gate 5, like gates 1, 2, 3 and 6, is met on a laptop and waits on the deploy.

#### Found beside the slice, and left alone

**`Generate` on a `Pending` frame answers 409 as well.** The route checks the
parent's image, and a frame that is still working has none. It is older than
this slice, it corrects itself the moment the frame stores, and it is not a dead
end. `requestParent` deliberately does not step over it: a `Pending` frame will
become a parent, and a held one never will.

---

### 2026-08-23 — slice 5, edit and vary

Issue [#5](https://github.com/panos-zamos/contact-sheet/issues/5). Every
acceptance criterion that can be met without a key is met. **Gates 2 and 3 are
not closed.** No Black Forest Labs key reached this machine, so no frame was
generated and nothing that needs the vendor was seen. The three request bodies
were read off the wire instead — see *Checked* below.

The composer is back under the selected card, where the delivered design has it,
and the sticky bar of slice 4 is gone.

| File | What changed |
|---|---|
| `src/components/composer.tsx` | The parent, the two sibling actions, and one `send` for all three. The typed prompt is a prop now |
| `src/components/browser.tsx` | The prompt state, the `role="group"` wrapper, the block inside the column list, and the focus and scroll effect |
| `src/components/frame-tile.tsx` | `onSelect` says whether the selection came from a pointer |
| `src/app/globals.css` | `.sel-block` loses `position: sticky`, `.sel-group` is added, and `.col-544 { padding-bottom: 0 }` is removed |

#### The decisions worth reading

1. **The typed prompt moved into the browser.** Under the card, the block sits
   inside the column list and remounts every time the selection moves. State
   held in the composer would therefore clear the field on every click, and
   decision 2 of the issue exists because re-typing is the expensive thing.
   Only the two actions that read the field clear it, so `Vary this` leaves the
   typing alone. `sending` and `failure` stay in the composer, because each
   describes one request and each should go when the selection moves.
2. **One `role="group"`, not two.** The group holds the selected option and the
   block, which is what keeps the form out of the option. The block carried a
   `role="group"` of its own from slice 4 and lost it, because a group inside a
   group inside a listbox owns no option and gives an auditor a shape to argue
   with.
3. **`Start a new frame` sits beside `Vary this`, under Generate.** It reads
   the same field as Generate, so it belongs in the same block. It appears only
   with a selection: on an empty sheet Generate already makes a root.
4. **`Vary this` is not disabled while the selection is `Pending`.** The route
   checks the selection's **parent**, and a frame with a parent can only exist
   if that parent had an image when it was made. So a variation of an
   unfinished frame raises no confusing error, and blocking it would make the
   button flicker between states while the frame runs.

#### What the work found

**A click and a key press are not the same event, and the difference is
`detail`.** Decision 3 sends the focus into the prompt field on a click, and
decision 3 also says pointer only, because slice 9 makes the arrows walk the
column and a focused text field would swallow them. A `div` fires no click for
Enter or space, but assistive technology synthesises one, and that click carries
a click count of 0. The tile reads `event.detail > 0` and reports it, so a
synthesised click selects the frame and leaves the focus where it was. Measured:
after four synthesised clicks the active element was still `BODY`.

**The block wins the scroll, and the top of the tile pays for it.** The card and
the block are brought into view in that order, so the block runs last and wins
where the two disagree. Measured on an 876px viewport: the group is 799px in a
709px scrollport, the block is fully visible and 468px of the 559px card is. That
is placement note 4 of the issue, chosen and not inherited.

#### Checked

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` all pass —
104 cases, unchanged. `/` still prerenders as static.

The behaviour was measured in Chrome against the dev server, on a nine-frame
fixture tree of five generations that was inserted for the read and removed
after it.

1. **The three bodies were read off the wire.** Generate sent
   `{ prompt: typed, parentId: the selection }`. `Start a new frame` sent
   `{ prompt: typed }`. `Vary this` sent
   `{ prompt: the frame's own, parentId: the frame's parent, upsample: true }`
   and **no seed**. The frame under test had an `effective_prompt` that differed
   from its `prompt`, and the body carried the `prompt`.
2. **The typed prompt survives a change of selection.** Text was typed, another
   frame was clicked, and the field still held it. The same click proved the
   composer really does remount: a failure message raised before the click was
   gone after it, which is the `useState` that would have cleared the field.
3. **A click moves the focus into the field.** After a pointer click on a frame
   the active element was `cs-prompt`.
4. **The accessibility invariant holds.** On a page with a selection,
   `[role=option] a, button, input, textarea, [tabindex]` counted **0**. Every
   direct child of a listbox is an `option` or a `group`, every group under a
   listbox holds an option, and no group is inside another group.
5. **Gate 6 is not regressed.** A reload landed on the newest frame, which was
   `Pending`, its clock read `18.1s` seeded from the server, and the clock and
   the composer were both on screen.
6. **`Vary this` on a root makes another root.** With a root selected the body
   was `{ prompt, parentId: null, upsample: false }` and carried no seed, which
   is the shape the route treats as no parent.
7. **A parent message reaches the visitor unchanged.** A 409 carrying the
   route's own sentence was drawn as "That frame has no image to edit." under
   the label "Frame unusable". 404 and 410 take the same path — see the
   `key-outcome` tests, which map all three to the `parent` kind.

#### Not verified, and said plainly

- **Gates 2 and 3 are open.** No edit and no variation reached the vendor. The
  request bodies are right and the route is proven, but nobody has watched a
  child appear in the newer column, and nobody has read two seeds off two
  siblings. Both need a key.
- The slice 4 anomaly is gone: Generate now sends the parent, so it makes a
  child and no longer jumps the browser back to generation 0.

#### Found beside the slice

**The focus is lost after every Generate.** `disabled={sending}` on the field
drops the focus when the request starts, and the composer then remounts under
the new child, so the focus lands on the body. Decision 4 optimises for a
change, then another change on the result — and that flow now costs one click
for each turn. It is older than this slice and outside it. Slice 9 owns the
focus pass.

Wrapping only the selected option in a group makes the option set
heterogeneous. Some assistive technology counts the group and reports
"1 of 4" wrongly. **Slice 9 fixes it** with `aria-posinset` and `aria-setsize`
on every option, which makes the count explicit and takes the guess away.

#### The follow-up, later the same day

The entry above stands as the record of the day. The review that came after it
overturned part of what follows.

**Placement note 2 of the issue was wrong.** The `role="group"` inside the
column `listbox` cures `nested-interactive` and raises a different rule instead,
at **critical** impact. Measured with axe-core 4.13.0 in the running page:

```
div.col-list[role="listbox"][aria-labelledby="cs-col-0"]
  aria-required-children:
  "Element has children which are not allowed: [role=status], input, button"
```

axe does not read the direct children of a listbox only. It flattens through the
group and collects every role-bearing descendant, so the group hid nothing. A
group is a legal child of a listbox. The composer's field, its buttons and its
`role="status"` are not. Lighthouse runs the same audit, and gate 8 is a
Lighthouse accessibility score of 95.

**The column is a plain `list` now.** Every card sits in a `role="listitem"` of
its own, so the list holds no child that is not a listitem. The card is a
`role="button"`, because pressing it moves the browser and that is what a button
does. `aria-current="true"` replaces `aria-selected`, which a button does not
take, and it is absent rather than `false` on a frame that is off the path. Two
open questions close with the change:

1. The `aria-posinset` and `aria-setsize` work that this slice handed to slice 9
   is void. A real list computes the position from the DOM, so the count needs
   no help from the author.
2. `nested-interactive` stays clean. A `listitem` is not a widget role, so the
   composer inside it breaks no rule.

**Enter on a card dropped the focus to the body.** The group wrapper changed the
element type at the selected position, so the selected card unmounted and
remounted on every key press. The card unmounts on the wider move as well,
because each column is keyed by its distance from the selection, and a move up
or down the tree slides the window. The `[selectedId]` effect now puts the focus
back on the card the visitor chose by key, beside the `wantsField` flag that
serves the pointer. The keyboard path still never touches the prompt field,
which is what decision 3 asks and what the arrows of slice 9 need.

**Gates 2 and 3 are met.** Panos ran the interface with his own key on
2026-08-23. Gate 2: the root `n_WhJsl_8d`, "group of people looking at the big
moon", got the child `n_I8bsxrEu`, "with flying aircraft over", at seed
3034057105. Gate 3: one press of `Vary this` made `n_fq_xJV7m`, a second child of
the **same root** with the **same prompt**, at seed 3767674380, 19 seconds later.
Two more frames deepen from the first child. All seven frames are `Stored` and
hold an image. Section 11 still says done means deployed.

#### Checked after the follow-up

| File | What changed |
|---|---|
| `src/components/browser.tsx` | `role="list"`, a `listitem` around every card, and the focus restore for the keyboard path |
| `src/components/frame-tile.tsx` | `role="button"` and `aria-current` in place of `role="option"` and `aria-selected` |
| `src/app/globals.css` | `.item` carries the flex column and `flex: none`. `.sel-group` keeps the bottom padding only |

axe-core 4.13.0 in the running page, against the five-frame tree:
`aria-required-children` is gone. Two violations are left, and both belong to
slice 9 — colour contrast on 12 nodes, and no level-one heading. Every one of
the 12 is the same foreground, `#6b645c`, at 3.3:1 or 3.37:1 against the two
dark grounds, and 4.5:1 is what the rule asks. `[role=button] a, button, input,
textarea, [tabindex]` counts **0**, every child of every column list is a
`listitem`, and no element carries `aria-current="false"`.

**axe does not flatten through a `listitem`, and that is the whole premise of
the change.** The run was repeated with the root selected, which puts the
composer inside a `listitem` inside `div[aria-labelledby="cs-col-0"]` and gives
the same column list two items. `aria-required-children` did not come back.

The `page-has-heading-one` rule carries the axe tags `cat.semantics` and
`best-practice` and no WCAG tag at all, so it is very likely outside the
Lighthouse accessibility category. If that holds, gate 8 reduces to the contrast
work and the keyboard pass. Slice 9 should confirm it with a real Lighthouse
run before it budgets for a heading.

The drawn size of all five cards is unchanged: 68, 136, 136, 272 and 544 px.
That is what `flex: none` on the wrapper buys — the wrapper is the flex child of
the column now, and a shrinking wrapper would squash the tile inside it.

The focus was measured with a real key press. Enter on the card of frame 002
left the old card element disconnected and the focus on the new one, not on the
body. Enter on the frame that is already selected leaves the focus where it is.
A real pointer click still sends the focus to the prompt field. Space takes the
same path and was measured with a dispatched key event, because the browser
tool would not deliver a real space to the tab.

**The focus after a Generate is still lost**, and it is still slice 9. That
half is older than slice 5 — `disabled={sending}` on the prompt field drops the
focus while the request runs, and the composer then remounts under the new
child.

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
4. **A rollback tag is not sticky.** After `IMAGE_TAG=v2 ./scripts/deploy.sh`
   the droplet runs v2, but its `.env` still pins `latest` and nothing moves
   that tag. A later bare `docker compose up -d` on the droplet returns the site
   to the stale image and says nothing. Same class as the defect below it, which
   is fixed: it succeeds while doing the wrong thing. **Needs a decision** —
   accept that a rollback is a second deploy from the laptop, or tag `latest`
   remotely.
5. **`docker image prune -f` in `scripts/deploy.sh` is host-wide.** A per-app
   deploy script prunes every dangling image on a droplet it shares with
   a-apps. Harmless today, because nothing is built there.
6. **The Dockerfile toolchain layer is dead and its comment is false.** npm 11
   blocks install scripts, so `node-gyp` never runs and `better-sqlite3` loads
   its own prebuilt binary. If a future pairing ships no matching prebuild, the
   build passes clean and the container fails its health check.
   [#14](https://github.com/panos-zamos/contact-sheet/issues/14).

The two deploy-script defects that were here are **fixed on 2026-08-23** in
`30a07aa` and `dafcb3e`, and recorded on
[#11](https://github.com/panos-zamos/contact-sheet/issues/11). The `IMAGE_TAG`
fault was worse than it was written: the registry arm carried it on its `pull`
as well, where a bare `docker compose pull` resolves to `contact-sheet:latest`
on Docker Hub and a public image of that name pulls with no error.

The third defect, the give-up clock in `src/lib/poller.ts`, is fixed — see the
log entry below.

### The rest

1. **No section 11 gate depends on any slice.** All nine are met on the deployed
   site, and the ten slices are done or cut. What is left is the issue tracker,
   which grew by 13 items in the last half hour of the weekend. Four of those
   are closed on 2026-08-24 — see the log entry at the top.
2. **The light theme is unbuilt.** The values are held in `globals.css` and
   nothing shows them. Turning it on needs a control and one checked screen.
   [#26](https://github.com/panos-zamos/contact-sheet/issues/26).
3. **The details drawer is unbuilt.** The seed, the cost, the model and the
   download button are stored and not drawn. No slice owned it.
   [#12](https://github.com/panos-zamos/contact-sheet/issues/12).
