import { useState } from 'react';
import { Code2 } from 'lucide-react';
import { FacePickerButton } from '../../../components/pickers/FacePicker';
import { CharacterPickerButton } from '../../../components/pickers/CharacterPicker';
import { BattlerPickerButton } from '../../../components/pickers/BattlerPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { useDatabase } from '../DatabaseContext';
import { createDefaultActor } from '../defaults';
import type { MVActor } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { TraitsTable } from '../components/TraitsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function ActorsEditor() {
  const { t } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Actors.json'] ?? [];
  const classes = data?.['Classes.json'] ?? [];
  const weapons = data?.['Weapons.json'] ?? [];
  const armors = data?.['Armors.json'] ?? [];
  const equipTypes = data?.['System.json']?.equipTypes ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVActor>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Actors.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Actors.json', next)}
        createDefault={createDefaultActor}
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
              <span className="mr-2 font-mono text-slate-500">
                #{String(current.id).padStart(4, '0')}
              </span>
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <DbField label={t('db.name')}>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={current.name}
                  onChange={(e) => patchCurrent({ name: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              <DbField label={t('db.nickname')}>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={current.nickname}
                  onChange={(e) => patchCurrent({ nickname: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              <DbField label={t('db.class')}>
                <select
                  disabled={!canEdit}
                  value={current.classId}
                  onChange={(e) => patchCurrent({ classId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {classes.filter(Boolean).map((c) => (
                    <option key={c!.id} value={c!.id}>
                      {c!.id}: {c!.name || '—'}
                    </option>
                  ))}
                </select>
              </DbField>
              <div className="grid grid-cols-2 gap-2">
                <DbField label={t('db.initialLevel')}>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    disabled={!canEdit}
                    value={current.initialLevel}
                    onChange={(e) => patchCurrent({ initialLevel: Math.max(1, Number(e.target.value) || 1) })}
                    className={`${dbInputCls} font-mono`}
                  />
                </DbField>
                <DbField label={t('db.maxLevel')}>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    disabled={!canEdit}
                    value={current.maxLevel}
                    onChange={(e) => patchCurrent({ maxLevel: Math.max(1, Number(e.target.value) || 99) })}
                    className={`${dbInputCls} font-mono`}
                  />
                </DbField>
              </div>
            </div>
            <DbField label={t('db.profile')} className="mt-3">
              <textarea
                rows={2}
                disabled={!canEdit}
                value={current.profile}
                onChange={(e) => patchCurrent({ profile: e.target.value })}
                className={dbInputCls}
              />
            </DbField>
          </DbCard>

          <DbCard title={t('db.images')}>
            <div className="flex flex-wrap gap-4">
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">{t('db.face')}</div>
                <FacePickerButton
                  projectId={projectId}
                  faceName={current.faceName}
                  faceIndex={current.faceIndex}
                  disabled={!canEdit}
                  onChange={(faceName, faceIndex) => patchCurrent({ faceName, faceIndex })}
                />
              </div>
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">{t('db.character')}</div>
                <CharacterPickerButton
                  projectId={projectId}
                  characterName={current.characterName}
                  characterIndex={current.characterIndex}
                  disabled={!canEdit}
                  onChange={(characterName, characterIndex) =>
                    patchCurrent({ characterName, characterIndex })
                  }
                />
              </div>
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">{t('db.svBattler')}</div>
                <BattlerPickerButton
                  projectId={projectId}
                  category="sv_actors"
                  name={current.battlerName}
                  disabled={!canEdit}
                  onChange={(battlerName) => patchCurrent({ battlerName })}
                />
              </div>
            </div>
          </DbCard>

          <DbCard title={t('db.initialEquips')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {equipTypes.slice(1).map((typeName, slotIdx) => {
                const isWeapon = slotIdx === 0;
                const val = current.equips[slotIdx] ?? 0;
                const options = isWeapon
                  ? weapons.filter(Boolean)
                  : armors.filter((a) => a && a.etypeId === slotIdx + 1);
                return (
                  <DbField key={slotIdx} label={`${slotIdx + 1}: ${typeName || '—'}`}>
                    <select
                      disabled={!canEdit}
                      value={val}
                      onChange={(e) => {
                        const nextEquips = [...current.equips];
                        while (nextEquips.length < equipTypes.length - 1) nextEquips.push(0);
                        nextEquips[slotIdx] = Number(e.target.value);
                        patchCurrent({ equips: nextEquips });
                      }}
                      className={dbSelectCls}
                    >
                      <option value={0}>({t('app.none')})</option>
                      {options.map((item) => (
                        <option key={item!.id} value={item!.id}>
                          {item!.id}: {item!.name || '—'}
                        </option>
                      ))}
                    </select>
                  </DbField>
                );
              })}
            </div>
          </DbCard>

          <TraitsTable
            traits={current.traits}
            disabled={!canEdit}
            onChange={(traits) => patchCurrent({ traits })}
          />

          <NoteEditor
            value={current.note}
            disabled={!canEdit}
            onChange={(note) => patchCurrent({ note })}
          />

          {rawOpen && (
            <RawJsonInspector
              title={`Actors[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVActor;
                updateFile('Actors.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
