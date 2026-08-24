# Contact Sheet — MVP spec

> **What this file is.** The brief, written before the build. The block quotes
> inside it are corrections measured against the real API during the build, and
> each one is dated. It is not maintained as a description of the code — for
> that, read [`docs/README.md`](docs/README.md) and
> [`docs/architecture.md`](docs/architecture.md).

A workspace for image generation where **no version is ever lost**.

The name is the method. A contact sheet is the photographer's print of every frame
on the roll, laid out together, so the choice of which frame to enlarge is made by
looking at all of them at once. Contact Sheet does the same for generated images.
Every prompt, every edit and every rejected attempt stays on the sheet.

---

## 1. The problem

Image tools treat generation as a chat. You type a prompt, you get an image, you
ask for a change, and the previous image scrolls away. Three edits later you know
the second attempt was better than the fifth, and you cannot get back to it. You
retype the prompt from memory and the seed is gone.

The work is not linear, but the interface is. Editing an image is a search. A
search needs branches, and branches need to stay visible.

## 2. What it is

One screen. On the left, the **sheet** — a tree of every image this session
produced. On the right, the **stage** — the selected image, full size, with the
prompt that made it.

The loop:

1. Type a prompt. A root node appears on the sheet and starts filling.
2. Select any node. Type an edit prompt. A **child** node appears.
3. Select the same node again. Type a different edit. A **sibling** appears.
4. Both stay. Neither replaces the other.

The tree is the product. Everything else serves it.

## 3. Non-goals for v1

Named now, because each one is a week that stops the app going live.

- No accounts, no login, no user records.
- No video, and no audio. FLUX 3 does both. Not here.
- No mask painting. See §11.
- No sharing, no public gallery, no permalinks to another person's tree.
- No fine-tunes, no upscaling, no virtual try-on.
- No prompt library, no presets, no history search.
- No mobile layout beyond "it does not break".

## 4. The three hard parts

The interesting work is not the API call. It is these three, and each one has a
constraint that makes the naive build wrong.

### 4.1 A generation takes time and can fail in five ways

The API is asynchronous. A `POST` returns a `polling_url`. The result arrives
later, or does not arrive.

The status field is a real state machine, not a boolean:

```
Pending → Reasoning → Generating → Ready
                    ↘ Request Moderated
                    ↘ Content Moderated
                    ↘ Error
                    ↘ Task not found
```

The response also carries `progress` (a number) and `preview` (an object).

> **Measured on 2026-08-21 and 2026-08-22. This changes the section, and the
> first correction was too broad.**
>
> `progress` is real and it moves — but only on the FLUX.1 line. On `flux-dev`
> it climbs 0.1 → 0.2 → … → 1 in ten steps across 18 seconds, and
> `flux-pro-1.1` reports it too. On the FLUX.2 line it is always `null`:
> `flux-2-pro` stayed null across 36 polls of a 17 second 4 MP job, and
> `flux-2-flex` stayed null with `steps: 50`. So this is a property of the
> model, not of our polling. See `scripts/probe-models.sh`.
>
> `preview` was `null` on every poll of all five models tried. No request field
> turns it on, and `get_result` takes no parameter but `id`. Treat it as a field
> the API declares and does not yet populate.
>
> The states also collapse in practice. `Reasoning` and `Generating` never
> appeared on any model. Every job went `Pending → Ready`, and `progress` even
> returns to `null` on the final `Ready` poll.
>
> **So the rule is not "no progress bar". It is: draw the bar when, and only
> when, a real number exists.** The node stores `progress` as nullable. A
> non-null value draws the bar. A null value shows the state in words and the
> elapsed time, which is a real number the app owns. On `flux-2-pro` today that
> means no bar. The day Black Forest Labs turns the field on, or the day this
> app offers a FLUX.1 model, the bar appears with no new code. That satisfies
> §9 exactly: nothing moves that is not reporting real progress.

The four terminal states below are unchanged and still carry the design weight,
because they are what the interface has to explain.

