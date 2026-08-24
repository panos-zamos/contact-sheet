# Contact Sheet

**A workspace for image generation where no version is ever lost.**

Image tools treat generation as a chat. You type a prompt, you get an image, you
ask for a change, and the previous image scrolls away. Three edits later you know
the second attempt was better than the fifth, and you cannot get back to it. You
retype the prompt from memory and the seed is gone.

Editing an image is a search. A search needs branches, and branches need to stay
visible. Contact Sheet keeps every attempt on the sheet — every prompt, every
edit and every refusal. The name is the method. A contact sheet is the
photographer's print of every frame on the roll, laid out together. The choice of
which frame to enlarge is made by looking at all of them at once.

**Live: <https://sheet.holisticagency.com>**

You need no key and no account to look. A visitor who brings no key lands in
**demo mode**, on a prepared tree of seven real generations. They can move
through it, select any frame and read the words that made it. Every control that
would spend money is switched off and says why. Your own Black Forest Labs key
buys your own sheet, and the server holds that key in memory only.

![Contact Sheet in demo mode: five columns of frames, with the selected frame
drawn wide and the prompt field under it](docs/screenshot.jpg)

*Demo mode. Five columns, one generation in each. The selected frame is the wide
one, and the field under it acts on that frame and no other.*

## The loop

1. Type a prompt. A frame appears on the sheet and starts filling.
2. Select any frame. Describe a change. A **child** frame appears.
3. Select the same frame again. Describe a different change. A **sibling**
   appears beside the first.
4. Both remain. Neither replaces the other.

The tree is the product. Everything else serves it.

## Try it in this order

Open <https://sheet.holisticagency.com> with no key. The whole of steps 1 to 4
below costs nothing and needs nothing.

1. **Move through the demo tree.** Click frame 001, then 003, then the frames to
   the right of it. The columns slide, and the selected frame is always the wide
   one in the middle.
2. **Read the words under a frame.** Each frame carries the prompt that made it.
   Frames 004 and 005 are two answers to the same parent — the same words at two
   seeds — and both are still on the sheet. That is the whole argument in one
   pair of pictures.
3. **Drive it from the keyboard.** Tab into the sheet, then use the four arrow
   keys. Left and right move between generations, up and down move between
   siblings. Space opens the prompt field and Escape comes back.
4. **Press a control that costs money.** Generate, `Start a new frame` and
   `Vary this` are all switched off in demo mode, and each one says why.
5. **Paste your own key**, if you have one, and the demo tree gives way to an
   empty sheet of your own. The words you had typed come with you.

