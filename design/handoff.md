# Design handoff — Miller columns

The chosen direction is `MillerColumns.dc.html` in the Claude Design project
[Contact Sheet Interface Design](https://claude.ai/design/p/81aac434-d71f-47d7-bcf3-08cb2e2698f3).
It replaces the three directions on the old canvas in `design/`, which is now
stale. Section 3 of this file is the request to hand to Claude Design. The rest
records the decisions behind it.

---

## 1. What the design is

A column browser. Each generation of the tree is one column, and the column
widths change with the distance from the selected frame. The selected frame is
the largest thing on the screen at 544 px. There is no separate stage and no
global prompt bar. The prompt, the composer and the frame numbers all sit under
the selection. A minimap of the whole tree sits in the last column.

Dark palette only for now. See section 4 for the light decision.

---

## 2. The column rule

The artboard says that each generation doubles the last. That is wrong about its
own drawing. The drawn widths are a falloff around the **selected** generation.

Let `d` be the distance in generations from the selected column.

| `d` | Width |
|---|---|
| 0 — the selection | 544 px |
| 1 | 272 px |
| 2 | 136 px |
| 3 and deeper | 68 px |

```
width(d) = max(68, 544 / 2 ^ |d|)
```

**The window is five columns.** Three older generations, the selection, and one
newer generation. The selection is second from the right whenever it has
children.

The five columns measure 1292 px, and the four gaps of 20 px make 1372 px inside
a 1440 px frame. That leaves 68 px, or 34 px on each side.

### What the rule does not yet answer

1. **The selection sits right of the frame centre**, not on it. Centred on the
   block, the selected column runs from 570 px to 1114 px, so its centre lands
   about 120 px right of the 720 px frame centre. Exact centring pushes the
   oldest of the three ancestors off the left edge. Keep the block centred and
   accept the offset.
2. **A selected frame with no children has no fifth column.** Hold the slot with
   an empty "no edits yet" column, so the browser does not jump on every click.
3. **A selection near the root has fewer than three ancestors.** Hold the
   selected column at the same x position, for the same reason.

---

## 3. The request for Claude Design

Copy the block below.

```
Export the 1440x900 device frame of MillerColumns only. Drop the
presentation wrapper: no title, no "how it works" text, no pros and
cons, no showAnnotations panel, no width:max-content outer div.

LAYOUT
1. State the column-width rule in a comment, as a function of the
   distance d from the selected generation:
       width(d) = max(68, 544 / 2 ^ |d|)
   The window is five columns: three older generations, the
   selection at 544, and one newer generation. The 544 travels with
   the selection, and the selection is second from the right.
2. Centre the five-column block in the frame. The selected column
   then sits about 120px right of the frame centre. That is correct.
   Do not push the oldest ancestor off the left edge to centre it.
3. Draw the empty "no edits yet" column that holds the slot when the
   selected frame has no children.
4. Each column scrolls its own generation.

OUTPUT
5. Plain standalone HTML that opens in a browser. Expand every
   sc-for and sc-if to static markup.
6. ALSO keep the DCLogic renderVals() logic as a plain .js module:
   tree(), assign(), item(), mx and my. That code is the layout
   algorithm and it ports to TypeScript almost unchanged. Note that
   the minimap's my() reads cy from the subtree packing in assign(),
   so assign() stays even though the other tree options are dropped.

TOKENS
7. One token block at :root. The palette is unchanged from
   design/build.py, plus two values that need names: #7aa25e for the
   stored check mark and #4b443e for the dim minimap edges and dots.
8. Put BOTH palettes in the token block, dark and light. Take the
   light values from the LIGHT dict in design/build.py and add the
   two new tokens to it. Draw the dark screen only. Light mode then
   becomes a value swap later, not a redesign.

STATES
9. Draw every frame state at BOTH 68px and 544px, because the small
   tier reads differently. The states are Pending, Stored, Request
   Moderated, Content Moderated, Error and Task not found.
10. Use those exact strings. They are the server's own vocabulary,
    from NodeStatus in src/lib/db.ts. Do not use "held", and do not
    change the capitalisation.
11. The two moderation states must be told apart at both sizes.
12. The elapsed reading is "7.0s" below one minute and "1:23" above
    it. It is never "0:07". See formatElapsed in src/lib/elapsed.ts.

ACCESSIBILITY
13. Draw :focus-visible on a tile at 68px and at 544px. A 2px ring
    reads differently at those two sizes.
14. Each column is a listbox. Left and right arrows move across
    columns, up and down arrows move within one.
15. The green check mark needs a text label beside it. The artboard
    already says so.

MARKUP
16. Real <img src> with alt text. Never a CSS background image.
17. data-status="<the server string>" on every tile, so state
    styling is one attribute selector.
18. Name the fonts explicitly: Archivo 400/500/600/700 and IBM Plex
    Mono 400/500. The Google Fonts link tag will not survive,
    because the app self-hosts through next/font/google.

DROP
19. Remove the REF IMG slot from the composer. The server has no
    upload route for it.
```

---

## 4. Decisions taken

1. **Light mode stays in the token block, not on the canvas.** The values
   already exist in `build.py`, so carrying them costs almost nothing today.
   Building and checking a second theme costs real time, and the weekend does
   not have it. This keeps the option open at the cost of one table.
2. **The reference image slot is dropped.** See section 5.
3. **Images stay at full size for now.** See section 6.

---

## 5. Deferred — nice to have

**A reference image upload in the composer.** The artboard drew a `REF IMG`
slot. `POST /api/nodes` accepts a prompt, a parent, a seed, an upsample flag and
a size. It accepts no upload. The `node.ref_image_id` column exists, and the
edit path fills it from the parent image, so the column is not free for a new
purpose without a change.

Add it only if Sunday leaves room. It needs a route that accepts the bytes, a
call to `storeImage`, and a change to the worker that sends the image to the
model.

---

## 6. Notes for the build

### The tree code is already written

`renderVals()` in the artboard holds the parent map, the generation numbers, the
subtree packing and the minimap projection. Port it to TypeScript rather than
writing it again. The API returns nodes in creation order, so the parent map
builds in one pass.

### The image cost

A column browser draws every node in the tree as a tile. `/i/{imageId}` serves
the stored bytes at one size, and a FLUX image is 250 KB to 450 KB. The 30-frame
tree in the artboard therefore moves about 7.5 MB, most of it to fill 68 px
squares.

**Browser-side downscaling does not fix this.** The browser still downloads the
full bytes before it can scale them. The cost is the transfer, not the paint.

A real session holds six to twelve frames, so this ships as it is. If it does
bite, add a `?w=` variant to the existing route that writes a thumbnail beside
the original and serves it from then on. Do not reach for `next/image`. It wants
`sharp` inside the standalone image, and it puts the resize work on a droplet
that already cannot run `next build`.

---

## 7. What arrived

Claude Design delivered two files into the project on Saturday evening:

| File | What it is |
|---|---|
| `miller-columns.html` | The 1440×900 frame, then three specification sheets: every state at 68 px, every state at 544 px, and focus plus the held slot |
| `miller-tree.js` | The layout algorithm as a module, with no DOM in it |

Both requests were met. The token block carries dark and light. Every tile
carries `data-status` with the exact `NodeStatus` string. The two moderation
states differ in words and in shape, never in colour alone. Elapsed reads
`7.0s`. The columns are listboxes and focus is drawn at both tiers.

### Fix these on the way in

1. **The roots have no column.** A column is always `kids[anchor]`, but the
   roots are the children of nothing, so no anchor produces them. Select a gen 1
   frame and the column that should list the roots comes back empty. Select a
   root and its column lists that one root alone. This is not rare — every
   prompt sent without a parent makes another root.

   **Fix:** give `tree()` a synthetic root whose children are the real roots.
   `kids[anchor]` then works everywhere and `columns()` needs no special case.
   The synthetic node is an anchor only and never draws a tile. Subtract it when
   you label the generations, or the first real generation reads as gen 1.
2. **`Ready` has no case.** `item()` treats only `Stored` as an image and only
   `Pending` as a clock. A frame between the model finishing and the bytes
   reaching disk draws an empty box. Treat every status outside `TERMINAL` as
   the pending presentation.
3. **The 68 px tier sets state words at 7.5 px and 8 px.** That is too small to
   read. **Decided: at 68 px draw the frame number and the glyph only.** The
   state word moves into the accessible name, so a screen reader still gets it
   and nobody has to read 7.5 px type. The word returns at 136 px and above.
4. **Light mode answers to `data-theme` only.** `globals.css` answers to
   `prefers-color-scheme`. Choose which one drives the theme before the palette
   moves across.
5. **Use `formatElapsed` from `src/lib/elapsed.ts`.** The copy in
   `miller-tree.js` has no guard for a negative reading, and the real one is
   tested.
6. Inside a column a tile is `width:100%` with `aspect-ratio:1`, so the drawn
   tile is the column width less the scrollbar gutter. The column widths and the
   1372 px total do not change.
