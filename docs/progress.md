# Progress

**Where the work stands: the server is complete and live, and the interface has
started. Slice 1 of ten is done.**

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
| 2 | Key entry and the credit balance | [#2](https://github.com/panos-zamos/contact-sheet/issues/2) | — | Not started |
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

---

## What is left

1. **Nine slices**, from key entry to the write-up. Seven of the nine section 11
   gates depend on them.
2. **The light theme is unbuilt.** The values are held in `globals.css` and
   nothing shows them. Turning it on needs a control and one checked screen.
3. **The shell holds no header and no chrome bar**, because the drawn 1440×900
   frame has neither. Slice 4 replaces the whole block.
