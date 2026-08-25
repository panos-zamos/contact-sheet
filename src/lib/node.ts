/**
 * THIS MODULE IMPORTS NOTHING, and that is the whole reason it exists.
 * `TERMINAL` is a value and not a type, so a browser component that read it
 * from `src/lib/db.ts` would pull in the native SQLite binding, which no
 * browser can load.
 */

/** Status values the API returns, plus the one this app adds. */
export type NodeStatus =
  | 'Task not found' | 'Pending' | 'Reasoning' | 'Generating'
  | 'Request Moderated' | 'Content Moderated' | 'Ready' | 'Error' | 'Stored';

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
  /** Only a non-null value draws a bar. */
  progress: number | null;
  cost_credits: number | null;
  /** `input_mp` is zero on a generation, so a non-zero value on an edit proves
   *  the parent image reached the model. */
  input_mp: number | null;
  output_mp: number | null;
  error_detail: string | null;
  image_id: string | null;
  created_at: number;
  finished_at: number | null;
}
