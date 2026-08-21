# Contact Sheet — MVP spec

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

The response also carries `progress` (a number) and `preview` (an object). So the
honest interface is not a spinner. It is the current state in words, a progress
bar that moves because a real number moves it, and the preview drawn into the node
as soon as one exists.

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

## 5.1 Two questions to answer with one call on day one

Both change the code, and both are cheap to settle before any of it is written.

**Does the poll response return the upsampled prompt?** `ResultResponse.details`
is an untyped object in the schema, so that is where it would be. If it carries
the effective prompt, add a `node.effective_prompt` column, show the typed prompt
and the run prompt together on the stage, and offer upsampling as a switch that
is off by default. If it does not, `disable_pup: true` stays the only setting and
the switch is never built.

**Is `input_image` base64 or a URL?** The schema says "Path to the input image"
and types it as a string, which settles nothing. The dump does carry a hint:
`Flux2FlexInputs` has a *separate* `input_image_blob_path` field beside
`input_image`, and `Flux2Inputs` — the [pro] shape this app uses — has no blob
variant at all. A dedicated path field existing next to `input_image` is evidence
that `input_image` itself takes inline data. Treat base64 as the working
assumption and confirm it, because if it is a URL instead, source images need a
publicly reachable route — which `/i/{imageId}` already is.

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

The tree is `node.parent_id`. Nothing is deleted, so a branch never disappears.
`status` carries one value the API does not have — `Stored` — which means `Ready`
and the bytes are ours. The interface only ever draws an image for `Stored`.

## 8. Routes

Server routes, all under `/api`. The key never leaves the server.

| Route | Does |
|---|---|
| `POST /api/session/key` | Accept the visitor's key into the session. Verify it with `GET /v1/credits`. Return the credit balance. |
| `POST /api/nodes` | Body: `prompt`, optional `parentId`, optional `refImageId`, optional `seed`. Calls FLUX, writes the node, returns it. |
| `GET /api/nodes` | The whole tree for the session. |
| `GET /api/nodes/{id}/stream` | Server-sent events for one node: status, progress, preview, then the final node. |
| `POST /api/uploads` | A reference image from the visitor. Stored like any other image. |
| `GET /i/{imageId}` | The bytes. Long cache, immutable. The only image source the browser knows. |

**Polling belongs to the server.** One poller per in-flight node, 500 ms, capped at
the vendor's 24 concurrent, with exponential backoff on 429. The browser holds an
SSE connection and never talks to Black Forest Labs. This keeps the key server-side,
survives a page reload, and means one poll loop rather than one per open tab.

Webhooks are the better answer and are deliberately not v1, because they need a
public callback before anything works locally. The poller is behind an interface so
that a webhook receiver can replace it without touching the routes.

## 9. Screens

One screen, two panels, and a bar.

**The sheet (left, resizable).** The tree, drawn top-down. Each node is a
thumbnail with a state. A generating node shows its preview if there is one, its
progress bar, and its state in words. A moderated node shows a neutral card with
the reason and an "edit the prompt" action. Siblings sit side by side, so a
branch point is visible as a branch point. The selected node is outlined.

**The stage (right).** The selected image at full size. Under it: the prompt, the
seed, the cost, the model, and whether the prompt was upsampled. A download
button. Two actions — **Edit this** and **Vary this** (same prompt, new seed).
Vary is a controlled variation only because §5 turns prompt upsampling off. With
it on, the prompt would change too and the seed would control nothing.

**The bar (bottom).** The prompt field, the reference-image slot, and the
generate button. It always acts on the selected node. When nothing is selected it
makes a root.

Design rules, so the thing does not look generated:

- One accent colour. Everything else is a neutral or a shade of the ground.
- State is shown by words and one shape, never by colour alone.
- Light and dark are both first class, and the palette is defined once.
- Nothing moves that is not reporting real progress.

## 10. Stack and deploy

Next.js 15, React 19, TypeScript, Tailwind. `better-sqlite3`. No component
library beyond headless primitives.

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

**Self-hosted PostHog, on the same droplet.** No third party, no transfer out of
the EU, and the analytics container sits beside the app container in the same
Compose file. The session cookie from §7 is already unguessable and already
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
