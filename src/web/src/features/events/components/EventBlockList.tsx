import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  GripVertical,
  Pencil,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { FacePreview } from '../../../components/pickers/FacePicker';
import { useI18n } from '../../../i18n/I18nContext';
import { CATEGORY_META, getCommandDef } from '../catalog';
import { cloneBlockWithNewUids } from '../converter';
import { createDefaultBlock } from '../defaults';
import { formatBlockSummary } from '../summary';
import type { EventBlock, EventReferenceData } from '../types';
import { BlockEditModal } from './BlockEditModal';
import { CommandPickerModal } from './CommandPickerModal';

const NO_PARAM_CODES = new Set([112, 113, 115, 206, 214, 217, 221, 222, 243, 244, 251, 340, 351, 352, 353, 354]);
const MAX_BLOCK_UNDO = 40;

// Shared module-level clipboard so event blocks can be copied/pasted across events, pages & common events.
let sharedBlockClipboard: EventBlock | null = null;
const clipboardListeners = new Set<(blk: EventBlock | null) => void>();

function setSharedClipboard(blk: EventBlock | null) {
  sharedBlockClipboard = blk ? cloneBlockWithNewUids(blk) : null;
  for (const fn of clipboardListeners) fn(sharedBlockClipboard);
}

function useBlockClipboard() {
  const [clip, setClip] = useState<EventBlock | null>(sharedBlockClipboard);
  useEffect(() => {
    clipboardListeners.add(setClip);
    return () => {
      clipboardListeners.delete(setClip);
    };
  }, []);
  return clip;
}

type BranchPath =
  | { kind: 'root' }
  | { kind: 'then'; uid: string }
  | { kind: 'else'; uid: string }
  | { kind: 'body'; uid: string }
  | { kind: 'choice'; uid: string; choiceIdx: number }
  | { kind: 'cancel'; uid: string }
  | { kind: 'win'; uid: string }
  | { kind: 'escape'; uid: string }
  | { kind: 'lose'; uid: string };

