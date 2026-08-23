'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Composer } from '@/components/composer';
import { FrameTile, type Tier } from '@/components/frame-tile';
import { KeyPanel } from '@/components/key-panel';
import { frameNumber } from '@/lib/frame-view';
import { columns, editCount, tree } from '@/lib/miller';
import { useFrames } from '@/lib/use-frames';
import type { NodeRow } from '@/lib/node';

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
*/

/** The prompt and the composer, directly under the selection.

    The block is not inside the listbox. An option holds a picture and its
    words, and a form inside one is unreachable to a screen reader that has
    entered the list. It sits under the column instead and stays on screen
    while the column scrolls, so it is still the selection's own composer and
    never a bar of its own. */
function SelectedBlock({ node, onCreated }: { node: NodeRow; onCreated: (row: NodeRow) => void }) {
  const rewritten = node.effective_prompt && node.effective_prompt !== node.prompt;
  return (
    <div className="sel-block" role="group" aria-label="The selected frame">
      <div className="prompt-row">
        <p className="prompt">{node.effective_prompt ?? node.prompt}</p>
      </div>
      {rewritten && <p className="behind">You asked for: {node.prompt}</p>}
      <Composer onCreated={onCreated} />
    </div>
  );
}

export function Browser() {
  const { nodes, hasKey, read, retry, clocks, outOfTouch, put, keyAccepted } = useFrames();
  /** Null until the visitor picks one. See `selectedId` below. */
  const [chosen, setChosen] = useState<string | null>(null);

  const rows = useMemo(() => nodes ?? [], [nodes]);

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
  const newest = rows.length ? rows[rows.length - 1].id : null;
  const selectedId = chosen !== null && byId.has(chosen) ? chosen : newest;

  const created = useCallback((row: NodeRow) => {
    put(row);
    // The frame the visitor just asked for becomes the selection, so it is on
    // screen while it counts.
    setChosen(row.id);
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
  useEffect(() => {
    selectedCard.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);

  return (
    <main className="flex h-dvh flex-col">
      <header className="flex-none border-b border-line px-8">
        {/* The panel mounts only once the read has answered. It seeds its
            phase from `held` at mount and never asks again, so a guess here
            would stand for the life of the page. */}
        {read === 'ready' && <KeyPanel held={hasKey} onAccepted={keyAccepted} />}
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

      {read === 'ready' && rows.length === 0 && (
        <div className="flex flex-1 items-start justify-center px-8 py-12">
          <div className="flex w-full max-w-[544px] flex-col gap-4">
            <h2 className="font-mono text-[9px] tracking-[0.1em] text-faint uppercase">
              No frames yet
            </h2>
            <p className="text-xs leading-relaxed text-faint">
              Type a prompt and press Generate. The frame appears here before
              the model knows about it, and it counts up until the image is on
              disk. Every frame you make from it becomes a column of its own.
            </p>
            <Composer onCreated={created} />
          </div>
        </div>
      )}

      {read === 'ready' && view && selected && (
        <div className="strip-wrap min-h-0 flex-1">
          <div className="strip">
            {view.columns.map((col) => {
              const tier = col.width as Tier;
              const headId = `cs-col-${col.distance}`;
              const isSelectedColumn = col.distance === 0;

              // A held older slot lists no generation and names no anchor. It
              // is a spacer and nothing else, so it carries no words for a
              // screen reader to read.
              if (col.parent === null) {
                return (
                  <div
                    key={col.distance}
                    aria-hidden="true"
                    className="col"
                    style={{ width: col.width }}
                  />
                );
              }

              const anchorNumber = numbers.get(col.parent);
              const head = [
                `gen ${col.generation}`,
                anchorNumber ? `edits of ${anchorNumber}` : 'first prompts',
                isSelectedColumn ? 'where you are' : null,
              ].filter(Boolean).join(' · ');

              // One option per column takes the tab stop. Slice 9 makes the
              // arrows move it.
              const stop = col.items.find((id) => onPath.has(id)) ?? col.items[0];

              return (
                <section
                  key={col.distance}
                  className={`col col-${col.width}`}
                  style={{ width: col.width }}
                >
                  <h2 className="col-head" id={headId}>{head}</h2>

                  {col.items.length === 0 ? (
                    <div className="held">
                      <p>no edits yet</p>
                      <p className="held-sub">
                        The slot is held, so the browser does not jump when you
                        pick a frame that has none.
                      </p>
                    </div>
                  ) : (
                    <div className="col-list" role="listbox" aria-labelledby={headId}>
                      {col.items.map((id) => {
                        const node = byId.get(id);
                        if (!node) return null;
                        return (
                          <FrameTile
                            key={id}
                            node={node}
                            number={numbers.get(id) ?? '000'}
                            clock={clocks[id] ?? null}
                            edits={editCount(t, id)}
                            tier={tier}
                            selected={id === selectedId}
                            onPath={onPath.has(id)}
                            tabIndex={id === stop ? 0 : -1}
                            onSelect={setChosen}
                            cardRef={id === selectedId ? selectedCard : undefined}
                          />
                        );
                      })}
                    </div>
                  )}

                  {isSelectedColumn && <SelectedBlock node={selected} onCreated={created} />}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
