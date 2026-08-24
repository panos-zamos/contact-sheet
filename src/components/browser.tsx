'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type RefObject,
} from 'react';
import { Composer } from '@/components/composer';
import { FrameTile, type Tier } from '@/components/frame-tile';
import { KeyRow } from '@/components/key-row';
import { Minimap } from '@/components/minimap';
import { DEMO_NODES, DEMO_START } from '@/lib/demo-tree';
import { draftKey, draftOf, writeDraft, type Drafts } from '@/lib/drafts';
import { ANNOUNCE_MS, announceStep, spokenElapsed, useElapsed } from '@/lib/elapsed';
import { frameNumber, frameView, heldState } from '@/lib/frame-view';
import { keyLapse } from '@/lib/key-lapse';
import {
  clear as endTrip, departure, read as readTrip, sessionStore, stash,
  type Accepted, type Departure, type Handoff,
} from '@/lib/handoff';
import { formatCredits, formatSpend } from '@/lib/key-outcome';
import { columns, editCount, neighbour, tree, type Direction } from '@/lib/miller';
import { mapShows } from '@/lib/minimap';
import { NEWEST_KEY, newestFrame, quickTarget } from '@/lib/quick-nav';
import { useFrames, type Clock } from '@/lib/use-frames';
import { TERMINAL, type NodeRow, type NodeStatus } from '@/lib/node';

/*
  The column browser of design/miller-columns.html. It is the one control: no
  sheet, no stage and no prompt bar.

  Five columns, each one generation of the tree, sized by the distance from the
  selection. The layout rule and the window are src/lib/miller.ts, ported from
  design/miller-tree.js. Nothing about the geometry is decided here.

  Two slots are held rather than dropped, so the browser does not move under
  the visitor: the fifth when the selection has no edits, and the older ones
  when the selection is near the root. Both keep the selected column at the
  same x.

  Slice 8 gives the same browser a second set of rows. A visitor with no key
  and no frames reads the prepared tree of src/lib/demo-tree.ts, in this
  control and not in a copy of it. Everything below therefore takes `rows` and
  never asks where they came from.
*/

/** Why the two money controls are shut while the demo tree is on screen. It is
 *  the invitation, so it says what to do and what happens next. Both buttons
 *  name this sentence with `aria-describedby`.
 *
 *  Generate is not one of them any more, issue #23. It is a link to the key
 *  page reading `Add key to generate`, which is a live control with a
 *  destination where there was a shut one with a reason. */
const DEMO_REASON =
  'These need your own Black Forest Labs key. Add a key, and you get an empty sheet of your own.';

/** The paragraph that says why the quick move is shut, issue #21. The control
 *  names it with `aria-describedby`, so a screen reader reads the reason with
 *  the button, and it is drawn beside it for everybody else.
 *
 *  The id is fixed for the same reason `cs-locked` is: it is drawn in the head
 *  of the selected column, and one browser has one of those. */
const NEWEST_HERE = 'cs-newest-here';

/** What the live region says when a visitor comes back with a key, issue #23.
 *
 *  The row draws the same three facts for everybody who can see it. This is the
 *  one sentence, because a region reads what it is given in one breath. */
function acceptedWords({ credits, resumed }: Accepted): string {
  const waiting = resumed === 0
    ? ''
    : resumed === 1
      ? ' 1 frame was waiting for a key and now polls again.'
      : ` ${resumed} frames were waiting for a key and now poll again.`;
  return `Key accepted. ${formatCredits(credits)} credits, about ${formatSpend(credits)}.${waiting}`;
}

/** The prompt and the composer, directly under the selected card.

    The block is not a child of the card. A form inside a widget role is the
    axe `nested-interactive` failure that gate 8 reads, and a screen reader
    that has entered the card cannot reach it. The card and the block are two
    children of the same `role="listitem"` instead, which is not a widget role
    and takes arbitrary content. The block stays after the card, so the DOM
    order, the drawn order and the focus order all agree.

    Placement note 2 of issue #5 asked for a `role="group"` inside a
    `role="listbox"`. That was wrong. axe reads every role-bearing descendant
    of a listbox, not the direct children only, so the group hid nothing and
    the composer failed `aria-required-children` at critical impact. The column
    is a plain `list` now. See issue #5, the five placement notes. */
