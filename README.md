# Contact Sheet

**A workspace for image generation where no version is ever lost.**

Image tools treat generation as a chat. The previous image scrolls away, and
three edits later you know the second attempt beat the fifth and cannot get back
to it. Editing an image is a search, and a search needs branches that stay
visible. Contact Sheet keeps every attempt on the sheet — every prompt, every
edit and every refusal. The name is the method: a contact sheet is the
photographer's print of every frame on the roll, laid out together.

**Live: <https://sheet.holisticagency.com>**

You need no key and no account to look. A visitor who brings none lands in
**demo mode**, on a prepared tree of seven real generations, where every control
that costs money is switched off and says why. Your own Black Forest Labs
key buys your own sheet, held in memory only.

![Contact Sheet in demo mode: five columns of frames, with the selected frame
drawn wide and the prompt field under it](docs/screenshot.jpg)

*The field under the selected frame acts on that frame and no other.*

## The loop

1. Type a prompt. A frame appears on the sheet and starts filling.
2. Select any frame. Describe a change. A **child** frame appears.
3. Select the same frame again. Describe a different change. A **sibling**
   appears beside the first.
4. Both remain. Neither replaces the other.

The tree is the product. Everything else serves it.

## Try it in this order

Steps 1 to 4 cost nothing.

1. **Move through the demo tree.** Click frame 001, then 003, then the frames to
   its right. The columns slide, and the selection is always the wide one.
2. **Read the words under a frame.** Frames 004 and 005 are two answers to the
   same parent, the same words at two seeds, and both are still there. That is
   the whole argument in one pair of pictures.
3. **Drive it from the keyboard.** Tab in, then use the four arrow keys. Left and
   right move between generations, up and down between siblings. Space opens the
   prompt field, Escape comes back.
4. **Press a control that costs money.** Each one is switched off and says why.
5. **Paste your own key**, and the demo tree gives way to a sheet of your own,
   with the words you had typed.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test
npm run lint
npx tsc --noEmit
npm run build
```

Node 24. No environment variable is needed to start, and the app makes its own
SQLite file on first use. `DATA_DIR` moves the database and the image directory,
and defaults to `./data`. `./scripts/deploy.sh` builds here and ships the image
over SSH — see [`docs/deployment.md`](docs/deployment.md).

## How it is built

Next.js 16, React 19, TypeScript, Tailwind 4 and `better-sqlite3`. One SQLite
file, one image directory, one Docker container behind Caddy. No component
library.

Four decisions carry the shape of the code, and each answers a constraint rather
than a preference.

1. **The app owns the image bytes.** A finished result is a signed vendor URL
   that expires after ten minutes and carries no CORS header. A tree of images
   whose sources die that fast is a wall of broken images at minute eleven. The
   moment a task is ready, the server fetches the bytes, stores them
   and hands the browser an identifier for its own route. It also rules out a
   serverless host.
2. **The key lives in memory only.** It is held in a process map keyed by
   session, never in the database, on disk or in a log. A restart drops it and
   the visitor enters it again. Nothing is lost except the wait, and a key on
   disk is a key in a backup.
3. **Prompt upsampling is off.** The vendor rewrites a prompt by default, and the
   rewrite is what runs. A tool whose premise is a recoverable history cannot run
   a prompt it cannot show you. It also breaks **Vary this**: with the rewrite
   on, the seed controls nothing.
4. **The browser is a column browser, not a drawn tree.** Five columns, one
   generation in each, and the widths fall away from the selection. It never
   draws the whole tree at full size. It holds one path through it, at a size a
   person can read. [`design/handoff.md`](design/handoff.md) has the rule.

The work belongs to the server. One worker owns each unfinished frame, submits
it, polls it and backs off. The browser holds a stream and never talks to the
vendor, which keeps the key server-side and survives a page reload.

## The nine gates

`mvp.md` section 11 says v1 is finished only when it is deployed. All nine of its
tests are met there, and [`docs/README.md`](docs/README.md) says where each was
measured.

| # | Gate |
|---|---|
| 1 | A visitor with a key generates an image |
| 2 | That visitor edits it and gets a child |
| 3 | A second edit makes a sibling, and both survive |
| 4 | Every image still loads thirty minutes later |
| 5 | A moderated prompt gives a neutral card, not an error |
| 6 | A page reload restores the tree, generating frames included |
| 7 | Demo mode works with no key |
| 8 | Lighthouse accessibility 95, and full keyboard operation |
| 9 | Live at an HTTPS URL, named in the README |

The page states its own commit, in the corner and in a `build` meta tag.

## How it was built

Two days and five hours, by agents under direction, with the record kept as it
happened and not reconstructed after.
[`.agents/trace/trace-1.jsonl`](.agents/trace/trace-1.jsonl) is append-only JSONL
written as the work went, and every decision record carries the alternatives that
lost and why. That is the part no diff can show. The longer account moved out of
this repository on 2026-08-24.

| Document | Read it for |
|---|---|
| [`mvp.md`](mvp.md) | The brief, the vendor facts, the gates |
| [`docs/README.md`](docs/README.md) | The component map, and the gate measurements |
| [`docs/architecture.md`](docs/architecture.md) | The parts, the flows, and the shape |
| [`docs/data-model.md`](docs/data-model.md) | The schema, the state machine, the tree |
| [`docs/deployment.md`](docs/deployment.md) | Build, ship, start |
| [`design/handoff.md`](design/handoff.md) | The column browser rule |
| [Issue tracker](https://github.com/panos-zamos/contact-sheet/issues) | What is open, and what was cut |
