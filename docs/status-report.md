# Status report — Saturday 2026-08-22, 16:30 CEST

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
