/**
 * The shape of a frame, and the vocabulary the server uses for its state.
 *
 * This module imports nothing. That is the whole reason it exists. `TERMINAL`
 * is a value, not a type, so a browser component that reads it would pull in
 * whatever module held it. Held in `src/lib/db.ts`, that is SQLite, which opens
 * a file when the module loads. `src/lib/db.ts` re-exports every name below, so
 * server code keeps its old import and the browser imports this file instead.
 */

/** Status values the API returns, plus the one this app adds. */
export type NodeStatus =
  | 'Task not found' | 'Pending' | 'Reasoning' | 'Generating'
  | 'Request Moderated' | 'Content Moderated' | 'Ready' | 'Error' | 'Stored';

/** A node the interface can stop polling. */
export const TERMINAL: ReadonlySet<NodeStatus> = new Set<NodeStatus>([
  'Stored', 'Request Moderated', 'Content Moderated', 'Error', 'Task not found',
]);

export interface NodeRow {
  id: string;
  session_id: string;
  parent_id: string | null;
  ref_image_id: string | null;
  prompt: string;
  effective_prompt: string | null;
  upsample: number;
  model: string;
  seed: number | null;
  width: number | null;
  height: number | null;
  task_id: string | null;
  polling_url: string | null;
  status: NodeStatus;
  /** Null unless the model reports one. Only a non-null value draws a bar. */
  progress: number | null;
  cost_credits: number | null;
  /** Megapixels the vendor billed, in and out. `input_mp` is zero on a
   *  generation, so a non-zero value on an edit is the proof that the parent
   *  image reached the model. */
  input_mp: number | null;
  output_mp: number | null;
  error_detail: string | null;
  image_id: string | null;
  created_at: number;
  finished_at: number | null;
}
