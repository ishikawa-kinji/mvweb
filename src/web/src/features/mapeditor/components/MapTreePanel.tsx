import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Map as MapIcon, Plus, Settings2, Trash2 } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nContext';
import type { MVMapInfo } from '../../database/types';

export function MapTreePanel({
  mapInfos,
  selectedMapId,
  dirtyMapIds,
  canEdit,
  onSelectMap,
  onNewMap,
  onEditProperties,
  onDeleteMap,
}: {
  mapInfos: (MVMapInfo | null)[];
  selectedMapId: number;
  dirtyMapIds: Set<number>;
  canEdit: boolean;
  onSelectMap: (id: number) => void;
  onNewMap: (parentId: number) => void;
  onEditProperties: (id: number) => void;
  onDeleteMap: (id: number) => void;
}) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const childrenMap = useMemo(() => {
    const map = new Map<number, MVMapInfo[]>();
    for (const m of mapInfos) {
      if (!m) continue;
      const arr = map.get(m.parentId) ?? [];
      arr.push(m);
      map.set(m.parentId, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.order - b.order);
    }
    return map;
  }, [mapInfos]);

  const toggleCollapse = (id: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNodes = (parentId: number, depth: number): React.ReactNode => {
    const nodes = childrenMap.get(parentId) ?? [];
    return nodes.map((node) => {
      const kids = childrenMap.get(node.id) ?? [];
      const hasKids = kids.length > 0;
      const isClosed = collapsed.has(node.id);
      const isSelected = node.id === selectedMapId;
      const isDirty = dirtyMapIds.has(node.id);

      return (
        <div key={node.id}>
          <div
            style={{ paddingLeft: `${6 + depth * 14}px` }}
            className={`group flex items-center gap-1 rounded-md py-1 pr-1.5 text-xs transition ${
              isSelected
                ? 'bg-indigo-600/25 font-medium text-white'
                : 'text-slate-300 hover:bg-slate-800/80'
            }`}
          >
            <button
              type="button"
              onClick={() => hasKids && toggleCollapse(node.id)}
              className={`flex h-4 w-4 shrink-0 items-center justify-center text-slate-500 ${
                hasKids ? 'hover:text-slate-200' : 'invisible'
              }`}
            >
              {isClosed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>

            <button
              type="button"
              onClick={() => onSelectMap(node.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="truncate">{node.name || `Map ${node.id}`}</span>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                {String(node.id).padStart(3, '0')}
              </span>
              {isDirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />}
            </button>

            {canEdit && (
              <button
                type="button"
                title={t('map.properties')}
                onClick={() => onEditProperties(node.id)}
                className="hidden rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white group-hover:block"
              >
                <Settings2 className="h-3 w-3" />
              </button>
            )}
          </div>
          {hasKids && !isClosed && renderNodes(node.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-900/80">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
        <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
          {t('events.maps')}
        </span>
        {canEdit && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title={t('map.newMap')}
              onClick={() => onNewMap(selectedMapId)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={t('map.properties')}
              onClick={() => onEditProperties(selectedMapId)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={t('map.deleteMap')}
              onClick={() => onDeleteMap(selectedMapId)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
        {renderNodes(0, 0)}
      </div>
    </div>
  );
}