Then read [`mvp.md`](mvp.md) for the argument, and
[`.agents/trace/trace-1.jsonl`](.agents/trace/trace-1.jsonl) for why each commit
is what it is.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 166 cases
npm run lint
npx tsc --noEmit
npm run build
```

Node 24. No environment variable is needed to start, and the app makes its own
SQLite file on first use. `DATA_DIR` moves the database and the image directory,
and it defaults to `./data`. The visitor brings the vendor key through the
interface, so the server never holds a key of its own.

Deployment builds here and ships the image over SSH:

```bash
./scripts/deploy.sh                 # build, ship, restart, wait for the health check
./scripts/deploy.sh --no-build      # ship the image already built here
```

## How it is built

Next.js 16, React 19, TypeScript, Tailwind 4 and `better-sqlite3`. One SQLite
file, one image directory, one Docker container behind Caddy on a small droplet.
No component library.

Four decisions carry the shape of the code, and each one answers a constraint
rather than a preference.

1. **The app owns the image bytes.** A finished result is a signed vendor URL
   that expires after ten minutes and carries no CORS header. A tree of images
   whose sources expire in ten minutes is a wall of broken images at minute
   eleven. The moment a task is ready, the server fetches the bytes, stores them
   and hands the browser an identifier for its own route. This is also why the
   app does not run on a serverless host — it needs a filesystem that survives
   the request.
2. **The key lives in memory only.** It is held in a process map keyed by
   session, sent to the vendor, and never written to the database, to disk or to
   a log. A container restart drops it and the visitor enters it again. Nothing
   is lost except the wait, and a key on disk is a key in a backup.
3. **Prompt upsampling is off.** The vendor rewrites a prompt by default, and the
   rewrite is what runs. A tool whose premise is a recoverable history cannot run
   a prompt it is unable to show you. It also breaks **Vary this**. With the
   rewrite on, two runs of the same prompt at a new seed are two different
   prompts, and the seed controls nothing.
4. **The browser is a column browser, not a drawn tree.** Five columns, one
   generation in each. The widths fall away from the selection, which is drawn at
   544 px and is the largest thing on the screen. The browser never draws the
   whole tree at full size. It holds one path through it, at a size a person can
   read. Panos drew this direction himself, after he rejected three that were
   proposed to him. [`design/handoff.md`](design/handoff.md) records the rule.

The work belongs to the server. One worker owns each unfinished frame, submits
it, polls it and backs off, and the browser holds a stream and never talks to the
vendor. That keeps the key server-side and survives a page reload.

| Document | Read it for |
|---|---|
| [`mvp.md`](mvp.md) | The product brief, the measured vendor facts, and the acceptance gate |
| [`docs/README.md`](docs/README.md) | The component inventory — every part, its file, and whether it exists |
| [`docs/architecture.md`](docs/architecture.md) | The parts of the system and why the shape is what it is |
| [`docs/data-model.md`](docs/data-model.md) | The schema, the frame state machine and the tree |
| [`docs/flows.md`](docs/flows.md) | A sequence diagram for every path a request can take |
| [`docs/deployment.md`](docs/deployment.md) | How the image is built, shipped and started |
| [`docs/frontend-primer.md`](docs/frontend-primer.md) | React, Next.js and the browser, explained from a PHP background |
| [`docs/progress.md`](docs/progress.md) | The running record of what was built and what the work found |
| [`docs/status-report.md`](docs/status-report.md) | Two dated snapshots, Saturday and Sunday. Kept as history and never rewritten |
| `.agents/trace/trace-1.jsonl` | Why each commit is what it is |

## The nine gates

`mvp.md` section 11 says v1 is finished only when it is deployed, and it lists
nine tests. All nine are met. The measurements are in
[`docs/README.md`](docs/README.md).

| # | Gate | State |
|---|---|---|
| 1 | A visitor with a key generates an image | Met on the deployed site |
| 2 | That visitor edits it and gets a child | Met on the deployed site |
| 3 | A second edit makes a sibling, and both survive | Met on the deployed site |
| 4 | Every image still loads thirty minutes later | Met. An image made at 10:25 UTC served in full at 14:23 UTC, against a vendor URL that dies in ten minutes |
| 5 | A moderated prompt gives a neutral card, not an error | Met on the deployed site, against a real refusal. `Content Moderated` is proved against a fixture only — see below |
| 6 | A page reload restores the tree, generating frames included | Met on the deployed site |
| 7 | Demo mode works with no key | Met on the deployed site |
| 8 | Lighthouse accessibility 95, and full keyboard operation | Met on the deployed site. Lighthouse scores **100** there, axe-core reports zero violations, and the owner drove the sheet with the four arrows, Tab, Space and Escape |
| 9 | Live at an HTTPS URL, named in the README | Met |

The page carries its own build identity in the top corner and in a `build` meta
tag. A reader can therefore tell which commit answers at that URL.

## How it was built

Panos asked for this section by name: how long it took, how many turns, how many
tokens, how many agents and how many changes. The interesting thing here is not
that an application got built. It is that the record was kept while it happened
rather than reconstructed afterwards.

**Every figure below is measured at commit `4f12761`, the last commit of the
build.** Later commits, this file included, move some of them.

| | |
|---|---|
| Elapsed | 2 days, 5 hours, 47 minutes — first commit Friday 16:08, last Sunday 21:55 |
| Commits | **58** — 7 on the Friday, 15 on the Saturday, 36 on the Sunday |
| Changes | 27,445 lines added and 1,351 removed |
| Code | **6,348** lines under `src/` and `tests/` |
| Documents | **3,898** lines across `docs/*.md` and `mvp.md` |
| Tests | **166**, up from 39 at the end of the Saturday |
| Typed instructions | **45** from Panos — 2 on the Friday, 25 on the Saturday, 18 on the Sunday. The median one is 148 characters long |
| Agents | **12** — the directing session and eleven subagents, each named for the piece it built |
| Trace | **274** records — 84 decisions, 75 discoveries, 48 actions, 34 evaluations, 32 prompts and one start |
| Issues | **28**, of which 13 were opened inside 24 minutes on the last evening |
| Tokens | **649.7 million** in total |

The token figure needs a breakdown, because one number inside it does all the
work.

| | |
|---|---|
| Cache reads | 627.6 M |
| Cache writes | 18.5 M |
| Output | 3.55 M |
| Fresh input | 9,248 |

A cache read is the same conversation read again on the next turn. So 627.6
million measures how often the agents re-read their own context. It does not
measure how much text exists. The number that maps to written work is the output.
Those 3.55 million tokens produced 6,348 lines of code, 3,898 lines of documents
and 274 trace records.

Two shapes stand out. The Sunday carried 36 of the 58 commits on 18 typed
instructions. That is the day the work moved to subagents — one issue each, one
at a time. And the 45 instructions come to 9,569 characters, which is less text
than this README.

The counts of turns and tokens come from the Claude Code transcripts kept for
this project directory. Some early design work ran in a separate directory and in
a design canvas, so 45 is a floor and not a ceiling.

### The trace

`.agents/trace/trace-1.jsonl` is append-only JSONL, written as the work happened.
Every decision record carries the alternatives that were rejected and the reason
each one lost — 273 rejected alternatives across 84 decisions. That is the part
no diff can show. A diff proves what was built. It says nothing about what was
considered and refused.

Three of them are worth telling in full.

### A decision defended in writing, overturned by ten minutes of use

Slice 5 lifted the typed prompt out of the composer and into the browser. The
composer remounts every time the selection moves, so a string held inside it was
cleared on every click. The trace records the alternative that lost:

> Hold the prompt per node, one string for each frame: rejected, it is more state
> than the visitor asked for, and a prompt typed for one frame is normally the
> prompt they want for the next.

That is a reasonable argument. It is also wrong. Panos opened the deployed site
and typed into the field under one frame. He then moved to another frame and
found his own words waiting there, ready to go to the wrong parent. That is
[#16](https://github.com/panos-zamos/contact-sheet/issues/16). The fix is the
rejected alternative, built as it was written down — a map from frame to draft,
in `src/lib/drafts.ts`, with 19 cases over it.

The reasoning survived long enough to be checked. Ten minutes of real use beat
it.

### An accessibility fix that caused a worse accessibility failure

The drawn design puts the prompt field inside the selected card. Slice 4 moved it
out, for a real reason. Each column was a `listbox` and each card an `option`. A
form inside an `option` is an axe `nested-interactive` failure, and a screen
reader in browse mode cannot reach it.

A throwaway prototype on `proto/composer-placement` then showed why moving it out
was worse. Scrolling the column left the pinned field sitting under a *different*
frame while it still acted on the selection. The position was not merely silent.
It was lying. The field went back under the card, wrapped in a `role="group"`,
which is a legal child of a listbox.

Then axe was run rather than reasoned about. The group raised
**`aria-required-children` at critical impact**. Axe reads through the group and
reports the exact contents: "Element has children which are not allowed:
[role=status], input, button". The fix that cleared one rule had broken a heavier
one.

The answer was to stop claiming to be a listbox. The column became a
`role="list"`, every card got a `listitem` wrapper, and the card became a
`role="button"` with
`aria-current`. A list has no required-children rule that reaches through a
listitem. A listitem is also not a widget role, so the field inside it keeps
`nested-interactive` clean. The page now reports zero axe violations and scores
100 on Lighthouse.

### The gate that needed the vendor to refuse something

Gate 5 asks that a moderated prompt draws a neutral card and not an error. No
fixture can close it, because the event it tests is the vendor saying no.

On the first day a moderation probe was written and then deleted. The trace gives
the reason: it sent a deliberately abusive prompt to the vendor, against a real
key, for information the specification already held. So the interface was built
against fixture rows, and the gate stayed open with a note saying exactly which
half was missing.

It was closed on the last evening with a different probe. That probe looked for a
prompt the model already holds, rather than one written to provoke it. Eight
attempts, and four were refused. The findings changed the interface:

- **A refused request costs nothing.** The credit balance did not move across
  four refusals — 1888.5 before and 1888.5 after. A card that implied a charge
  for a refused frame would have been wrong.
- **The filter is a pre-check.** Every refusal arrived as `Request Moderated`,
  before any image existed. `Content Moderated` could not be reproduced at all,
  so that card stays proved against a fixture row. The README says so rather than
  rounding the gate up.
- **The first guess was wrong.** Naming a real public figure does not trip the
  filter. That prompt came back ready.

### Four more, one line each

- **A deploy script that reported success while starting the wrong image.**
  `IMAGE_TAG` was honoured on the local build and never forwarded to the droplet.
  A tagged deploy therefore shipped one image, started another, and printed
  "Live". Proved with a `PATH` stub of `ssh`, `scp` and `docker`, so no droplet
  was touched.
- **A focus ring that had been half drawn for a day.** `overflow-y: auto` forces
  `overflow-x` to hidden, so the ring painted outside the scrollport on both
  sides. A magenta probe ring made it visible in one run.
- **Two agents working in parallel collided.** One edited a file the other had
  open. The development server refreshed the page in the middle of a measured
  walk, and the walk had to run again. It is in the trace, because an interrupted
  walk is not the same evidence as a clean one.
- **The cut was made early and by name.** Panos wrote "cut #7, do demo mode
  instead" at 18:00 on the Sunday, four hours before the end. The minimap closed
  no gate. Demo mode closed one, and it is what a reviewer with no key actually
  sees.

## What is not built, and why

The reference-image slot of the brief was cut on the first day, as the least
visible feature per hour spent. It is named in `mvp.md` and it is not hidden as
a gap for the reader to find.

The minimap was cut on the last day, as above, and it is built now. Panos used
the deployed site on 2026-08-24 and found the hole the cut left: `last made`
takes a visitor to the last row in creation order, which is a root after
`Start a new frame`, and nothing reached the far right of a sheet. The map
answers both needs at once, because a dot a visitor can see is a dot they can
press. [#7](https://github.com/panos-zamos/contact-sheet/issues/7).

Beyond that, **13 of the 28 issues were opened between 21:21 and 21:45 on the
Sunday evening**. Panos used the deployed site and wrote down what he wanted, and
the list became issues minutes later. That is not an apology. It is the finding.
Twenty-four minutes with a working product named more specific work than two days
of planning did, and every item came from a real use of the tool.

The larger open items:

- [#12](https://github.com/panos-zamos/contact-sheet/issues/12) — the details
  drawer. The seed, the cost, the model and the download button are stored and
  not yet drawn. No slice owned it.
- [#18](https://github.com/panos-zamos/contact-sheet/issues/18) — a public link
  for one image, so a sheet can be shared.
- [#22](https://github.com/panos-zamos/contact-sheet/issues/22) — server-side
  analytics, and the consent question under it. The event names are chosen and
  nothing sends them. `mvp.md` section 12 calls the no-banner argument a design
  intent and not a legal conclusion.

Known defects are listed in [`docs/progress.md`](docs/progress.md), including two
that are logged on purpose and not fixed. One of them can bill a generation twice
if the network fails at an exact moment. It needs an idempotency design the
vendor may not support, so writing it down was the honest move.

The full list is on the
[issue tracker](https://github.com/panos-zamos/contact-sheet/issues).