**The two moderation states are not errors and must not read as errors.** "Request
Moderated" means the prompt was refused before any compute ran. "Content
Moderated" means the image was made and then withheld. These are different events
for the user, and both are ordinary. The node shows what happened and offers to
edit the prompt. It does not show a red failure.

`Task not found` after a long gap means the task expired. The node says so and
offers to run it again.

### 4.2 The result URL dies in ten minutes

This one decides the architecture.

A finished result is a signed URL under `delivery.*.bfl.ai`. Black Forest Labs
states three things about it: it **expires after ten minutes**, it has **no CORS**,
and it is **not meant to be served to end users**.

A tree of images whose sources expire in ten minutes is not a tree. It is a wall
of broken images at minute eleven.

So, the rule, and it is a v1 rule and not a later optimisation:

> The moment a task reaches `Ready`, the server fetches the bytes, stores them,
> and returns an identifier for its own route. The delivery URL never reaches the
> browser.

Everything the sheet displays comes from `/i/{imageId}`. The sheet keeps working
for as long as the session lives, because the app owns the pixels.

Stored images are evicted 24 hours after the last access to their session. A
banner states this before the first generation. A user who wants to keep an image
downloads it.

### 4.3 An edit is a generation with parents

FLUX.2 uses **one endpoint for both**. `POST /v1/flux-2-pro` with a prompt makes
an image. The same endpoint with `input_image` set edits one. There are eight
input slots, `input_image` through `input_image_8`.

This is a gift for the data model. There is no "generate" type and "edit" type.
There is one node type, which has zero or more parents.

v1 uses at most **two** parents: the node you selected, and one optional reference
image you upload. Slots three to eight exist and stay unused. Multi-reference
composition is a different product.

## 5. Verified API facts

Read from `https://api.bfl.ai/openapi.json` on 2026-08-20. Re-check before build,
because the spec version is `0.0.1` and it moves.

| Fact | Value |
|---|---|
| Base URL | `https://api.bfl.ai/v1/` |
| Auth header | `x-key` |
| Generate or edit | `POST /v1/flux-2-pro` |
| Poll | the `polling_url` from the response, or `GET /v1/get_result?id=` |
| Post response | `{ id, polling_url, cost, input_mp, output_mp }` |
| Poll response | `{ id, status, result, progress, details, preview }` |
| Status values | `Task not found`, `Pending`, `Reasoning`, `Generating`, `Request Moderated`, `Content Moderated`, `Ready`, `Error` |
| Result image | `result.sample` — signed URL, 10 minute life, no CORS |
| Concurrency | 24 requests in flight per key. Back off on HTTP 429. |
| Poll interval | 500 ms in the vendor examples |
| Webhooks | `webhook_url` and `webhook_secret` are request fields |
| Cost | FLUX.2 [pro] from $0.03 per megapixel. 1 credit is $0.01. |

Useful request fields beyond `prompt` and the image slots: `seed`, `width`,
`height`, `output_format`, `safety_tolerance`, and `disable_pup`.

**v1 sets `disable_pup: true`.** Prompt upsampling is on by default on [pro] and
[max], which means the model rewrites the prompt and the rewrite is what runs. A
tool whose whole premise is a recoverable history cannot run a prompt it is unable
to show you. Worse, it breaks **Vary this** (§9): with upsampling on, two runs of
"the same prompt at a new seed" are two different prompts, and the seed stops
being a control.

`cost` arrives with the POST response, before the image does. Each node therefore
shows its price while it is still generating.

## 5.1 Two questions, answered on day one

Both changed the code, and both were settled before any of it was written.
`scripts/probe-api.sh` reproduces the run. Original reasoning kept below, with
the measured answer after each.

**Does the poll response return the upsampled prompt?** `ResultResponse.details`
is an untyped object in the schema, so that is where it would be. If it carries
the effective prompt, add a `node.effective_prompt` column, show the typed prompt
and the run prompt together on the stage, and offer upsampling as a switch that
is off by default. If it does not, `disable_pup: true` stays the only setting and
the switch is never built.

