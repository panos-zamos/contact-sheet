import type { NodeRow } from './node';

/**
 * Seven real frames, and every prompt, seed, cost and timing is the one the
 * vendor returned. **The prompts are verbatim, and the typo is deliberate.**
 *
 * `session_id` is `s_demo`, because a real cookie in a public bundle is a
 * credential in a public bundle, and `image_id` starts with `d_`, which
 * `src/lib/ids.ts` never mints.
 */

const DEMO_SESSION = 's_demo';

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

/** Not the newest frame: the window around this one puts both answers to the
 *  same words side by side. */
export const DEMO_START = 'n_rLyqD-Fnjr0kjma9';

export const DEMO_CREDITS = DEMO_NODES.reduce((sum, n) => sum + (n.cost_credits ?? 0), 0);
