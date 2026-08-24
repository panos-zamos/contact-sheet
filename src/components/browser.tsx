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

/* Five columns, one generation in each. The geometry and the window rule are
   src/lib/miller.ts. See design/handoff.md. */

const DEMO_REASON =
  'These need your own Black Forest Labs key. Add a key, and you get an empty sheet of your own.';

const NEWEST_HERE = 'cs-newest-here';

function acceptedWords({ credits, resumed }: Accepted): string {
  const waiting = resumed === 0
    ? ''
    : resumed === 1
      ? ' 1 frame was waiting for a key and now polls again.'
      : ` ${resumed} frames were waiting for a key and now poll again.`;
  return `Key accepted. ${formatCredits(credits)} credits, about ${formatSpend(credits)}.${waiting}`;
}

/** THIS BLOCK IS NEVER A CHILD OF THE CARD: a form inside a widget role is the
 *  axe `nested-interactive` failure. Both are children of one `listitem`. */
function SelectedBlock({
  node, prompt, onPrompt, onCreated, fieldRef, blockRef, reason, onLeave, onEscape,
}: {
  node: NodeRow;
  prompt: string;
  onPrompt: (value: string) => void;
  onCreated: (row: NodeRow) => void;
  fieldRef: RefObject<HTMLInputElement | null>;
  blockRef: RefObject<HTMLDivElement | null>;
  reason: string | null;
  onLeave: (() => void) | null;
  onEscape: () => void;
}) {
  const rewritten = node.effective_prompt && node.effective_prompt !== node.prompt;

  // Never on the card, which is a `role="button"`: same failure.
  const view = frameView(node.status, !!node.image_id);
  const held = heldState(view.kind);

  return (
    <div className="sel-block" ref={blockRef}>
      <div className="prompt-row">
        <p className="prompt">{node.effective_prompt ?? node.prompt}</p>
      </div>
      {rewritten && <p className="behind">You asked for: {node.prompt}</p>}

      {held && (
        <div className="held-note">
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

/** It says nothing about a selection: a card announces its own name on focus,
 *  so a region would double every arrow key. */
function RunningClock({ number, clock }: { number: string; clock: Clock | null }) {
  const ticked = useElapsed(clock?.startedAt ?? null, true, ANNOUNCE_MS);
  const step = announceStep(ticked > 0 ? ticked : (clock?.seedMs ?? 0));
  if (step === 0) return null;
  return <p>{`Frame ${number} is still working. ${spokenElapsed(step)}.`}</p>;
}

export function Browser() {
  const { nodes, hasKey, read, retry, clocks, outOfTouch, put } = useFrames();
  const [chosen, setChosen] = useState<string | null>(null);

  // Read here and removed in an effect: React can run a render twice, and a
  // read that removed would find nothing the second time.
  const [trip] = useState<Handoff>(() => readTrip(sessionStore()));

  useEffect(() => {
    endTrip(sessionStore());
  }, []);

  const [drafts, setDrafts] = useState<Drafts>(trip.drafts);

  const own = useMemo(() => nodes ?? [], [nodes]);

  const demo = read === 'ready' && own.length === 0 && !hasKey;

  const rows = useMemo(() => (demo ? DEMO_NODES : own), [demo, own]);

  const lapse = keyLapse(read, own.length, hasKey);

  const t = useMemo(
    () => tree(Object.fromEntries(rows.map((n) => [n.id, n.parent_id]))),
    [rows],
  );

  const numbers = useMemo(
    () => new Map(rows.map((n, index) => [n.id, frameNumber(index)])),
    [rows],
  );
  const byId = useMemo(() => new Map(rows.map((n) => [n.id, n])), [rows]);

  const newest = newestFrame(rows);
  const fallback = demo ? DEMO_START : newest;
  const selectedId = chosen !== null && byId.has(chosen) ? chosen : fallback;

  const fieldKey = draftKey(selectedId);
  const prompt = draftOf(drafts, fieldKey);

  const onTyped = useCallback(
    (value: string) => setDrafts((held) => writeDraft(held, fieldKey, value)),
    [fieldKey],
  );

  const leave = useCallback((from: Departure) => {
    stash(sessionStore(), departure(from, fieldKey, drafts));
  }, [drafts, fieldKey]);

  const arrival = useRef<'field' | 'row' | null>(
    trip.accepted ? 'field' : trip.from !== null ? 'row' : null,
  );
  const rowLink = useRef<HTMLAnchorElement | null>(null);

  const wantsField = useRef(false);
  const wantsCard = useRef(false);

  const created = useCallback((row: NodeRow) => {
    put(row);
    setChosen(row.id);
    // The field is `readOnly` while the request runs and never `disabled`:
    // `disabled` drops the focus to the body.
    wantsField.current = true;
  }, [put]);

  const view = useMemo(
    () => (selectedId ? columns(t, selectedId) : null),
    [t, selectedId],
  );
  const onPath = useMemo(() => new Set(view?.path ?? []), [view]);

  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  const selectedCard = useRef<HTMLDivElement | null>(null);
  const stripWrap = useRef<HTMLDivElement | null>(null);
  const selectedBlock = useRef<HTMLDivElement | null>(null);
  const promptField = useRef<HTMLInputElement | null>(null);

  // A click moves the focus to the field and an arrow must not: a focused
  // field swallows arrow keys. A synthesised click carries `detail` 0.
  const select = useCallback((id: string, toField: boolean) => {
    if (!toField) {
      if (id !== selectedId) wantsCard.current = true;
      setChosen(id);
      return;
    }
    if (id === selectedId) {
      promptField.current?.focus({ preventScroll: true });
      return;
    }
    wantsField.current = true;
    setChosen(id);
  }, [selectedId]);

  const backToCard = useCallback(() => {
    selectedCard.current?.focus({ preventScroll: true });
  }, []);

  // Through `select` and never a `focus()` of its own: the tab stop is derived
  // from the selection, so a direct focus would leave it behind.
  const move = useCallback((id: string, dir: Direction) => {
    const next = neighbour(t, id, dir);
    if (next === null || !byId.has(next)) return;
    select(next, false);
  }, [byId, select, t]);

  const jump = quickTarget(newest, selectedId);
  const toNewest = useCallback(() => {
    if (jump === null) return;
    select(jump, false);
  }, [jump, select]);

  // Pressing the dot of the current selection changes no state, so no effect
  // runs and the focus would fall to the body with the map that held it.
  const fromMap = useCallback((id: string) => {
    if (id === selectedId) {
      selectedCard.current?.focus({ preventScroll: true });
      return;
    }
    select(id, false);
  }, [select, selectedId]);

  useEffect(() => {
    // The block sits about 150px under a 544px tile, so the card alone can
    // leave the form below the fold.
    selectedCard.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    selectedBlock.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (wantsField.current) {
      wantsField.current = false;
      promptField.current?.focus({ preventScroll: true });
    } else if (wantsCard.current) {
      wantsCard.current = false;
      selectedCard.current?.focus({ preventScroll: true });
    }
  }, [selectedId]);

  useEffect(() => {
    if (read !== 'ready') return;
    const want = arrival.current;
    if (!want) return;
    arrival.current = null;
    const target = want === 'field' ? promptField.current : rowLink.current;
    target?.focus({ preventScroll: true });
  }, [read]);

  // A card's name is read on focus only and a running card is not focused, so
  // this is the one announcement the browser makes on its own.
  const [stopped, setStopped] = useState('');
  const wasRunning = useRef<Map<string, NodeStatus> | null>(null);

  useEffect(() => {
    const before = wasRunning.current;
    wasRunning.current = new Map(rows.map((n) => [n.id, n.status]));
    if (!before) return;
    for (const n of rows) {
      const was = before.get(n.id);
      if (was === undefined || TERMINAL.has(was) || !TERMINAL.has(n.status)) continue;
      const view = frameView(n.status, !!n.image_id);
      setStopped(`Frame ${numbers.get(n.id) ?? '000'} stopped. ${view.label}.`);
    }
  }, [numbers, rows]);

  const selectedView = selected ? frameView(selected.status, !!selected.image_id) : null;

  return (
    <main className="flex h-dvh flex-col">
      <header className="flex-none border-b border-line px-8">
        {/* The page carries no name on screen, so the column heads would be
            level two under no level one. */}
        <h1 className="sr-only">Contact Sheet</h1>

        {read === 'ready' && (
          <KeyRow
            held={hasKey}
            lapse={lapse}
            demoFrames={rows.length}
            accepted={hasKey ? trip.accepted : null}
            onLeave={leave}
            linkRef={rowLink}
          />
        )}

        {/* Mounted once for the life of the page. A live region that arrives
            with words already in it announces nothing in some readers. */}
        <div role="status" aria-live="polite" className="sr-only">
          {selected && selectedView?.running && (
            <RunningClock
              number={numbers.get(selected.id) ?? '000'}
              clock={clocks[selected.id] ?? null}
            />
          )}
          {stopped && <p>{stopped}</p>}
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

              // `--col-w` and not `width`: the column keeps an 8px gutter each
              // side so its own scroll clip does not cut the focus ring.
              const width = { '--col-w': `${col.width}px` } as CSSProperties;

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

              const stop = col.items.find((id) => onPath.has(id)) ?? col.items[0];

              return (
                <section
                  key={col.distance}
                  className={`col col-${col.width}`}
                  style={width}
                >
                  {isSelectedColumn ? (
                    <div className="col-head head-row">
                      <h2 id={headId} className="head-text">{head}</h2>
                      <button
                        type="button"
                        onClick={toNewest}
                        /* The head is a sibling of the list, so no card
                           handler sees a press made here. */
                        onKeyDown={(event) => {
                          if (event.key !== NEWEST_KEY) return;
                          event.preventDefault();
                          toNewest();
                        }}
                        /* `aria-disabled` and never `disabled`: a disabled
                           button leaves the tab order. */
                        aria-disabled={jump === null || undefined}
                        aria-describedby={jump === null ? NEWEST_HERE : undefined}
                        /* The name contains the drawn words, so the
                           `label-content-name-mismatch` audit stays quiet. */
                        aria-label="Go to the last made frame"
                        aria-keyshortcuts="End"
                        className="to-newest"
                      >
                        last made
                      </button>
                      {jump === null ? (
                        <p id={NEWEST_HERE} className="head-note">you are on it</p>
                      ) : (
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
                        // Every card gets a listitem. The selected one holds
                        // the block too, keeping the form out of the card.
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