> **Answered: yes, but not where this expected.** `details` is `null`. The
> effective prompt comes back as **`result.prompt`**, and `result.seed` comes
> with it. With `disable_pup: false` the field holds the model rewrite. With
> `disable_pup: true` it holds the typed prompt, unchanged.
>
> So `node.effective_prompt` is built, the stage shows the typed prompt and the
> run prompt together, and upsampling becomes a switch that is off by default.
>
> `result.seed` matters more than it looks. When no seed is sent the server picks
> one and returns it. **Vary this** cannot work without reading it back.

**Is `input_image` base64 or a URL?** The schema says "Path to the input image"
and types it as a string, which settles nothing. The dump does carry a hint:
`Flux2FlexInputs` has a *separate* `input_image_blob_path` field beside
`input_image`, and `Flux2Inputs` — the [pro] shape this app uses — has no blob
variant at all. A dedicated path field existing next to `input_image` is evidence
that `input_image` itself takes inline data. Treat base64 as the working
assumption and confirm it, because if it is a URL instead, source images need a
publicly reachable route — which `/i/{imageId}` already is.

> **Answered: base64, as a data URI.** `"input_image": "data:image/jpeg;base64,…"`
> was accepted first try. No public URL is needed, so an edit never depends on
> `/i/{imageId}` being reachable from outside.

## 6. Who pays

**The visitor brings their own key.**

The key is entered once, held in the server session, sent to Black Forest Labs,
and never written to disk or to a log. It is not a user account and there is no
password.

**In memory only.** The key is held in a process map keyed by session id. It is
not in SQLite, which is why §7 has no column for it. The cost is that a container
restart drops every key: the visitor enters it again, and any node still `Pending`
resumes polling as soon as it is back. Nothing is lost except the wait. That trade
is deliberate — a key on disk is a key in a backup.

Why this and not a funded demo: the app is public, [pro] costs about $0.03 per
megapixel, and a funded demo with no auth is a bill waiting to happen. Adding auth
and quotas to prevent that bill would be more work than the app.

A visitor with no key still sees the product. **Demo mode** loads a prepared tree
— about a dozen nodes, real generations, stored as static files — and lets the
visitor move through it, open nodes and read prompts. Every control that would
spend money is disabled and labelled. This matters more than it sounds: most
people who open the link will never paste a key, and the tree is the thing worth
showing them.

## 7. Data model

SQLite. One file. Sessions and nodes.

```
session
  id            text primary key      -- cookie value, unguessable
  created_at    timestamp
  last_seen_at  timestamp             -- drives the 24 hour eviction

node
  id            text primary key
  session_id    text  → session.id
  parent_id     text  null → node.id  -- null for a root
  ref_image_id  text  null → image.id -- the optional second input
  prompt        text
  model         text                  -- "flux-2-pro"
  seed          integer null
  width         integer null
  height        integer null
  task_id       text                  -- the BFL id
  polling_url   text
  status        text                  -- the BFL enum, plus "Stored"
  progress      real null
  cost_credits  real null
  input_mp      real null            -- megapixels billed in and out. Both
  output_mp     real null            -- arrive with the POST, before the image
  error_detail  text null
  image_id      text null → image.id
  created_at    timestamp

image
  id            text primary key
  session_id    text  → session.id
  path          text                  -- on disk, not in the database
  mime          text
  bytes         integer
  width         integer
  height        integer
  created_at    timestamp
```

`input_mp` is zero on a generation, so a value above zero on an edit is proof
from the vendor's side that the parent image reached the model. With
`output_mp` it also explains the price: [pro] charges 3 credits for the first
megapixel out, 1.5 for each one after it, and 1.5 for each megapixel in, with
one megapixel as the smallest unit. A 0.25 megapixel edit therefore costs the
same 4.5 credits as a full one.

The tree is `node.parent_id`. Nothing is deleted, so a branch never disappears.
`status` carries one value the API does not have — `Stored` — which means `Ready`
and the bytes are ours. The interface only ever draws an image for `Stored`.

## 8. Routes

Server routes, all under `/api`. The key never leaves the server.

