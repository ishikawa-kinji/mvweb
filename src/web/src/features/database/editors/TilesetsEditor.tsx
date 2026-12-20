import { useState } from 'react';
import { Code2 } from 'lucide-react';
import { ImagePickerButton } from '../../../components/pickers/ImagePicker';
import { useI18n } from '../../../i18n/I18nContext';
import { TILESET_MODES, TILESET_SLOT_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultTileset } from '../defaults';
import type { MVTileset } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function TilesetsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Tilesets.json'] ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVTileset>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Tilesets.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Tilesets.json', next)}
        createDefault={createDefaultTileset}
        canEdit={canEdit}
      />

      {!current ? (
        <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-sm text-slate-500">
          {t('db.selectEntry')}
        </div>
      ) : (
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">
              <span className="mr-2 font-mono text-slate-500">#{String(current.id).padStart(4, '0')}</span>
              {current.name || '—'}
            </h2>
            <button
              type="button"
              onClick={() => setRawOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              <Code2 className="h-3.5 w-3.5" />
              {t('db.rawJson')}
            </button>
          </div>

          <DbCard title={t('db.general')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <DbField label={t('db.name')}>
                <input type="text" disabled={!canEdit} value={current.name} onChange={(e) => patchCurrent({ name: e.target.value })} className={dbInputCls} />
              </DbField>
              <DbField label={t('db.mode')}>
                <select disabled={!canEdit} value={current.mode} onChange={(e) => patchCurrent({ mode: Number(e.target.value) })} className={dbSelectCls}>
                  {TILESET_MODES[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
              <DbField label="Flags">
                <div className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-400">
                  {current.flags.length} entries
                </div>
              </DbField>
            </div>
          </DbCard>

          <DbCard title={t('db.tilesetImages')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TILESET_SLOT_LABELS.map((slot, i) => (
                <ImagePickerButton
                  key={slot}
                  projectId={projectId}
                  category="tilesets"
                  label={slot}
                  name={current.tilesetNames[i] ?? ''}
                  disabled={!canEdit}
                  onChange={(name) => {
                    const nextNames = [...current.tilesetNames];
                    while (nextNames.length < 9) nextNames.push('');
                    nextNames[i] = name;
                    patchCurrent({ tilesetNames: nextNames });
                  }}
                />
              ))}
            </div>
          </DbCard>

          <NoteEditor value={current.note} disabled={!canEdit} onChange={(note) => patchCurrent({ note })} />

          {rawOpen && (
            <RawJsonInspector
              title={`Tilesets[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVTileset;
                updateFile('Tilesets.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
