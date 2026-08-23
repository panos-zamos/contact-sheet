# Status report

Two dated snapshots, newest first. Neither is rewritten after the fact — the
Saturday one is the record of what was known on Saturday, and it is left as it
stands.

- [Sunday 2026-08-23, 14:30 CEST](#sunday-2026-08-23-1430-cest) — the interface
- [Saturday 2026-08-22, 16:30 CEST](#saturday-2026-08-22-1630-cest) — the machine

**Both snapshots are history and neither is current.** Read them for what was
known at the time, not for the state of the project. The current state is the
root [`../README.md`](../README.md). The running record of the work is
[progress.md](progress.md), and the inventory of what exists is
[README.md](README.md). Neither is repeated here.

---

# Sunday 2026-08-23, 14:30 CEST

**One line: the interface exists and none of it is deployed.** Four of the ten
slices are built, tested and committed. The URL in the README still serves the
`create-next-app` scaffold.

---

## 1. The thing to read first

`mvp.md` section 11 opens with four words that change how this table must be
read: **"Done means deployed."** It then says, in its own italics, *not when it
runs locally*.

The last deploy ran on **Saturday afternoon**. Every slice built today lives on
one laptop. So `https://sheet.holisticagency.com` answers 200, serves a valid
certificate, and draws a page titled **"Create Next App"** — not the shell, not
the key panel, not the column browser.

That is not a defect. It is a deploy that has not been run. But it means every
gate below that says *met* is met **on this machine**, and section 11 does not
accept that. The deploy was scheduled for slice 9, which is where the Lighthouse
gate needs it. **It has been moved to its own step, [#11](https://github.com/panos-zamos/contact-sheet/issues/11), between slices 6 and 7** —
so five gates become true on the deployed site as soon as they exist, rather
than waiting behind the second-to-last slice in the queue. Slice 9 still runs
a second deploy of its own work, because gate 8 is measured on the live site.

---

## 2. The section 11 gate

Nine gates. **Two are met on the deployed site. Three more are met locally and
wait only on a deploy.**

| # | Gate | State |
|---|---|---|
| 1 | A visitor with a key generates an image | **Met locally.** Slice 3. Two real frames seen on screen. Not deployed |
| 2 | An edit makes a child | Not started. Slice 5 |
| 3 | A second edit makes a sibling, both survive | Not started. Slice 5 |
| 4 | Every image still loads thirty minutes later | **Met.** Proved Saturday at 3 h 58 min |
| 5 | A moderated prompt gives a neutral card | Not started. Slice 6 |
| 6 | A reload restores the tree, generating nodes included | **Met locally.** Slice 4. Read off the screen at `1:39` and `4:29`. Not deployed |
| 7 | Demo mode with no key | Not started. Slice 8 |
| 8 | Lighthouse accessibility 95, full keyboard | Not started. Slice 9 |
| 9 | Live at an HTTPS URL, named in the README | **Met**, but the live page is the scaffold. See section 1 |

Saturday counted three met. Today counts two firmly met and two more standing
behind a deploy. **Gate 9 has quietly weakened**: it was true on Saturday in
both letter and spirit, and today the letter holds while the spirit does not.

---

## 3. What was built today

Four slices, eleven commits, no branch. Tests went **39 → 104**.

| # | Slice | Closes | Verified |
|---|---|---|---|
| 1 | The shell and the palette | — | Built by hand, committed this morning |
| 2 | Key entry and the credit balance | — | Three paths driven in Chrome against a production build |
| 3 | One frame, end to end | Gate 1 | Two real generations, seen on screen |
| 4 | The column browser | Gate 6 | Column geometry measured in Chrome, not inferred |

Each slice was built by its own subagent, verified here against lint, types,
tests, a production build and a code review, then committed and closed. Every
agent wrote its own reasoning into `.agents/trace/trace-1.jsonl`, which now
carries 148 steps.

---

## 4. What the work found

Nineteen defects surfaced across four code reviews. **Eleven are fixed. Five are
open by decision. Three were about the deploy script and are recorded on the
issue that will deploy.** The ones worth a reviewer's attention:

1. **The vendor never answers 401.** `GET /v1/credits` returns **403** for a key
   it does not know and **422** for one it cannot parse. The route tested for
   401 alone, so *every rejected key* reached the visitor as "Could not reach
   Black Forest Labs." The issue's own premise was wrong about the vendor, and
   only a live call found it.
2. **The give-up clock destroyed the frame it protects.** A restart drops every
   key from memory, the frame waits, and after ten minutes the worker called it
   `Error` — which is terminal, so entering the key could never revive it. The
   comment beside the code said nothing is lost except the wait.
3. **Fixing that leaked a timer per frame, for ever.** The fix pushed the clock
   forward on every keyless tick, so it could never fire at all. A worker that
   nothing watches is now reaped rather than failed.
4. **A message promised that nothing was spent.** The route inserts the frame
   and starts the worker *before* it answers, so a lost response leaves a frame
   that is running and will be billed.
5. **The elapsed clock drew `60.0s`** — a reading the format has no meaning for.
   Rounding happened after the branch, not before it.

Items 2 and 3 are the same code, fixed twice, in opposite directions. That is
worth saying plainly rather than presenting as one clean fix.

---

## 5. Open by decision, not by oversight

| | What | Why it is open |
|---|---|---|
| 1 | **The poller can bill a generation twice.** A network failure after the vendor accepts a task makes the next tick resend the identical body | Needs an idempotency design, and the vendor may not support one. Needs a network failure at an exact moment |
| 2 | **One stream per frame meets the six-connection cap on HTTP/1.1** | Production runs behind Caddy over HTTP/2 and never meets it. A dev-loop annoyance |
| 3 | **The concurrency ceiling is global but documented as per-key** | One visitor can throttle another. Low impact at this scale |
| 4 | **`IMAGE_TAG` is not forwarded to the droplet** | A tagged deploy starts a stale image and reports success. On issue #11 |
| 5 | **`deploy.sh --via` with no value exits silently** | Cosmetic. On issue #11 |

---

## 6. What is left

Six slices and one deploy. Five of the nine gates depend on the slices, and the deploy is what makes five gates true where section 11 asks for them.

| # | Slice | Closes | Weight |
|---|---|---|---|
| 5 | Edit and vary | Gates 2, 3 | The two gates that make it a tree rather than a list |
| 6 | The held states | Gate 5 | Small. Four cards and their actions |
| — | **Deploy the interface** ([#11](https://github.com/panos-zamos/contact-sheet/issues/11)) | 1, 2, 3, 5, 6, 9 **on the deployed site** | Moved out of slice 9 on Sunday. It builds nothing. It makes five gates true where section 11 asks for them |
| 7 | The whole-tree minimap | — | **The designated cut.** Closes no gate |
| 8 | Demo mode | Gate 7 | Needs a serving path that works with no session cookie |
| 9 | Keyboard and accessibility | Gate 8 | **Do not cut.** A stated gate, and the deploy lives here |
| 10 | The README and the write-up | — | The first thing a reviewer reads |

### If time runs short

Cut **slice 7** first — it closes no gate and its own issue says so. Then reduce
slice 8 rather than dropping it, because gate 7 is a gate and demo mode is how
most visitors will ever see the product.

**Do not cut slice 9.** The deploy no longer rides on it, so the risk that
sank with it is gone — but gate 8 is a stated gate and a reviewer at an image
company will look at it.

### Nice to have

**Space and Escape, between the browser and the composer.** Space on a frame
moves the focus to the prompt field. Escape returns the focus to the same frame
and keeps what was typed. It closes no gate, because Tab already reaches the
composer from the selected column — the two keys make the move shorter, not
possible. It is about ten lines, and the `selectedCard` ref that slice 4 already
holds is the whole return path. Asked for on Sunday 2026-08-23 and recorded on
issue [#9](https://github.com/panos-zamos/contact-sheet/issues/9).

---

## 7. Money

| | |
|---|---|
| Credits at the start of the weekend | 1,959 |
| Spent by Saturday 16:30 | 10.5 credits |
| Spent today | 12 credits — four real generations across slices 3 and 4 |
| **Spent in total** | **22.5 credits, about $0.23** |
| Infrastructure added | **None** |

The figure for today is derived from the slice records, not read back from the
vendor.

---

## 8. Three things that still need you

These were raised on Saturday and no action against them is recorded. They are
repeated because none of them expires.

| | What | Why it matters |
|---|---|---|
| 1 | **Rotate the DigitalOcean token.** A full `dop_v1_` personal access token was printed into a session transcript | It reaches the whole account: droplets, DNS, registry, billing |
| 2 | **The Caddy site block exists on the droplet only.** The a-apps repository does not know it must be there | The next a-apps deploy that copies its Caddyfile takes this site off the internet, and the cause will look unrelated. Edit that file **in place** — a `mv` or an `scp` over it leaves Caddy serving the old inode, silently |
| 3 | **Two gigabytes of swap.** The droplet has none | Nothing is wrong today. The cheapest insurance available against a spike |

---
---

# Saturday 2026-08-22, 16:30 CEST

> Left exactly as written on Saturday afternoon. Where it disagrees with the
> Sunday snapshot above, the Sunday one is current.

Read this for where the weekend stands and what happens next. The inventory of
what exists lives in [README.md](README.md) and is not repeated here.

**One line: the machine is finished and the product is not.** Every server path
works on the deployed site. There is still no interface, but the two design
choices that blocked it are now made.

---

## 1. Where the deadline stands

The budget was one weekend, Friday evening to Sunday. About **30 hours remain**.

| Spent | On |
|---|---|
| Friday evening | Specification, verified API facts, six design artboards |
| Saturday morning | The server: database, worker, routes, 39 tests, CI, five documents |
| Saturday afternoon | Deploy: image, droplet, TLS, and the faults that came with them |

What remains is one thing — the interface — and it is the half that has not
started. That is the risk to state plainly. It is not a schedule risk from bad
estimates; it is that the remaining work is a single block that cannot be cut
into pieces and partly delivered.

---

## 2. The section 11 gate

Specification section 11 says v1 is done when nine things are true. Three are.

| # | Gate | State |
|---|---|---|
| 1 | A visitor with a key generates an image | Server proven live. **No interface** |
| 2 | An edit makes a child | Server proven live. **No interface** |
| 3 | A second edit makes a sibling, both survive | Server proven live. **No interface** |
| 4 | Every image still loads thirty minutes later | **Met** |
| 5 | A moderated prompt gives a neutral card | Server separates the two states. **No card** |
| 6 | A reload restores the tree, generating nodes included | Routes support it. **No interface** |
| 7 | Demo mode with no key | Not started |
| 8 | Lighthouse accessibility 95, full keyboard | Not started |
| 9 | Live at an HTTPS URL, named in the README | **Met** |

Gate 4 is the one most likely to be skipped, and it is now closed with a wide
margin. An image generated on the live site at 10:25 UTC served in full — all
450,071 bytes — at 14:23 UTC, **3 hours 58 minutes later**. The Black Forest
Labs delivery URL it came from expired after ten minutes. That is section 4.2
working: the bytes are ours, on our disk, behind our own route.

Six gates are blocked on the interface. Five of those six need no new server
work at all.

---

## 3. The two blocking choices are made

Both were settled on Saturday evening. One answer covers both, because the
chosen design draws the tree and the frame in the same control.

**Miller columns.** Panos rejected all three drawn directions — Darkroom,
Archive and Instrument — and redesigned the interface in a separate Claude
Design project. Each generation of the tree is one column. The column widths
fall away from the selected frame, so the selection is the largest thing on the
screen at 544 px and its ancestors shrink to tabs. There is no separate stage
and no global prompt bar. The composer sits under the selection, and a minimap
of the whole tree sits in the last column.

This also answers the tree shape. The recommended indented outline is dropped.
The column browser never draws the whole tree at full size, so the problem that
the outline solved does not arise.

[`design/handoff.md`](../design/handoff.md) holds the column rule, the request
for the HTML pass, and the notes the build needs. The artboards live in the
Claude Design project, not in `design/`, which is now Friday's canvas and is
stale.

**What blocks the interface now is the interface.** Nothing on this page waits
for a decision from Panos any more.

---

## 4. What the deploy cost, and what it found

The deploy is done and repeatable: `./scripts/deploy.sh` builds here, ships the
image and the compose file over SSH, restarts, and waits for the health check.
Nothing is built on the droplet, which cannot hold `next build` in 957 MB with
no swap.

Three faults surfaced that reading could not have found:

1. **The first deploy took the other two sites down for about ninety seconds.**
   Docker Compose names a project after its directory. Both stacks live in a
   directory called `deploy`, so `--remove-orphans` deleted the a-apps
   containers as strangers. Fixed twice over: the project is named in the
   compose file, and the flag is gone.
2. **The registry cannot take a third image.** It is on the Starter tier — one
   repository — and a-apps already holds two. The image now travels over SSH.
3. **The subdomain was resolving to nothing.** An empty DigitalOcean zone for
   `sheet.holisticagency.com` was shadowing the record added in the parent zone.

All three are recorded in [deployment.md](deployment.md), with the reasoning in
`.agents/trace/trace-1.jsonl`.

---

## 5. Three things that need you

| | What | Why it matters |
|---|---|---|
| 1 | **Rotate the DigitalOcean token.** `REGISTRY_USER` in `/opt/a-apps/deploy/.env` is a full `dop_v1_` personal access token, and it was printed into a session transcript while the deploy was being set up | It reaches the whole account: droplets, DNS, registry, billing |
| 2 | **The Caddy site block exists on the droplet only.** The a-apps repository does not know it must be there, and that repository's copy of the Caddyfile is already six files behind | The next a-apps deploy that copies its Caddyfile over takes this site off the internet, and the cause will look unrelated |
| 3 | **Two gigabytes of swap.** The droplet has none and 431 MB free with four containers up | Nothing is wrong today. It is the cheapest insurance available against a spike |

Item 2 is a five-minute change I can make once you say the a-apps repository is
mine to touch.

---

## 6. Next steps, in order

The order matters: each step makes the next one demonstrable, and every step
after step 2 closes at least one gate.

1. ~~Choose the direction and the tree shape.~~ **Done.** Miller columns. See
   section 3 and [`design/handoff.md`](../design/handoff.md).
2. **The shell.** Replace the `create-next-app` scaffold: layout, the palette
   defined once for light and dark, the page title. The token block is drawn
   already — copy it from the `:root` rule in `miller-columns.html` into the
   `@theme` block in `globals.css`. Nothing visible works yet, but nothing below
   it can be judged until this is right.
3. **Key entry and the credit balance.** The smallest complete loop. It proves
   the browser can talk to the server, and it is the first thing a visitor sees.
   No artboard draws it. Design it while building it.
4. **The column browser** — the one control that replaces the sheet, the stage
   and the bar. Build it against the live API rather than against fixtures.
   Three parts, in this order:
   - Port `miller-tree.js` to TypeScript. It holds the parent map, the
     generation numbers, the five-column window, the subtree packing and the
     minimap projection. Do not write this again.
   - Render the five columns. The width rule is
     `max(68, 544 / 2 ^ distance)`, and the drawn markup is in
     `miller-columns.html`.
   - Wire `useElapsed` into the pending tiles. It is written and tested and
     used nowhere.

   → closes gates 1, 2, 3 and 6.
5. **The moderation card.** The server already keeps the two moderation states
   apart. → closes gate 5.
6. **Demo mode.** A prepared tree that needs no key. → closes gate 7.
7. **The keyboard and accessibility pass**, then Lighthouse. → closes gate 8.
8. **The README and a short write-up** of what the reviewer should look at.

Steps 2 to 4 are the weight. Steps 5 to 7 are small on their own but they are
three of the nine gates, so they are not optional decoration.

### If time runs short

Cut in this order, and say so in the README rather than leaving a gap:
demo mode (7) first, then the crossfade, then the polish pass on the stage.
Do not cut the accessibility pass — it is a stated gate and a reviewer at an
image company will look at it.

### Nice to have, if Sunday leaves room

**A reference image upload in the composer.** The chosen design drew the slot,
and the design handoff drops it again, because no server route accepts an
upload. It needs a route that takes the bytes, a call to `storeImage`, and a
change to the worker that sends the image to the model. It closes no gate.
[`design/handoff.md`](../design/handoff.md) section 5 holds the detail.

---

## 7. Money

| | |
|---|---|
| Credits at the start of the weekend | 1,959 |
| Credits now | 1,948.5 |
| Spent | 10.5 credits, about **$0.11** |
| Cost per generation | 3 credits |
| Cost per edit | 4.5 credits — 3 for the megapixel out, 1.5 for the one in |
| Infrastructure added | **None.** The droplet, the domain and the certificate were already there |

Shipping over SSH instead of upgrading the registry avoids $5 a month.