| Route | Does |
|---|---|
| `POST /api/session/key` | Accept the visitor's key into the session. Verify it with `GET /v1/credits`. Return the credit balance. |
| `POST /api/nodes` | Body: `prompt`, optional `parentId`, optional `refImageId`, optional `seed`. Writes the node and returns it. A worker sends it to FLUX. |
| `GET /api/nodes` | The whole tree for the session. |
| `GET /api/nodes/{id}/stream` | Server-sent events for one node: status, progress, preview, then the final node. |
| `POST /api/uploads` | A reference image from the visitor. Stored like any other image. |
| `GET /i/{imageId}` | The bytes. Long cache, immutable. The only image source the browser knows. |

**The work belongs to the server.** One worker per unfinished node, 500 ms, capped
at the vendor's 24 concurrent, with exponential backoff. The browser holds an SSE
connection and never talks to Black Forest Labs. This keeps the key server-side,
survives a page reload, and means one loop rather than one per open tab.

A worker owns both phases of a node. A node with no `polling_url` has not reached
the vendor yet, so the worker sends it. A node with one is polled. The two phases
answer a 429 in opposite ways, and Black Forest Labs states the rule: a 429 on
submit creates no task, so the same body must go again, while a 429 on a poll
leaves the task running, so a second submit would pay for a second render.

**A transient failure is not an outcome.** The frame stays on the sheet as
`Pending` and the worker keeps trying for ten minutes. Only a final answer from the
vendor, such as a 400 or a moderation status, ends a frame. Concurrency is counted
per key across a whole organisation, so a visitor's key can be at the ceiling
because of work this app cannot see. A full queue must never destroy a version.

Webhooks are the better answer and are deliberately not v1, because they need a
public callback before anything works locally. The poller is behind an interface so
that a webhook receiver can replace it without touching the routes.

## 9. Screens

One screen, two panels, and a bar.

> **Changed on 2026-08-22.** The chosen visual direction is the column browser
> of `design/miller-columns.html`, and it replaced the sheet, the stage and the
> bar with five columns. What a node shows, where the elapsed time is counted
> and the four design rules below all still hold. The three-panel geometry does
> not. See `docs/README.md` and `design/handoff.md`.

**The sheet (left, resizable).** The tree, drawn top-down. Each node is a
thumbnail with a state. A generating node shows its state in words and the
elapsed time. It draws a progress bar only when the model actually reports a
number, which on `flux-2-pro` is never — see §4.1. It never draws a preview.

**The elapsed time is counted in the browser, at ten frames a second.** Because
`flux-2-pro` reports no progress, this number is the only honest moving thing on
the card, and it has to move smoothly. A number driven by server events would
step every half second and stand still between the steps. The clock still
belongs to the server: a browser clock can be minutes wrong, so the browser
anchors to the `elapsedMs` the server sends and counts from there.

A moderated node shows a neutral card with
the reason and an "edit the prompt" action. Siblings sit side by side, so a
branch point is visible as a branch point. The selected node is outlined.

**The stage (right).** The selected image at full size. Under it: the prompt, the
seed as the API returned it, the cost, the model, and, when the two differ, the
typed prompt beside the prompt that actually ran. A download
button. One action — **Vary this** (same prompt, new seed). `Edit this` was the
second, and the column browser dropped it on 2026-08-23: the composer already
sits under the selection, so the button moved the focus to a field that was
already there. Vary is a controlled variation only because §5 turns prompt
upsampling off. With it on, the prompt would change too and the seed would
control nothing.

**The bar (bottom).** The prompt field, the reference-image slot, and the
generate button. It always acts on the selected node. A second button, **Start a
new frame**, sends the same typed text with no parent and makes a root. The
column browser has no state with nothing selected, because it draws five columns
around one frame, so the root is made by an action rather than by an empty
selection.

Design rules, so the thing does not look generated:

- One accent colour. Everything else is a neutral or a shade of the ground.
- State is shown by words and one shape, never by colour alone.
- Light and dark are both first class, and the palette is defined once.
- Nothing moves that is not reporting real progress.

## 10. Stack and deploy

Next.js 16, React 19, TypeScript, Tailwind 4. `better-sqlite3`. No component
library beyond headless primitives.