export function EventBlockList({
  blocks,
  refs,
  canEdit,
  onChange,
}: {
  blocks: EventBlock[];
  refs: EventReferenceData;
  canEdit: boolean;
  onChange: (next: EventBlock[]) => void;
}) {
  const { t, locale } = useI18n();
  const clipboard = useBlockClipboard();
  const [pickerTarget, setPickerTarget] = useState<BranchPath | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [pendingCreate, setPendingCreate] = useState<{ target: BranchPath; block: EventBlock } | null>(null);
  const [draggedUid, setDraggedUid] = useState<string | null>(null);
  const [dropZoneKey, setDropZoneKey] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<EventBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<EventBlock[][]>([]);

  const commitChange = (next: EventBlock[]) => {
    setUndoStack((prev) => {
      const copy = [...prev, blocks];
      if (copy.length > MAX_BLOCK_UNDO) copy.shift();
      return copy;
    });
    setRedoStack([]);
    onChange(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, blocks]);
    onChange(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, blocks]);
    onChange(next);
  };

  const editingBlock = editingUid ? findBlock(blocks, editingUid) : null;

  const insertIntoBranch = (target: BranchPath, block: EventBlock, index?: number) => {
    commitChange(updateBranch(blocks, target, (list) => {
      const next = [...list];
      if (index === undefined || index >= next.length) next.push(block);
      else next.splice(Math.max(0, index), 0, block);
      return next;
    }));
  };

  const handleDropOn = (target: BranchPath, targetIndex?: number) => {
    setDropZoneKey(null);
    if (!draggedUid || !canEdit) return;
    const dragged = findBlock(blocks, draggedUid);
    if (!dragged) {
      setDraggedUid(null);
      return;
    }
    // Cycle guard: cannot drop a container inside itself or any of its descendants
    if (target.kind !== 'root' && (target.uid === draggedUid || containsUid(dragged, target.uid))) {
      setDraggedUid(null);
      return;
    }

    const removed = removeBlockByUid(blocks, draggedUid);
    if (!removed.removed) {
      setDraggedUid(null);
      return;
    }

    const updated = updateBranch(removed.tree, target, (list) => {
      const next = [...list];
      if (targetIndex === undefined || targetIndex > next.length) next.push(removed.removed!);
      else next.splice(Math.max(0, targetIndex), 0, removed.removed!);
      return next;
    });
    commitChange(updated);
    setDraggedUid(null);
  };

  const renderList = (list: EventBlock[], path: BranchPath, depth: number) => {
    const endZoneKey = `${pathKey(path)}:end`;

    return (
      <div className="space-y-1.5">
        {list.map((blk, idx) => {
          const def = getCommandDef(blk.code);
          const meta = CATEGORY_META[def.category];
          const zoneKey = `${pathKey(path)}:${idx}`;
          const isDropBefore = dropZoneKey === zoneKey;
          const isFaceText = blk.code === 101 && Boolean(blk.parameters?.[0]);

          return (
            <div key={blk.uid}>
              {canEdit && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (draggedUid) setDropZoneKey(zoneKey);
                  }}
                  onDragLeave={() => {
                    if (dropZoneKey === zoneKey) setDropZoneKey(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropOn(path, idx);
                  }}
                  className={`h-1.5 rounded-full transition ${
                    isDropBefore ? 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]' : 'bg-transparent'
                  }`}
                />
              )}

              <div
                draggable={canEdit}
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDraggedUid(blk.uid);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', blk.uid);
                }}
                onDragEnd={() => {
                  setDraggedUid(null);
                  setDropZoneKey(null);
                }}
                className={`rounded-lg border border-l-4 border-slate-800 bg-slate-900/90 transition ${meta.border} ${
                  draggedUid === blk.uid ? 'opacity-40' : ''
                }`}
              >
                <div
                  onDoubleClick={() => setEditingUid(blk.uid)}
                  className="flex items-center gap-2 px-2.5 py-2 text-xs"
                >
                  {canEdit && (
                    <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-600 hover:text-slate-300 active:cursor-grabbing" />
                  )}

                  {isFaceText && (
                    <FacePreview
                      projectId={refs.projectId}
                      faceName={String(blk.parameters[0])}
                      faceIndex={Number(blk.parameters[1] ?? 0)}
                      size={28}
                      className="rounded"
                    />
                  )}

                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                  >
                    {def[locale]}
                  </span>

                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-300">
                    {def.implemented
                      ? formatBlockSummary(blk, refs, locale)
                      : `${t('events.notImplementedBadge')} (${blk.code})`}
                  </span>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title={t('app.edit')}
                      onClick={() => setEditingUid(blk.uid)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            commitChange(
                              updateBranch(blocks, path, (arr) => {
                                const c = [...arr];
                                [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]];
                                return c;
                              }),
                            )
                          }
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === list.length - 1}
                          onClick={() =>
                            commitChange(
                              updateBranch(blocks, path, (arr) => {
                                const c = [...arr];
                                [c[idx], c[idx + 1]] = [c[idx + 1], c[idx]];
                                return c;
                              }),
                            )
                          }
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={t('events.copyBlock')}
                          onClick={() => setSharedClipboard(blk)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-sky-300"
                        >
                          <ClipboardCopy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={t('db.actionDuplicate')}
                          onClick={() =>
                            insertIntoBranch(path, cloneBlockWithNewUids(blk), idx + 1)
                          }
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={t('app.delete')}
                          onClick={() =>
                            commitChange(
                              updateBranch(blocks, path, (arr) => arr.filter((x) => x.uid !== blk.uid)),
                            )
                          }
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Nested container: 111 Conditional Branch */}
                {blk.code === 111 && (
                  <div className="space-y-2 border-t border-slate-800/80 bg-slate-950/50 p-2.5 pl-4">
                    <div>
                      <div className="mb-1 text-[10px] font-semibold tracking-wider text-amber-400/90 uppercase">
                        {t('events.branchThen')}
                      </div>
                      {renderList(blk.thenBlocks ?? [], { kind: 'then', uid: blk.uid }, depth + 1)}
                    </div>
                    {blk.hasElse && (
                      <div className="border-t border-slate-800/70 pt-2">
                        <div className="mb-1 text-[10px] font-semibold tracking-wider text-amber-300/70 uppercase">
                          {t('events.branchElse')}
                        </div>
                        {renderList(blk.elseBlocks ?? [], { kind: 'else', uid: blk.uid }, depth + 1)}
                      </div>
                    )}
                  </div>
                )}

                {/* Nested container: 102 Show Choices */}
                {blk.code === 102 && (
                  <div className="space-y-2 border-t border-slate-800/80 bg-slate-950/50 p-2.5 pl-4">
                    {(blk.choiceBranches ?? []).map((br) => (
                      <div key={br.index} className="rounded-lg border border-slate-800/70 bg-slate-900/40 p-2">
                        <div className="mb-1 text-[10px] font-semibold text-sky-300">
                          {t('events.branchWhen', { label: br.label || `#${br.index + 1}` })}
                        </div>
                        {renderList(
                          br.blocks ?? [],
                          { kind: 'choice', uid: blk.uid, choiceIdx: br.index },
                          depth + 1,
                        )}
                      </div>
                    ))}
                    {blk.hasCancelBranch && (
                      <div className="rounded-lg border border-slate-800/70 bg-slate-900/40 p-2">
                        <div className="mb-1 text-[10px] font-semibold text-sky-200/70">
                          {t('events.branchCancel')}
                        </div>
                        {renderList(
                          blk.cancelBlocks ?? [],
                          { kind: 'cancel', uid: blk.uid },
                          depth + 1,
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Nested container: 112 Loop */}
                {blk.code === 112 && (
                  <div className="border-t border-slate-800/80 bg-slate-950/50 p-2.5 pl-4">
                    <div className="mb-1 text-[10px] font-semibold tracking-wider text-amber-400/90 uppercase">
                      {t('events.branchLoop')}
                    </div>
                    {renderList(blk.bodyBlocks ?? [], { kind: 'body', uid: blk.uid }, depth + 1)}
                  </div>
                )}

                {/* Nested container: 301 Battle Processing (601 Win / 602 Escape / 603 Lose) */}
                {blk.code === 301 && blk.hasBattleBranches && (
                  <div className="space-y-2 border-t border-slate-800/80 bg-slate-950/50 p-2.5 pl-4">
                    <div className="rounded-lg border border-emerald-500/20 bg-slate-900/40 p-2">
                      <div className="mb-1 text-[10px] font-semibold tracking-wider text-emerald-400 uppercase">
                        {t('events.branchWin')}
                      </div>
                      {renderList(blk.winBlocks ?? [], { kind: 'win', uid: blk.uid }, depth + 1)}
                    </div>
                    {Boolean(blk.parameters?.[2]) && (
                      <div className="rounded-lg border border-amber-500/20 bg-slate-900/40 p-2">
                        <div className="mb-1 text-[10px] font-semibold tracking-wider text-amber-400 uppercase">
                          {t('events.branchEscape')}
                        </div>
                        {renderList(blk.escapeBlocks ?? [], { kind: 'escape', uid: blk.uid }, depth + 1)}
                      </div>
                    )}
                    {Boolean(blk.parameters?.[3]) && (
                      <div className="rounded-lg border border-rose-500/20 bg-slate-900/40 p-2">
                        <div className="mb-1 text-[10px] font-semibold tracking-wider text-rose-400 uppercase">
                          {t('events.branchLose')}
                        </div>
                        {renderList(blk.loseBlocks ?? [], { kind: 'lose', uid: blk.uid }, depth + 1)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {canEdit && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (draggedUid) setDropZoneKey(endZoneKey);
            }}
            onDragLeave={() => {
              if (dropZoneKey === endZoneKey) setDropZoneKey(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleDropOn(path, list.length);
            }}
            className={`pt-0.5 ${
              dropZoneKey === endZoneKey
                ? 'rounded-lg ring-2 ring-indigo-400/70'
                : ''
            }`}
          >
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setPickerTarget(path)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-dashed border-slate-700/80 bg-slate-950/40 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-indigo-500 hover:bg-indigo-500/5 hover:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('events.addBlock')}
              </button>
              {clipboard && (
                <button
                  type="button"
                  onClick={() => insertIntoBranch(path, cloneBlockWithNewUids(clipboard))}
                  title={`${t('events.pasteBlock')} (${getCommandDef(clipboard.code)[locale]})`}
                  className="inline-flex items-center gap-1 rounded-lg border border-dashed border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  {t('events.pasteBlock')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      {canEdit && (undoStack.length > 0 || redoStack.length > 0 || clipboard) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-[11px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title={`Undo (${undoStack.length})`}
              className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
            >
              <Undo2 className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title={`Redo (${redoStack.length})`}
              className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
            >
              <Redo2 className="h-3 w-3" />
              Redo
            </button>
          </div>
          {clipboard && (
            <span className="truncate font-mono text-sky-300">
              {t('events.clipboardLabel')}: {getCommandDef(clipboard.code)[locale]} ({clipboard.code})
            </span>
          )}
        </div>
      )}
      {blocks.length === 0 && !canEdit ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-6 text-center text-xs text-slate-500">
          {t('events.noCommands')}
        </div>
      ) : (
        renderList(blocks, { kind: 'root' }, 0)
      )}

      {pickerTarget && (
        <CommandPickerModal
          onClose={() => setPickerTarget(null)}
          onSelect={(code) => {
            const target = pickerTarget;
            const blk = createDefaultBlock(code);
            setPickerTarget(null);
            if (NO_PARAM_CODES.has(code)) {
              insertIntoBranch(target, blk);
            } else {
              setPendingCreate({ target, block: blk });
            }
          }}
        />
      )}

      {pendingCreate && (
        <BlockEditModal
          block={pendingCreate.block}
          refs={refs}
          onClose={() => setPendingCreate(null)}
          onSave={(configured) => {
            insertIntoBranch(pendingCreate.target, configured);
            setPendingCreate(null);
          }}
        />
      )}

      {editingBlock && (
        <BlockEditModal
          block={editingBlock}
          refs={refs}
          onClose={() => setEditingUid(null)}
          onSave={(next) => {
            commitChange(replaceBlockByUid(blocks, next.uid, next));
            setEditingUid(null);
          }}
        />
      )}
    </div>
  );
}

function pathKey(p: BranchPath): string {
  if (p.kind === 'root') return 'root';
  if (p.kind === 'choice') return `${p.uid}:choice:${p.choiceIdx}`;
  return `${p.uid}:${p.kind}`;
}

function findBlock(list: EventBlock[], uid: string): EventBlock | null {
  for (const b of list) {
    if (b.uid === uid) return b;
    const nested =
      (b.thenBlocks && findBlock(b.thenBlocks, uid)) ||
      (b.elseBlocks && findBlock(b.elseBlocks, uid)) ||
      (b.bodyBlocks && findBlock(b.bodyBlocks, uid)) ||
      (b.cancelBlocks && findBlock(b.cancelBlocks, uid)) ||
      (b.winBlocks && findBlock(b.winBlocks, uid)) ||
      (b.escapeBlocks && findBlock(b.escapeBlocks, uid)) ||
      (b.loseBlocks && findBlock(b.loseBlocks, uid));
    if (nested) return nested;
    if (b.choiceBranches) {
      for (const br of b.choiceBranches) {
        const hit = findBlock(br.blocks, uid);
        if (hit) return hit;
      }
    }
  }
  return null;
}

function containsUid(root: EventBlock, uid: string): boolean {
  const check = (arr?: EventBlock[]) => (arr ? arr.some((b) => b.uid === uid || containsUid(b, uid)) : false);
  if (
    check(root.thenBlocks) ||
    check(root.elseBlocks) ||
    check(root.bodyBlocks) ||
    check(root.cancelBlocks) ||
    check(root.winBlocks) ||
    check(root.escapeBlocks) ||
    check(root.loseBlocks)
  ) {
    return true;
  }
  return Boolean(root.choiceBranches?.some((br) => check(br.blocks)));
}

function replaceBlockByUid(list: EventBlock[], uid: string, next: EventBlock): EventBlock[] {
  return list.map((b) => {
    if (b.uid === uid) return next;
    return {
      ...b,
      thenBlocks: b.thenBlocks ? replaceBlockByUid(b.thenBlocks, uid, next) : undefined,
      elseBlocks: b.elseBlocks ? replaceBlockByUid(b.elseBlocks, uid, next) : undefined,
      bodyBlocks: b.bodyBlocks ? replaceBlockByUid(b.bodyBlocks, uid, next) : undefined,
      cancelBlocks: b.cancelBlocks ? replaceBlockByUid(b.cancelBlocks, uid, next) : undefined,
      winBlocks: b.winBlocks ? replaceBlockByUid(b.winBlocks, uid, next) : undefined,
      escapeBlocks: b.escapeBlocks ? replaceBlockByUid(b.escapeBlocks, uid, next) : undefined,
      loseBlocks: b.loseBlocks ? replaceBlockByUid(b.loseBlocks, uid, next) : undefined,
      choiceBranches: b.choiceBranches?.map((br) => ({
        ...br,
        blocks: replaceBlockByUid(br.blocks, uid, next),
      })),
    };
  });
}

function removeBlockByUid(list: EventBlock[], uid: string): { tree: EventBlock[]; removed: EventBlock | null } {
  let removed: EventBlock | null = null;
  const walk = (arr: EventBlock[]): EventBlock[] => {
    const out: EventBlock[] = [];
    for (const b of arr) {
      if (b.uid === uid) {
        removed = b;
        continue;
      }
      out.push({
        ...b,
        thenBlocks: b.thenBlocks ? walk(b.thenBlocks) : undefined,
        elseBlocks: b.elseBlocks ? walk(b.elseBlocks) : undefined,
        bodyBlocks: b.bodyBlocks ? walk(b.bodyBlocks) : undefined,
        cancelBlocks: b.cancelBlocks ? walk(b.cancelBlocks) : undefined,
        winBlocks: b.winBlocks ? walk(b.winBlocks) : undefined,
        escapeBlocks: b.escapeBlocks ? walk(b.escapeBlocks) : undefined,
        loseBlocks: b.loseBlocks ? walk(b.loseBlocks) : undefined,
        choiceBranches: b.choiceBranches?.map((br) => ({
          ...br,
          blocks: walk(br.blocks),
        })),
      });
    }
    return out;
  };
  return { tree: walk(list), removed };
}

function updateBranch(
  tree: EventBlock[],
  target: BranchPath,
  fn: (list: EventBlock[]) => EventBlock[],
): EventBlock[] {
  if (target.kind === 'root') return fn(tree);
  return tree.map((b) => {
    if (b.uid === target.uid) {
      if (target.kind === 'then') return { ...b, thenBlocks: fn(b.thenBlocks ?? []) };
      if (target.kind === 'else') return { ...b, elseBlocks: fn(b.elseBlocks ?? []) };
      if (target.kind === 'body') return { ...b, bodyBlocks: fn(b.bodyBlocks ?? []) };
      if (target.kind === 'cancel') return { ...b, cancelBlocks: fn(b.cancelBlocks ?? []) };
      if (target.kind === 'win') return { ...b, winBlocks: fn(b.winBlocks ?? []) };
      if (target.kind === 'escape') return { ...b, escapeBlocks: fn(b.escapeBlocks ?? []) };
      if (target.kind === 'lose') return { ...b, loseBlocks: fn(b.loseBlocks ?? []) };
      if (target.kind === 'choice') {
        return {
          ...b,
          choiceBranches: (b.choiceBranches ?? []).map((br) =>
            br.index === target.choiceIdx ? { ...br, blocks: fn(br.blocks) } : br,
          ),
        };
      }
    }
    return {
      ...b,
      thenBlocks: b.thenBlocks ? updateBranch(b.thenBlocks, target, fn) : undefined,
      elseBlocks: b.elseBlocks ? updateBranch(b.elseBlocks, target, fn) : undefined,
      bodyBlocks: b.bodyBlocks ? updateBranch(b.bodyBlocks, target, fn) : undefined,
      cancelBlocks: b.cancelBlocks ? updateBranch(b.cancelBlocks, target, fn) : undefined,
      winBlocks: b.winBlocks ? updateBranch(b.winBlocks, target, fn) : undefined,
      escapeBlocks: b.escapeBlocks ? updateBranch(b.escapeBlocks, target, fn) : undefined,
      loseBlocks: b.loseBlocks ? updateBranch(b.loseBlocks, target, fn) : undefined,
      choiceBranches: b.choiceBranches?.map((br) => ({
        ...br,
        blocks: updateBranch(br.blocks, target, fn),
      })),
    };
  });
}
