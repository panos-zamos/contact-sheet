'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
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

/** The prompt and the composer, directly under the selected card.

    The block is not a child of the `role="option"` element. A form inside a
    widget role is the axe `nested-interactive` failure that gate 8 reads, and
    a screen reader that has entered the list cannot reach it. The card and
    the block share a `role="group"` instead, which is a legal child of a
    listbox and takes arbitrary content. The block stays after the option, so
    the DOM order, the drawn order and the focus order all agree.

    See issue #5, the five placement notes. */
function SelectedBlock({
  node, prompt, onPrompt, onCreated, fieldRef, blockRef,
}: {
  node: NodeRow;
  prompt: string;
  onPrompt: (value: string) => void;
  onCreated: (row: NodeRow) => void;
  fieldRef: RefObject<HTMLInputElement | null>;
  blockRef: RefObject<HTMLDivElement | null>;
}) {
  const rewritten = node.effective_prompt && node.effective_prompt !== node.prompt;
  return (
    <div className="sel-block" ref={blockRef}>
      <div className="prompt-row">
        <p className="prompt">{node.effective_prompt ?? node.prompt}</p>
      </div>
      {rewritten && <p className="behind">You asked for: {node.prompt}</p>}
      <Composer
        prompt={prompt}
        onPrompt={onPrompt}
        onCreated={onCreated}
        selected={node}
        fieldRef={fieldRef}
      />
    </div>
  );
}

export function Browser() {
  const { nodes, hasKey, read, retry, clocks, outOfTouch, put, keyAccepted } = useFrames();
  /** Null until the visitor picks one. See `selectedId` below. */
  const [chosen, setChosen] = useState<string | null>(null);

  // The typed prompt lives here and not in the composer. The block sits under
  // the selected card now, so it remounts every time the selection moves, and
  // a string held in the composer would be lost on every click. Decision 2 of
  // issue #5 exists because re-typing is the expensive thing, and decision 3
  // sends the focus into this field on a click — a field that emptied itself
  // there would break both rules at once. The empty-sheet composer reads the
  // same string, so a prompt typed before the first frame survives it.
  const [prompt, setPrompt] = useState('');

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
  const selectedBlock = useRef<HTMLDivElement | null>(null);
  const promptField = useRef<HTMLInputElement | null>(null);
  /** Set by a pointer click and read once by the effect below. */
  const wantsField = useRef(false);

  // Decision 3 of issue #5: a click on a frame moves the focus to the prompt
  // field. Pointer only. Keyboard selection must not move the focus, because
  // slice 9 makes the arrows walk the column and a focused text field would
  // swallow them. A `div` fires no click for Enter or space, and a click that
  // a screen reader synthesises carries `detail` 0, so the pointer test is the
  // count of clicks and not the key handler.
  const select = useCallback((id: string, pointer: boolean) => {
    if (!pointer) {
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

  useEffect(() => {
    // The card first, then the block. The block is about 150px under a 544px
    // tile, so `nearest` on the card alone can leave the form below the fold.
    // The block runs last and wins where the two disagree, and the card scroll
    // still fixes the case where the selection is far above the fold.
    selectedCard.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    selectedBlock.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (wantsField.current) {
      wantsField.current = false;
      // The scroll above already put the block where it belongs, so the focus
      // must not move the column again.
      promptField.current?.focus({ preventScroll: true });
    }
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
            <Composer prompt={prompt} onPrompt={setPrompt} onCreated={created} />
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
                        const number = numbers.get(id) ?? '000';
                        const isSelected = id === selectedId;
                        const tile = (
                          <FrameTile
                            key={id}
                            node={node}
                            number={number}
                            clock={clocks[id] ?? null}
                            edits={editCount(t, id)}
                            tier={tier}
                            selected={isSelected}
                            onPath={onPath.has(id)}
                            tabIndex={id === stop ? 0 : -1}
                            onSelect={select}
                            cardRef={isSelected ? selectedCard : undefined}
                          />
                        );
                        if (!isSelected) return tile;
                        // The group holds the option and the block, which is
                        // what keeps the form out of the option. The name
                        // carries the frame number, because the drawn position
                        // says which frame this acts on and a screen reader
                        // gets no position cue.
                        return (
                          <div
                            key={id}
                            role="group"
                            aria-label={`Frame ${number} and the composer for it`}
                            className="sel-group"
                          >
                            {tile}
                            <SelectedBlock
                              node={node}
                              prompt={prompt}
                              onPrompt={setPrompt}
                              onCreated={created}
                              fieldRef={promptField}
                              blockRef={selectedBlock}
                            />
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
    </main>
  );
}