Next 16 rather than 15 for one reason: it ships version-matched documentation
inside `node_modules/next/dist/docs/`. Most of this code is written by an agent,
and an agent that reads the installed API beats one that remembers an older one.

Deployed in Docker behind the Caddy reverse proxy on the existing Digital Ocean
droplet, at a subdomain of `holisticagency.com`. The droplet already runs Caddy
with automatic HTTPS for that domain, and the root currently serves a placeholder.

Not Vercel, and the reason is a constraint rather than a preference: §4.2 makes
the app own its image bytes, and §7 keeps state in a SQLite file. Both need a
filesystem that survives the request. Vercel's does not.

Build on the droplet — `docker compose up -d --build` — rather than the
registry pull-only flow the `a-apps` platform uses. One app does not need a
registry.

Images live on a mounted volume, not in the container and not in the database.

## 11. Done means deployed

v1 is finished when all of these are true. Not when it runs locally.

1. A visitor with a key generates an image from a prompt.
2. That visitor selects the image, edits it, and gets a child node.
3. That visitor selects the parent again, edits it differently, and gets a
   sibling. Both nodes remain, and both still show their image.
4. Every image on the sheet still loads **thirty minutes** after it was made.
   This is the test that proves §4.2, and it is the one most likely to be skipped.
5. A moderated prompt produces a neutral, explained card, not an error.
6. A page reload restores the tree, including nodes that are still generating.
7. Demo mode works with no key.
8. Lighthouse accessibility is 95 or better, and the whole flow works from the
   keyboard.
9. It is live at a URL, over HTTPS, and the README shows the URL.

## 12. Nice to have — instrumentation

Not in §11. The app is finished and deployed without it. But it is the cheapest
thing on this page to add, and it answers a question the tree raises and nothing
else can settle: **does anyone actually branch?**

The whole premise of §1 is that people want the versions they did not keep. That
is a claim about behaviour, not a fact. One funnel tests it.

**Decide the event names now, wire them later.** Naming events while the data
model in §7 is fresh costs an hour. Retro-fitting a taxonomy onto a finished app
costs a week, because by then every component has its own idea of what a
"generation" is.

The taxonomy, eight events, each carrying the session id and nothing else that
identifies anybody:

```
demo_mode_entered      key_entered           generation_started
generation_ready       generation_moderated  node_edited
branch_created         image_downloaded
```

The funnel, in order:

```
demo mode → key entered → first generation → first edit → first branch
```

`first branch` is the activation step. It is the moment the product's premise
either lands or does not, and it is the number worth knowing.

**One experiment, if there is enough traffic to mean anything.** Does the sheet
open in demo mode with a tree already on it, or with an empty prompt field? Pick
the metric before looking, and do not read the result early. If traffic is thin,
say so and draw no conclusion — a demo app is a small sample, and an underpowered
test that gets reported as a finding is worse than no test.

**PostHog Cloud, EU region, free tier.** Self-hosting was the original plan and
it is the better one, but a second container is a cost this build cannot carry.
The EU region keeps the data in the EU. It does not keep the claim that there is
no third party: PostHog becomes a processor, so the consent argument below is
weaker than it was and needs the check it already asks for. The session cookie from §7 is already unguessable and already
needed to make the app work, so it doubles as the anonymous identifier. No
account, no email, no address, and no prompt text in any event property — prompts
are user content and do not belong in an analytics store.

That combination is *intended* to keep the app inside what a functional-only
setup allows under GDPR, which would mean no consent banner. Treat that as the
design intent and not as a legal conclusion. Confirm it before launch if it
matters.

## 13. After v1

In this order, and only after §11 is true.

1. **Mask editing.** Paint a region, describe the change, and leave the rest
   alone — `POST /v1/flux-pro-1.0-fill` with a mask, or `flux-tools/erase-v1` to
   remove something. This is the most valuable thing missing, and it needs a
   canvas, a brush and an undo stack. It is a project, not a feature.
2. **Webhooks** in place of polling.
3. **Compare**, holding two nodes side by side.
4. **Multi-reference**, using the remaining six input slots.
5. **Export** the tree as a folder of images plus a manifest.