function SelectedBlock({
  node, prompt, onPrompt, onCreated, fieldRef, blockRef, reason, onLeave, onEscape,
}: {
  node: NodeRow;
  prompt: string;
  onPrompt: (value: string) => void;
  onCreated: (row: NodeRow) => void;
  fieldRef: RefObject<HTMLInputElement | null>;
  blockRef: RefObject<HTMLDivElement | null>;
  /** Set in demo mode. It holds the two money controls shut and says why, and
   *  it turns Generate into the way to the key page. */
  reason: string | null;
  /** The trip to the key page, from the composer. */
  onLeave: (() => void) | null;
  /** Escape in the prompt field. It puts the focus back on the card above. */
  onEscape: () => void;
}) {
  const rewritten = node.effective_prompt && node.effective_prompt !== node.prompt;

  // Slice 6. A held frame explains itself here and never on the card. The card
  // is a `role="button"`, so a button or a link inside it is the axe
  // `nested-interactive` failure that gate 8 reads, and the drawn design puts
  // the action inside the tile. The block under the card is where slice 5 put
  // the actions, and the held action joins them there.
  const view = frameView(node.status, !!node.image_id);
  const held = heldState(view.kind);

  return (
    <div className="sel-block" ref={blockRef}>
      <div className="prompt-row">
        <p className="prompt">{node.effective_prompt ?? node.prompt}</p>
      </div>
      {rewritten && <p className="behind">You asked for: {node.prompt}</p>}

      {/* A plain paragraph, never `role="alert"`. An assertive interruption is
          the opposite of the neutral card that gate 5 asks for, and the state
          is already in the accessible name of the card above. The detail is
          the server's own sentence and it is shown for the two states that
          have a mechanical cause, never for a moderation. */}
      {held && (
        <div className="held-note">
          {/* The label and not the status column. A `Stored` row that lost its
              image is the one case where the two differ. */}
          <p className="held-state">{view.label}</p>
          <p>{held.note}</p>
          {held.resend && node.error_detail && (
            <p className="held-detail">The server said: {node.error_detail}</p>
          )}
        </div>
      )}

      <Composer
        prompt={prompt}
        onPrompt={onPrompt}
        onCreated={onCreated}
        selected={node}
        held={held}
        fieldRef={fieldRef}
        reason={reason}
        onLeave={onLeave}
        onEscape={onEscape}
      />
    </div>
  );
}

/**
 * The one live region of the browser, slice 9.
 *
 * Two things reach it, and neither of them repeats what the focus already says.
 * A card announces its own name when the focus lands on it, so the region says
 * nothing about a selection — it would double every arrow key.
 *
 * 1. **The clock of the selected frame, while that frame runs.** The drawn
 *    reading moves ten times a second and is not in a live region at all. This
 *    one is rounded down to `ANNOUNCE_MS`, so the words can change no more than
 *    once every ten seconds, and the first ten seconds are silent.
 * 2. **A frame that stops.** That is the news a visitor who cannot see the tile
 *    has no other way to get, and it is the one announcement worth making.
 *
 * `aria-live="polite"` and never `assertive`. A frame that finished is not an
 * emergency, and gate 5 asks for a neutral card.
 */
function RunningClock({ number, clock }: { number: string; clock: Clock | null }) {
  const ticked = useElapsed(clock?.startedAt ?? null, true, ANNOUNCE_MS);
  const step = announceStep(ticked > 0 ? ticked : (clock?.seedMs ?? 0));
  if (step === 0) return null;
  return <p>{`Frame ${number} is still working. ${spokenElapsed(step)}.`}</p>;
}

