import { useEffect, useRef } from 'react';
import { Copy, Edit3, Plus, Scissors, Trash2, Compass } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nContext';
import type { MVMapEvent } from '../../events/types';
import { mapContextMenuRegistry, type MapEditorMode } from '../pluginHooks';

export function MapContextMenu({
  x,
  y,
  projectId,
  mapId,
  tileX,
  tileY,
  mode,
  event,
  hasClipboard,
  canEdit,
  onClose,
  onNewEvent,
  onEditEvent,
  onCopyEvent,
  onCutEvent,
  onPasteEvent,
  onDeleteEvent,
  onSetStartPos,
}: {
  x: number;
  y: number;
  projectId: string;
  mapId: number;
  tileX: number;
  tileY: number;
  mode: MapEditorMode;
  event: MVMapEvent | null;
  hasClipboard: boolean;
  canEdit: boolean;
  onClose: () => void;
  onNewEvent: () => void;
  onEditEvent: () => void;
  onCopyEvent: () => void;
  onCutEvent: () => void;
  onPasteEvent: () => void;
  onDeleteEvent: () => void;
  onSetStartPos: (target: 'player' | 'boat' | 'ship' | 'airship') => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const pluginItems = mapContextMenuRegistry.collect({
    projectId,
    mapId,
    x: tileX,
    y: tileY,
    mode,
    event,
    canEdit,
  });

  const left = Math.min(x, window.innerWidth - 230);
  const top = Math.min(y, window.innerHeight - 320);

  return (
    <div
      ref={ref}
      style={{ left: Math.max(8, left), top: Math.max(8, top) }}
      className="fixed z-50 w-52 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 py-1 text-xs shadow-2xl"
    >
      <div className="border-b border-slate-800 px-3 py-1 font-mono text-[10px] text-slate-500">
        ({tileX}, {tileY}){event ? ` · ${event.name}` : ''}
      </div>

      {!event ? (
        <MenuBtn disabled={!canEdit} onClick={() => { onNewEvent(); onClose(); }}>
          <Plus className="h-3.5 w-3.5 text-indigo-400" />
          {t('events.newEvent')}
        </MenuBtn>
      ) : (
        <>
          <MenuBtn onClick={() => { onEditEvent(); onClose(); }}>
            <Edit3 className="h-3.5 w-3.5 text-indigo-400" />
            {t('app.edit')}
          </MenuBtn>
          <MenuBtn disabled={!canEdit} onClick={() => { onCutEvent(); onClose(); }}>
            <Scissors className="h-3.5 w-3.5 text-slate-400" />
            {t('map.cut')}
          </MenuBtn>
          <MenuBtn onClick={() => { onCopyEvent(); onClose(); }}>
            <Copy className="h-3.5 w-3.5 text-slate-400" />
            {t('map.copy')}
          </MenuBtn>
        </>
      )}

      <MenuBtn disabled={!canEdit || !hasClipboard} onClick={() => { onPasteEvent(); onClose(); }}>
        <Copy className="h-3.5 w-3.5 text-emerald-400" />
        {t('map.paste')}
      </MenuBtn>

      {event && (
        <MenuBtn danger disabled={!canEdit} onClick={() => { onDeleteEvent(); onClose(); }}>
          <Trash2 className="h-3.5 w-3.5" />
          {t('app.delete')}
        </MenuBtn>
      )}

      <div className="my-1 border-t border-slate-800" />
      <div className="flex items-center gap-1.5 px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
        <Compass className="h-3 w-3" />
        {t('map.setStartPos')}
      </div>
      {(['player', 'boat', 'ship', 'airship'] as const).map((target) => (
        <MenuBtn key={target} disabled={!canEdit} onClick={() => { onSetStartPos(target); onClose(); }}>
          <span className="w-3.5" />
          {t(`map.start_${target}`)}
        </MenuBtn>
      ))}

      {pluginItems.length > 0 && (
        <>
          <div className="my-1 border-t border-slate-800" />
          {pluginItems.map((item) => (
            <MenuBtn
              key={item.id}
              danger={item.danger}
              disabled={item.disabled}
              onClick={() => {
                item.onClick();
                onClose();
              }}
            >
              <span className="w-3.5" />
              {item.label}
            </MenuBtn>
          ))}
        </>
      )}
    </div>
  );
}

function MenuBtn({
  children,
  onClick,
  disabled = false,
  danger = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-1.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? 'text-rose-300 hover:bg-rose-500/15'
          : 'text-slate-200 hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  );
}
