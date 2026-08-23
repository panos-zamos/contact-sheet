import type { NodeRow } from './node';

/**
 * The prepared tree of demo mode. Seven real frames, made with a real key on
 * 2026-08-23, copied out of the database and the image directory of this
 * machine and committed beside the code.
 *
 * Nothing here is generated. `mvp.md` section 6 asks for about a dozen nodes
 * and these are seven, because seven real frames that a person made say more
 * than twelve that an agent commissioned. They cost 28.5 credits, and every
 * prompt, seed, cost and timing below is the one the vendor returned.
 *
 * The tree is the argument of the product in one screen:
 *
 *   d9v9 root    a red enamel coffee pot on a white windowsill
 *   Oc6v  edit    make the coffee pot deep blue, keep everything else the same
 *   WhJs root    group of people looking at the big moon from a hill
 *   I8bs  edit    with flying aircraft over            seed 3034057105
 *   fq_x  edit    with flying aircraft over            seed 3767674380  ← sibling
 *   rLyq   edit   keep the plane in this position, make it smaller …
 *   vAYd    edit  make the plane smaller then the moon
 *
 * Two roots, one branch point that holds two frames from the same words at
 * different seeds, and a chain three deep. The version nobody kept is still
 * there, which is the whole claim.
 *
 * **The prompts are verbatim, and the typo in the last one is deliberate.**
 * "smaller then the moon" is what a person typed. A demo that corrects it is
 * a demo of something else.
 *
 * Two fields are not the originals:
 *
 * 1. `session_id` is `s_demo`. The real value is a session cookie, and a
 *    cookie value in a public bundle is a credential in a public bundle.
 * 2. `image_id` starts with `d_`, which `imageHref` in `src/lib/frame-view.ts`
 *    maps to `/demo/{id}.jpg`. `src/lib/ids.ts` only ever makes `i_` for a
 *    stored image, so the two can never be confused.
 *
 * This module imports a type and nothing else, so it costs the browser bundle
 * the rows and no code.
 */

/** The session of every demo frame. It names no row in any database. */
const DEMO_SESSION = 's_demo';

/** One row, with the columns that are the same on all seven filled in. */
function frame(row: Partial<NodeRow> & Pick<NodeRow, 'id' | 'prompt' | 'seed' | 'image_id' | 'created_at' | 'finished_at' | 'cost_credits'>): NodeRow {
  return {
    session_id: DEMO_SESSION,
    parent_id: null,
    ref_image_id: null,
    effective_prompt: row.prompt,
    upsample: 0,
    model: 'flux-2-pro',
    width: null,
    height: null,
    task_id: null,
    polling_url: null,
    status: 'Stored',
    progress: null,
    input_mp: 0,
    output_mp: 1,
    error_detail: null,
    ...row,
  };
}

/**
 * The seven frames, in creation order. `GET /api/nodes` returns creation order
 * and the browser numbers the sheet from it, so this order is the numbering:
 * the coffee pot is 001 and the smallest plane is 007.
 *
 * The node ids are the real ones. `docs/README.md` names three of them in
 * gates 2 and 3, so the demo tree is the tree that closed those gates.
 */
export const DEMO_NODES: readonly NodeRow[] = [
  frame({
    id: 'n_d9v9OJOy5hj96oub',
    prompt: 'a red enamel coffee pot on a white windowsill, soft daylight',
    seed: 2347635889,
    width: 1024,
    height: 1024,
    image_id: 'd_pot',
    cost_credits: 3.0,
    created_at: 1787390958372,
    finished_at: 1787390964257,
  }),
  frame({
    id: 'n_Oc6v7k5hLuDgud8-',
    parent_id: 'n_d9v9OJOy5hj96oub',
    prompt: 'make the coffee pot deep blue, keep everything else the same',
    seed: 3183373932,
    image_id: 'd_pot_blue',
    cost_credits: 4.5,
    input_mp: 1,
    created_at: 1787390964757,
    finished_at: 1787390976370,
  }),
  frame({
    id: 'n_WhJsl_8dYhApWxhh',
    prompt: 'group of people looking at the big moon from a hill',
    seed: 1860444654,
    image_id: 'd_moon',
    cost_credits: 3.0,
    created_at: 1787497907700,
    finished_at: 1787497914829,
  }),
  frame({
    id: 'n_I8bsxrEuAwin2n7S',
    parent_id: 'n_WhJsl_8dYhApWxhh',
    prompt: 'with flying aircraft over',
    seed: 3034057105,
    image_id: 'd_moon_plane',
    cost_credits: 4.5,
    input_mp: 1,
    created_at: 1787498000325,
    finished_at: 1787498011011,
  }),
  // The sibling. Same parent, same words, a seed the server picked. This is
  // the frame the whole product exists to keep.
  frame({
    id: 'n_fq_xJV7m0_enE0nh',
    parent_id: 'n_WhJsl_8dYhApWxhh',
    prompt: 'with flying aircraft over',
    seed: 3767674380,
    image_id: 'd_moon_plane_2',
    cost_credits: 4.5,
    input_mp: 1,
    created_at: 1787498019752,
    finished_at: 1787498029534,
  }),
  frame({
    id: 'n_rLyqD-Fnjr0kjma9',
    parent_id: 'n_I8bsxrEuAwin2n7S',
    prompt: 'keep the plane in this position, make it smaller and bring back the moon',
    seed: 2777738730,
    image_id: 'd_moon_plane_back',
    cost_credits: 4.5,
    input_mp: 1,
    created_at: 1787498086105,
    finished_at: 1787498094957,
  }),
  // The typo is the visitor's. See the note at the top of this file.
  frame({
    id: 'n_vAYd_OGZrNkWYBqH',
    parent_id: 'n_rLyqD-Fnjr0kjma9',
    prompt: 'make the plane smaller then the moon',
    seed: 3722335276,
    image_id: 'd_moon_plane_small',
    cost_credits: 4.5,
    input_mp: 1,
    created_at: 1787498118888,
    finished_at: 1787498128543,
  }),
];

/**
 * The frame the visitor lands on.
 *
 * It is not the newest frame, which is what a real sheet opens on. This one is
 * generation 2, and the five-column window around it fills four of the five
 * slots: the two roots at 136 px, **both frames of "with flying aircraft over"
 * at 272 px**, this frame at 544 px, and its own edit at 272 px.
 *
 * A visitor who reads nothing therefore sees the claim on the first paint —
 * one branch point that holds two answers to the same words, and both of them
 * still on the sheet.
 */
export const DEMO_START = 'n_rLyqD-Fnjr0kjma9';

/** What the seven frames cost, in credits. One credit is one US cent. */
export const DEMO_CREDITS = DEMO_NODES.reduce((sum, n) => sum + (n.cost_credits ?? 0), 0);