export function Browser() {
  const { nodes, hasKey, read, retry, clocks, outOfTouch, put } = useFrames();
  /** Null until the visitor picks one. See `selectedId` below. */
  const [chosen, setChosen] = useState<string | null>(null);

  /**
   * The trip back from the key page, issue #23.
   *
   * The key form has a page of its own now, and a page load destroys every
   * piece of state in this component. `src/lib/handoff.ts` carries two things
   * across it through `sessionStorage`: the drafts, so slice 8 decision 4 and
   * issue #16 still hold, and what the server said about the key, so the row
   * can report the balance and the frames that started to poll again. The key
   * is in neither — see the note at the head of `src/components/key-form.tsx`.
   *
   * It is read as this component first draws and the entry is removed in the
   * effect below, so the words are in the store for one navigation and no
   * longer. The read is separate from the removal because React can run a
   * render twice, and a read that removed would find nothing the second time.
   * Nothing drawn on that first paint depends on it — the sheet has not
   * answered yet — so the read changes no markup and hydration sees the same
   * page the server sent.
   */
  const [trip] = useState<Handoff>(() => readTrip(sessionStore()));

  useEffect(() => {
    endTrip(sessionStore());
  }, []);

  // One typed prompt for each frame, issue #16. The map lives here and not in
  // the composer: the block sits under the selected card, so it remounts every
  // time the selection moves, and a string held in the composer would be lost
  // on every click. Decision 2 of issue #5 exists because re-typing is the
  // expensive thing, and decision 3 sends the focus into this field on a click
  // — a field that emptied itself there would break both rules at once.
  //
  // Slice 5 held one string for the whole browser, which put the words typed
  // under one frame in the field of every other frame. The map keeps the lift
  // and drops that. The rules are in src/lib/drafts.ts.
  //
  // The map starts as whatever the trip carried, which is empty on a first
  // visit and on a reload. That is the whole of what issue #23 had to protect.
  const [drafts, setDrafts] = useState<Drafts>(trip.drafts);

  const own = useMemo(() => nodes ?? [], [nodes]);

  /**
   * Demo mode, slice 8. Three facts the browser already holds decide it: the
   * read answered, this visitor has no frames, and the server holds no key for
   * them. It is derived and never stored, so no flag can disagree with the
   * sheet and nothing has to be cleared when a key arrives.
   *
   * A visitor who holds a key and has no frames does not get the demo. They
   * have already paid the entry price and want a field to type in.
   *
   * There is no way back once a key is accepted, and that is deliberate. A
   * demo frame is not on the visitor's sheet, so a Generate against one would
   * be answered 404 by the route. See the trace for the rest.
   */
  const demo = read === 'ready' && own.length === 0 && !hasKey;

  const rows = useMemo(() => (demo ? DEMO_NODES : own), [demo, own]);

  /**
   * The sheet kept its frames and the server lost the key, issue #17. The
   * server holds a key in the memory of the process only, so every restart
   * drops it while the cookie and the rows stay. The rule and the words are
   * `src/lib/key-lapse.ts`.
   *
   * It counts `own` and never `rows`. `rows` is the demo tree for a visitor
   * with no frames, and this note must never reach a first visit. Demo mode is
   * `own.length === 0 && !hasKey`, so a count of `own` above zero excludes it
   * by construction and no second guard is needed.
   *
   * Like `demo` it is derived and never stored, so it goes when a key is
   * accepted, in the same beat as the demo tree and the panel phase.
   */
  const lapse = keyLapse(read, own.length, hasKey);

  const t = useMemo(
    () => tree(Object.fromEntries(rows.map((n) => [n.id, n.parent_id]))),
    [rows],
  );

  // The frame number counts the sheet, so it comes from the order the route
  // returned and never from the tree.
  const numbers = useMemo(
    () => new Map(rows.map((n, index) => [n.id, frameNumber(index)])),
    [rows],
  );
  const byId = useMemo(() => new Map(rows.map((n) => [n.id, n])), [rows]);

  // The newest frame is the selection until the visitor picks another. That is
  // what makes a reload land on a frame that is still generating: the browser
  // holds no selection across a reload, and the newest frame is the one whose
  // clock the visitor came back to read. See gate 6.
  //
  // The demo tree opens on a chosen frame instead. The newest of the seven is
  // the end of a chain, and the window around it hides the branch. `DEMO_START`
  // puts both frames of "with flying aircraft over" side by side in the wide
  // column, which is the claim of the product in one paint.
  const newest = newestFrame(rows);
  const fallback = demo ? DEMO_START : newest;
  // `byId` is the demo tree or the visitor's, never both. A demo id held in
  // `chosen` when the key arrives therefore fails this test and is dropped.
  const selectedId = chosen !== null && byId.has(chosen) ? chosen : fallback;

  // The field the visitor is typing in, and the one entry it reads. On an
  // empty sheet there is no frame to name, so the key is `NEW_SHEET`.
  const fieldKey = draftKey(selectedId);
  const prompt = draftOf(drafts, fieldKey);

  // The key is captured here, at the render that drew the field. That is what
  // makes Generate clear the draft it was sent from: the composer answers a
  // 201 by choosing the new frame and then clearing, and this callback still
  // names the frame the request went from. A key read from a ref would clear
  // the child instead, which is the field the visitor is about to type in.
  const onTyped = useCallback(
    (value: string) => setDrafts((held) => writeDraft(held, fieldKey, value)),
    [fieldKey],
  );

  /** The way out to the key page, from the row and from the composer. It
   *  writes the drafts and the departure before the page changes, which is what
   *  makes them arrive on the other side. See `trip` above. */
  const leave = useCallback((from: Departure) => {
    stash(sessionStore(), departure(from, fieldKey, drafts));
  }, [drafts, fieldKey]);

  /**
   * Where the focus goes when the visitor comes back from the key page.
   *
   * A page load leaves the focus on the body, which strands a keyboard visitor
   * at the top of the document. Two answers, and the trip says which:
   *
   *   a key was accepted   the prompt field — their words are in it and
   *                        Generate is the next act
   *   they came back       the link in the row that took them away, which is
   *                        the way back out of any control in this app
   *
   * It is a ref and not state, so the first paint keeps whatever focus it had.
   * A visitor who arrives with no trip in the store never loses their place.
   */
  const arrival = useRef<'field' | 'row' | null>(
    trip.accepted ? 'field' : trip.from !== null ? 'row' : null,
  );
  const rowLink = useRef<HTMLAnchorElement | null>(null);

  /** Set by a pointer click, by Space on a card, and by a frame arriving from
   *  Generate. Read once by the `[selectedId]` effect below. */
  const wantsField = useRef(false);
  /** Set by Enter or an arrow key, and read by the same effect. The card can
   *  unmount when the selection moves, because the column window slides and
   *  every section is keyed by its distance from the selection. A card that
   *  unmounts takes the focus to the body with it, so the effect puts the focus
   *  back on the card the visitor just chose. */
  const wantsCard = useRef(false);

  const created = useCallback((row: NodeRow) => {
    put(row);
    // The frame the visitor just asked for becomes the selection, so it is on
    // screen while it counts.
    setChosen(row.id);
    // And the focus goes with it, into the prompt field of the new frame.
    //
    // Slice 9 owns this. `disabled` on the field dropped the focus to the body
    // the moment Generate was pressed, and the composer then remounted under
    // the new child, so every turn cost a click to get back to the field —
    // in exactly the flow the whole selection rule is built for. The field is
    // `readOnly` while the request runs now, which keeps the focus, and this
    // flag carries it across the remount. It is the same path a click takes.
    wantsField.current = true;
  }, [put]);

  const view = useMemo(
    () => (selectedId ? columns(t, selectedId) : null),
    [t, selectedId],
  );
  const onPath = useMemo(() => new Set(view?.path ?? []), [view]);

  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  // The selected column scrolls its own generation, so the selection can sit
  // below the fold — after a reload it is the newest frame, which is the last
  // in its column. `nearest` moves the column and nothing else, so the browser
  // around it stays where the visitor left it. Slice 9 owns the same move
  // across columns.
  const selectedCard = useRef<HTMLDivElement | null>(null);
  /** The scrollport of the strip. The map panel reads its top, which is the
   *  highest the panel may lift — see `liftOf` in src/lib/minimap.ts. */
  const stripWrap = useRef<HTMLDivElement | null>(null);
  const selectedBlock = useRef<HTMLDivElement | null>(null);
  const promptField = useRef<HTMLInputElement | null>(null);

  // Decision 3 of issue #5: a click on a frame moves the focus to the prompt
  // field. Enter and the arrows must not, because a focused text field swallows
  // every arrow key and the arrows are how this control is walked. A `div`
  // fires no click for Enter or space, and a click that a screen reader
  // synthesises carries `detail` 0, so the pointer test is the count of clicks
  // and not the key handler.
  //
  // Slice 9 adds one caller: Space on a card asks for the field as well. The
  // flag is therefore `toField` and not `pointer` — it says what the browser
  // must do, and two different keys now ask for it.
  const select = useCallback((id: string, toField: boolean) => {
    if (!toField) {
      // The focus stays on the card, and the effect puts it back if the card
      // remounted. A press on the frame that is already selected changes no
      // state, so no effect runs and the flag must stay down. A flag left up
      // here takes the focus off the prompt field at the next selection.
      if (id !== selectedId) wantsCard.current = true;
      setChosen(id);
      return;
    }
    // A click on the frame that is already selected changes no state, so no
    // effect runs and the focus has to move here.
    if (id === selectedId) {
      promptField.current?.focus({ preventScroll: true });
      return;
    }
    wantsField.current = true;
    setChosen(id);
  }, [selectedId]);

  /** Escape in the prompt field. The card is the way back out of the composer,
   *  and it already holds the tab stop of its column, so this is the whole
   *  return path. What is typed stays in the field — the string lives here. */
  const backToCard = useCallback(() => {
    selectedCard.current?.focus({ preventScroll: true });
  }, []);

  /**
   * One arrow key, slice 9. Left and right cross the columns, up and down walk
   * one of them. `neighbour` in src/lib/miller.ts holds the rule and the three
   * edges, so the component decides nothing about the tree.
   *
   * The move goes through `select` and never through a `focus()` of its own.
   * The tab stop of a column is derived from the selection — see `stop` below —
   * so moving the selection is what makes the roving `tabIndex` follow, and the
   * `[selectedId]` effect is what brings the new column into view and puts the
   * focus back on a card that remounted. An arrow that focused a card directly
   * would leave the tab stop behind on the old one.
   *
   * The arrow can be pressed on a card that is not the selection: every column
   * keeps one tab stop, so Tab reaches an older generation. Moving there
   * re-roots the window, which is what a click on the same card does.
   */
  const move = useCallback((id: string, dir: Direction) => {
    const next = neighbour(t, id, dir);
    // `byId` is the demo tree or the visitor's, never both, and the synthetic
    // root is in neither. A target that names no row is not a frame.
    if (next === null || !byId.has(next)) return;
    select(next, false);
  }, [byId, select, t]);

  /**
   * The quick move to the newest frame, issue #21.
   *
   * `jump` is the whole state of the control: the frame the move lands on, or
   * null where there is no move to make. One predicate therefore holds the
   * button shut and refuses the key, so the two can never disagree.
   *
   * The move goes through `select` like every other move, so the tab stop
   * follows the selection and the `[selectedId]` effect brings the new column
   * into view and puts the focus on the card. A jump that focused the card
   * itself would leave the tab stop behind, and one that focused nothing would
   * strand a keyboard visitor on a button that has just gone dim.
   */
  const jump = quickTarget(newest, selectedId);
  const toNewest = useCallback(() => {
    if (jump === null) return;
    select(jump, false);
  }, [jump, select]);

  /**
   * A dot in the whole-tree map, issue #7.
   *
   * It goes through `select` like every other move, so the tab stop follows the
   * selection and the `[selectedId]` effect brings the new column into view and
   * puts the focus on the card. That is where a visitor must land — the map has
   * closed by the time this runs, and the top of the document is nowhere.
   *
   * Pressing the dot the visitor is already on is the one case `select` cannot
   * serve. It changes no state, so no effect runs, and the focus would fall to
   * the body with the map that held it. The card takes it here instead.
   */
  const fromMap = useCallback((id: string) => {
    if (id === selectedId) {
      selectedCard.current?.focus({ preventScroll: true });
      return;
    }
    select(id, false);
  }, [select, selectedId]);

  useEffect(() => {
    // The card first, then the block. The block is about 150px under a 544px
    // tile, so `nearest` on the card alone can leave the form below the fold.
    // The block runs last and wins where the two disagree, and the card scroll
    // still fixes the case where the selection is far above the fold.
    selectedCard.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    selectedBlock.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // The scroll above already put the block where it belongs, so neither
    // focus call may move the column again. The two flags are set apart in
    // `select`, so only one of them can be up.
    if (wantsField.current) {
      wantsField.current = false;
      promptField.current?.focus({ preventScroll: true });
    } else if (wantsCard.current) {
      wantsCard.current = false;
      selectedCard.current?.focus({ preventScroll: true });
    }
  }, [selectedId]);

  /**
   * The focus on arrival back from the key page, issue #23.
   *
   * It waits for the read, because the control it lands on is drawn by the
   * read: the prompt field belongs to a sheet that has answered, and so does
   * the row. It runs after the effect above, so a scroll that effect makes
   * happens first and neither focus call moves a column.
   */
  useEffect(() => {
    if (read !== 'ready') return;
    const want = arrival.current;
    if (!want) return;
    arrival.current = null;
    const target = want === 'field' ? promptField.current : rowLink.current;
    target?.focus({ preventScroll: true });
  }, [read]);

  /**
   * The words a frame that stopped puts in the live region.
   *
   * A tile that becomes an image says so to anybody who can see it. Nothing
   * said it to anybody who cannot, because the card is not focused while it
   * runs and its accessible name is read on focus only. This is the one
   * announcement the browser makes on its own.
   *
   * The first read announces nothing. Every frame is new to the page then, and
   * a reload would otherwise read out the whole sheet.
   */
  const [stopped, setStopped] = useState('');
  const wasRunning = useRef<Map<string, NodeStatus> | null>(null);

  useEffect(() => {
    const before = wasRunning.current;
    wasRunning.current = new Map(rows.map((n) => [n.id, n.status]));
    if (!before) return;
    for (const n of rows) {
      const was = before.get(n.id);
      if (was === undefined || TERMINAL.has(was) || !TERMINAL.has(n.status)) continue;
      // The label and not the status column, so a `Stored` row that lost its
      // image says what it is. See `frameView`.
      const view = frameView(n.status, !!n.image_id);
      setStopped(`Frame ${numbers.get(n.id) ?? '000'} stopped. ${view.label}.`);
    }
  }, [numbers, rows]);

  const selectedView = selected ? frameView(selected.status, !!selected.image_id) : null;

  return (
    <main className="flex h-dvh flex-col">
      <header className="flex-none border-b border-line px-8">
        {/* The page carries no name on screen: the drawn frame of
            design/miller-columns.html is five columns and nothing else, and
            every visible word belongs to a frame. A screen reader visitor who
            arrives by heading has nothing to arrive at, and the column heads
            are level two under no level one. One hidden heading answers both.
            It is the same string as the document title, which is what the
            visitor already heard on load. */}
        <h1 className="sr-only">Contact Sheet</h1>

        {/* One row, three states, and the way to the key page, issue #23. It
            mounts only once the read has answered, so no state of it is a
            guess and none of them flashes past a visitor with a key. */}
        {read === 'ready' && (
          <KeyRow
            held={hasKey}
            lapse={lapse}
            demoFrames={rows.length}
            /* The sheet decides whether a key is held, and the trip only
               decorates that answer. A store the visitor can write to must
               never be able to say a key is held when the server says it is
               not. */
            accepted={hasKey ? trip.accepted : null}
            onLeave={leave}
            linkRef={rowLink}
          />
        )}

        {/* The clock and the news, off screen. It is mounted here and not in
            the selected block, which remounts on every selection: a live region
            that arrives with words already in it announces nothing at all in
            some readers. This one is mounted once for the life of the page. */}
        <div role="status" aria-live="polite" className="sr-only">
          {selected && selectedView?.running && (
            <RunningClock
              number={numbers.get(selected.id) ?? '000'}
              clock={clocks[selected.id] ?? null}
            />
          )}
          {stopped && <p>{stopped}</p>}
          {/* The news of the key, issue #23. It is drawn in the row for
              everybody who can see it, and the row is not a live region: it
              arrives with the words already in it, one page load after the key
              was taken. This region is mounted empty with the page, and the
              read fills it a moment later, which is what makes it announce. */}
          {read === 'ready' && hasKey && trip.accepted && (
            <p>{acceptedWords(trip.accepted)}</p>
          )}
        </div>

        <div role="status" aria-live="polite">
          {outOfTouch > 0 && (
            <p className="pb-3 text-xs leading-relaxed text-dim">
              {outOfTouch === 1
                ? 'The browser lost the connection to 1 frame and is trying again. The frame carries on either way.'
                : `The browser lost the connection to ${outOfTouch} frames and is trying again. They carry on either way.`}
            </p>
          )}
        </div>
      </header>

      {read === 'reading' && (
        <p className="px-8 py-6 font-mono text-xs tracking-[0.06em] text-faint">
          Reading your sheet…
        </p>
      )}

      {read === 'failed' && (
        <div role="alert" className="flex flex-1 items-start justify-center px-8 py-12">
          <div className="flex w-full max-w-[544px] flex-col items-start gap-4 border-l-2 border-accent pl-4">
            <p className="font-mono text-[9px] tracking-[0.1em] text-accent uppercase">
              The sheet did not answer
            </p>
            <p className="text-sm leading-relaxed text-text">
              Your frames could not be read. This is not an empty sheet — the
              server did not answer, so nothing here is known yet.
            </p>
            <p className="text-xs leading-relaxed text-faint">
              Nothing is lost. Every frame is on the server, and a frame that
              was running is still running. Your key is in the memory of the
              server and stays there.
            </p>
            <button
              type="button"
              onClick={retry}
              className="rounded-[3px] border border-accent bg-accent px-4 py-3 text-xs font-medium text-on-accent"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {read === 'ready' && !demo && own.length === 0 && (
        <div className="flex flex-1 items-start justify-center px-8 py-12">
          <div className="flex w-full max-w-[544px] flex-col gap-4">
            <h2 className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
              No frames yet
            </h2>
            {/* Slice 8. A visitor who just entered a key watched the example
                tree go, so the words say where it went and what took its
                place. What they typed in demo mode is still in the field: the
                drafts live here and not in the composer, and `accepted` above
                moves the one they were typing in onto this sheet. */}
            {hasKey && (
              <p className="text-xs leading-relaxed text-dim">
                The example sheet is gone. This one is yours, it is empty, and
                nothing on it is shared with anybody.
              </p>
            )}
            <p className="text-xs leading-relaxed text-faint">
              Type a prompt and press Generate. The frame appears here before
              the model knows about it, and it counts up until the image is on
              disk. Every frame you make from it becomes a column of its own.
            </p>
            {/* The field takes the ref here as well, issue #23. A visitor who
                comes back with a key lands on this sheet, and the focus goes
                into the field their words are already in. */}
            <Composer
              prompt={prompt}
              onPrompt={onTyped}
              onCreated={created}
              fieldRef={promptField}
            />
          </div>
        </div>
      )}

      {read === 'ready' && view && selected && (
        <div className="strip-wrap min-h-0 flex-1" ref={stripWrap}>
          <div className="strip">
            {view.columns.map((col) => {
              const tier = col.width as Tier;
              const headId = `cs-col-${col.distance}`;
              const isSelectedColumn = col.distance === 0;

              // `--col-w` and not `width`. The column carries an 8px gutter on
              // each side so the focus ring is not cut off by its own scroll
              // clip, and globals.css derives the border box from this value.
              // See the `.col` rule.
              const width = { '--col-w': `${col.width}px` } as CSSProperties;

              // A held older slot lists no generation and names no anchor. It
              // is a spacer and nothing else, so it carries no words for a
              // screen reader to read.
              if (col.parent === null) {
                return (
                  <div
                    key={col.distance}
                    aria-hidden="true"
                    className="col"
                    style={width}
                  />
                );
              }

              const anchorNumber = numbers.get(col.parent);
              const head = [
                `gen ${col.generation}`,
                anchorNumber ? `edits of ${anchorNumber}` : 'first prompts',
                isSelectedColumn ? 'where you are' : null,
              ].filter(Boolean).join(' · ');

              // One card per column takes the tab stop: the frame on the path,
              // or the first of the column where the path does not reach it.
              // Both follow the selection, so an arrow key moves the stop by
              // moving the selection and nothing here has to touch `tabIndex`.
              const stop = col.items.find((id) => onPath.has(id)) ?? col.items[0];

              return (
                <section
                  key={col.distance}
                  className={`col col-${col.width}`}
                  style={width}
                >
                  {isSelectedColumn ? (
                    /* The quick move rides in the head of the selected column,
                       issue #21. It is a row that already exists, so the
                       control costs the tree no height — issue #23 says the
                       band above the columns already takes a third of the
                       first screen, and a new row there would make the thing
                       this fixes worse.
                       The head keeps its own `h2` and its id, so the list
                       below is still named by the generation alone. A button
                       inside the heading would put "newest" in the name of
                       every list in this column. */
                    <div className="col-head head-row">
                      <h2 id={headId} className="head-text">{head}</h2>
                      <button
                        type="button"
                        onClick={toNewest}
                        /* The control answers its own key as well. No card is
                           an ancestor of this button — the head is a sibling
                           of the list — so the card handler never sees a press
                           made here, and `End` would scroll the column to its
                           end under a control that says it does the opposite.
                           `aria-keyshortcuts` announces the key at the moment
                           the focus lands here, so the key has to be true
                           here. */
                        onKeyDown={(event) => {
                          if (event.key !== NEWEST_KEY) return;
                          event.preventDefault();
                          toNewest();
                        }}
                        /* `aria-disabled` and never `disabled`, slice 9. A
                           disabled button leaves the tab order, so a keyboard
                           visitor would meet a control that is there on one
                           frame and gone on the next. The callback refuses the
                           move instead. */
                        aria-disabled={jump === null || undefined}
                        aria-describedby={jump === null ? NEWEST_HERE : undefined}
                        /* The drawn words are "last made", which is not a
                           sentence. The name says the whole move and contains
                           them, so the label is in the name and the
                           `label-content-name-mismatch` audit stays quiet. The
                           key is a property of the control and not part of its
                           name.

                           It read "newest" until 2026-08-24. Panos pressed it
                           on the live site expecting the far right of the sheet
                           and reached a root, because the target is the last
                           row in creation order and a new root is newer than
                           every edit before it. The target is right and the
                           word was ambiguous: this control answers "take me
                           back to what I just made". "Take me to the far right"
                           is a second need and it belongs to the map, issue #7.
                           See issue #31 for the whole reasoning. */
                        aria-label="Go to the last made frame"
                        aria-keyshortcuts="End"
                        className="to-newest"
                      >
                        last made
                      </button>
                      {jump === null ? (
                        /* The reason the control is shut, visible and named by
                           it — the composer idiom. The id is fixed, and only
                           one column is ever the selected one. */
                        <p id={NEWEST_HERE} className="head-note">you are on it</p>
                      ) : (
                        /* The key, for the visitor who can see it. It is
                           hidden from the name so that the drawn text of the
                           button stays a substring of it. */
                        <span className="head-key" aria-hidden="true">End</span>
                      )}
                    </div>
                  ) : (
                    <h2 className="col-head" id={headId}>{head}</h2>
                  )}

                  {col.items.length === 0 ? (
                    <div className="held">
                      <p>no edits yet</p>
                      <p className="held-sub">
                        The slot is held, so the browser does not jump when you
                        pick a frame that has none.
                      </p>
                    </div>
                  ) : (
                    <div className="col-list" role="list" aria-labelledby={headId}>
                      {col.items.map((id) => {
                        const node = byId.get(id);
                        if (!node) return null;
                        const number = numbers.get(id) ?? '000';
                        const isSelected = id === selectedId;
                        // Every card gets a listitem of its own, so the list
                        // holds no child that is not a listitem. The selected
                        // one holds the block as well, which is what keeps the
                        // form out of the card. Only that one is named, and
                        // the name says the item carries two things — on
                        // screen the position says it, and a screen reader
                        // gets no position.
                        return (
                          <div
                            key={id}
                            role="listitem"
                            aria-label={
                              isSelected
                                ? `Frame ${number} and the composer for it`
                                : undefined
                            }
                            className={isSelected ? 'item sel-group' : 'item'}
                          >
                            <FrameTile
                              node={node}
                              number={number}
                              clock={clocks[id] ?? null}
                              edits={editCount(t, id)}
                              tier={tier}
                              selected={isSelected}
                              onPath={onPath.has(id)}
                              tabIndex={id === stop ? 0 : -1}
                              onSelect={select}
                              onMove={move}
                              onNewest={toNewest}
                              cardRef={isSelected ? selectedCard : undefined}
                            />
                            {isSelected && (
                              <SelectedBlock
                                node={node}
                                prompt={prompt}
                                onPrompt={onTyped}
                                onCreated={created}
                                fieldRef={promptField}
                                blockRef={selectedBlock}
                                reason={demo ? DEMO_REASON : null}
                                onLeave={demo ? () => leave('demo') : null}
                                onEscape={backToCard}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* The whole-tree map, issue #7. It is fixed in the bottom-right corner,
          so it costs the columns no height and no width — issue #23 won 90.5px
          of first-tile offset and this must not move it.

          It is drawn from two frames up. One frame is a map of itself: it would
          open on one dot and select the frame the visitor is already on. The
          rule is `mapShows` in src/lib/minimap.ts, so the panel and the tests
          read the same predicate. */}
      {read === 'ready' && view && selected && mapShows(rows.length) && (
        <Minimap
          t={t}
          numbers={numbers}
          path={view.path}
          selectedId={selected.id}
          onPick={fromMap}
          blockRef={selectedBlock}
          stripRef={stripWrap}
        />
      )}
    </main>
  );
}
