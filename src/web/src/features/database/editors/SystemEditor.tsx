import { useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import { CharacterPickerButton } from '../../../components/pickers/CharacterPicker';
import { ImagePickerButton } from '../../../components/pickers/ImagePicker';
import { AudioPickerButton } from '../../../components/pickers/AudioPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { COMMAND_NAMES_LABELS, PARAM_LABELS, SYSTEM_SOUND_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import type { MVSystem, MVVehicle } from '../types';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

type SysTab = 'general' | 'media' | 'types' | 'swvar' | 'terms';

export function SystemEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, mapInfos, canEdit, updateFile } = useDatabase();
  const [subTab, setSubTab] = useState<SysTab>('general');
  const [rawOpen, setRawOpen] = useState(false);
  const [swFilter, setSwFilter] = useState('');

  const sys = data?.['System.json'];
  const actors = data?.['Actors.json'] ?? [];
  if (!sys) return null;

  const patchSys = (patch: Partial<MVSystem>) => {
    updateFile('System.json', { ...sys, ...patch });
  };

  const patchVehicle = (key: 'boat' | 'ship' | 'airship', patch: Partial<MVVehicle>) => {
    patchSys({ [key]: { ...sys[key], ...patch } });
  };

  const toneR = sys.windowTone?.[0] ?? 0;
  const toneG = sys.windowTone?.[1] ?? 0;
  const toneB = sys.windowTone?.[2] ?? 0;
  const previewBg = `rgb(${Math.max(0, Math.min(255, 16 + toneR))}, ${Math.max(0, Math.min(255, 32 + toneG))}, ${Math.max(0, Math.min(255, 80 + toneB))})`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1 text-xs">
          {([
            ['general', t('db.sysGeneral')],
            ['media', t('db.sysMedia')],
            ['types', t('db.sysTypes')],
            ['swvar', t('db.sysSwVar')],
            ['terms', t('db.sysTerms')],
          ] as [SysTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-md px-3 py-1.5 font-medium transition ${
                subTab === key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setRawOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
        >
          <Code2 className="h-3.5 w-3.5" />
          {t('db.rawJson')}
        </button>
      </div>

      {subTab === 'general' && (
        <div className="space-y-4">
          <DbCard title={t('db.general')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <DbField label={t('db.gameTitle')}>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sys.gameTitle}
                  onChange={(e) => patchSys({ gameTitle: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              <DbField label={t('db.currencyUnit')}>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sys.currencyUnit}
                  onChange={(e) => patchSys({ currencyUnit: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              <DbField label={t('projects.locale')}>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={sys.locale}
                  onChange={(e) => patchSys({ locale: e.target.value })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <DbField label={t('db.startMap')}>
                <select
                  disabled={!canEdit}
                  value={sys.startMapId}
                  onChange={(e) => patchSys({ startMapId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {mapInfos.filter(Boolean).map((m) => (
                    <option key={m!.id} value={m!.id}>
                      {String(m!.id).padStart(3, '0')}: {m!.name || '—'}
                    </option>
                  ))}
                </select>
              </DbField>
              <DbField label="Start X">
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={sys.startX}
                  onChange={(e) => patchSys({ startX: Number(e.target.value) || 0 })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
              <DbField label="Start Y">
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={sys.startY}
                  onChange={(e) => patchSys({ startY: Number(e.target.value) || 0 })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
            </div>
          </DbCard>

          <DbCard
            title={t('db.startingParty')}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() => patchSys({ partyMembers: [...sys.partyMembers, 1] })}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
                >
                  <Plus className="h-3 w-3" />
                  {t('db.addRow')}
                </button>
              )
            }
          >
            <div className="flex flex-wrap gap-2">
              {sys.partyMembers.map((actorId, idx) => (
                <div key={idx} className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1.5">
                  <select
                    disabled={!canEdit}
                    value={actorId}
                    onChange={(e) => {
                      const next = [...sys.partyMembers];
                      next[idx] = Number(e.target.value);
                      patchSys({ partyMembers: next });
                    }}
                    className="rounded bg-slate-900 px-2 py-1 text-xs text-slate-200"
                  >
                    {actors.filter(Boolean).map((a) => (
                      <option key={a!.id} value={a!.id}>
                        {a!.id}: {a!.name || '—'}
                      </option>
                    ))}
                  </select>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => patchSys({ partyMembers: sys.partyMembers.filter((_, i) => i !== idx) })}
                      className="rounded p-1 text-slate-500 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </DbCard>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DbCard title={t('db.options')}>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                {([
                  ['optSideView', 'Side-View Battle'],
                  ['optDisplayTp', 'Display TP'],
                  ['optDrawTitle', 'Draw Game Title'],
                  ['optFollowers', 'Show Followers'],
                  ['optTransparent', 'Start Transparent'],
                  ['optExtraExp', 'EXP for Reserve'],
                  ['optFloorDeath', 'KO by Floor Dmg'],
                  ['optSlipDeath', 'KO by Slip Dmg'],
                ] as const).map(([key, lbl]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={Boolean(sys[key])}
                      onChange={(e) => patchSys({ [key]: e.target.checked })}
                      className="h-3.5 w-3.5 accent-indigo-500"
                    />
                    {lbl}
                  </label>
                ))}
              </div>
            </DbCard>

            <DbCard title={t('db.windowTone')}>
              <div className="flex items-center gap-4">
                <div
                  className="h-16 w-20 shrink-0 rounded-lg border-2 border-white/60 shadow-inner"
                  style={{ backgroundColor: previewBg }}
                />
                <div className="flex-1 space-y-2 text-xs">
                  {(['R', 'G', 'B'] as const).map((ch, idx) => (
                    <label key={ch} className="flex items-center gap-2">
                      <span className="w-4 font-mono text-slate-400">{ch}</span>
                      <input
                        type="range"
                        min={-255}
                        max={255}
                        disabled={!canEdit}
                        value={sys.windowTone?.[idx] ?? 0}
                        onChange={(e) => {
                          const next = [...(sys.windowTone ?? [0, 0, 0, 0])] as [number, number, number, number];
                          next[idx] = Number(e.target.value);
                          patchSys({ windowTone: next });
                        }}
                        className="flex-1 accent-indigo-500"
                      />
                      <span className="w-10 text-right font-mono text-slate-300">
                        {sys.windowTone?.[idx] ?? 0}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </DbCard>
          </div>
        </div>
      )}

      {subTab === 'media' && (
        <div className="space-y-4">
          <DbCard title={t('db.titlesAndBattlebacks')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <ImagePickerButton
                projectId={projectId}
                category="titles1"
                label="Title 1"
                name={sys.title1Name}
                disabled={!canEdit}
                onChange={(title1Name) => patchSys({ title1Name })}
              />
              <ImagePickerButton
                projectId={projectId}
                category="titles2"
                label="Title 2"
                name={sys.title2Name}
                disabled={!canEdit}
                onChange={(title2Name) => patchSys({ title2Name })}
              />
              <ImagePickerButton
                projectId={projectId}
                category="battlebacks1"
                label="Battleback 1"
                name={sys.battleback1Name}
                disabled={!canEdit}
                onChange={(battleback1Name) => patchSys({ battleback1Name })}
              />
              <ImagePickerButton
                projectId={projectId}
                category="battlebacks2"
                label="Battleback 2"
                name={sys.battleback2Name}
                disabled={!canEdit}
                onChange={(battleback2Name) => patchSys({ battleback2Name })}
              />
            </div>
          </DbCard>

          <DbCard title={t('db.vehicles')}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(['boat', 'ship', 'airship'] as const).map((vk) => {
                const v = sys[vk];
                return (
                  <div key={vk} className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <div className="text-xs font-semibold text-slate-200 capitalize">{vk}</div>
                    <div className="flex items-start gap-3">
                      <CharacterPickerButton
                        projectId={projectId}
                        characterName={v.characterName}
                        characterIndex={v.characterIndex}
                        disabled={!canEdit}
                        onChange={(characterName, characterIndex) =>
                          patchVehicle(vk, { characterName, characterIndex })
                        }
                      />
                      <div className="flex-1 space-y-1.5">
                        <DbField label="Map ID">
                          <input
                            type="number"
                            min={0}
                            disabled={!canEdit}
                            value={v.startMapId}
                            onChange={(e) => patchVehicle(vk, { startMapId: Number(e.target.value) || 0 })}
                            className={`${dbInputCls} font-mono`}
                          />
                        </DbField>
                        <div className="grid grid-cols-2 gap-1.5">
                          <DbField label="X">
                            <input
                              type="number"
                              min={0}
                              disabled={!canEdit}
                              value={v.startX}
                              onChange={(e) => patchVehicle(vk, { startX: Number(e.target.value) || 0 })}
                              className={`${dbInputCls} font-mono`}
                            />
                          </DbField>
                          <DbField label="Y">
                            <input
                              type="number"
                              min={0}
                              disabled={!canEdit}
                              value={v.startY}
                              onChange={(e) => patchVehicle(vk, { startY: Number(e.target.value) || 0 })}
                              className={`${dbInputCls} font-mono`}
                            />
                          </DbField>
                        </div>
                      </div>
                    </div>
                    <AudioPickerButton
                      projectId={projectId}
                      category="bgm"
                      value={v.bgm}
                      disabled={!canEdit}
                      onChange={(bgm) => patchVehicle(vk, { bgm })}
                    />
                  </div>
                );
              })}
            </div>
          </DbCard>

          <DbCard title={t('db.music')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <DbField label="Title BGM">
                <AudioPickerButton projectId={projectId} category="bgm" value={sys.titleBgm} disabled={!canEdit} onChange={(titleBgm) => patchSys({ titleBgm })} />
              </DbField>
              <DbField label="Battle BGM">
                <AudioPickerButton projectId={projectId} category="bgm" value={sys.battleBgm} disabled={!canEdit} onChange={(battleBgm) => patchSys({ battleBgm })} />
              </DbField>
              <DbField label="Victory ME">
                <AudioPickerButton projectId={projectId} category="me" value={sys.victoryMe} disabled={!canEdit} onChange={(victoryMe) => patchSys({ victoryMe })} />
              </DbField>
              <DbField label="Defeat ME">
                <AudioPickerButton projectId={projectId} category="me" value={sys.defeatMe} disabled={!canEdit} onChange={(defeatMe) => patchSys({ defeatMe })} />
              </DbField>
              <DbField label="Gameover ME">
                <AudioPickerButton projectId={projectId} category="me" value={sys.gameoverMe} disabled={!canEdit} onChange={(gameoverMe) => patchSys({ gameoverMe })} />
              </DbField>
            </div>
          </DbCard>

          <DbCard title={t('db.systemSounds')}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {SYSTEM_SOUND_LABELS[locale].map((label, i) => (
                <DbField key={i} label={`${i}: ${label}`}>
                  <AudioPickerButton
                    projectId={projectId}
                    category="se"
                    value={sys.sounds[i] ?? { name: '', volume: 90, pitch: 100, pan: 0 }}
                    disabled={!canEdit}
                    onChange={(se) => {
                      const next = [...sys.sounds];
                      next[i] = se;
                      patchSys({ sounds: next });
                    }}
                  />
                </DbField>
              ))}
            </div>
          </DbCard>
        </div>
      )}

      {subTab === 'types' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {([
            ['elements', t('db.elements')],
            ['skillTypes', t('db.skillTypes')],
            ['weaponTypes', t('db.weaponTypes')],
            ['armorTypes', t('db.armorTypes')],
            ['equipTypes', t('db.equipTypes')],
          ] as const).map(([key, label]) => (
            <StringListCard
              key={key}
              title={label}
              values={sys[key]}
              disabled={!canEdit}
              onChange={(next) => patchSys({ [key]: next })}
            />
          ))}
        </div>
      )}

      {subTab === 'swvar' && (
        <div className="space-y-3">
          <input
            type="text"
            value={swFilter}
            onChange={(e) => setSwFilter(e.target.value)}
            placeholder={t('db.searchEntries')}
            className="w-64 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <StringListCard
              title={t('db.switches')}
              values={sys.switches}
              filter={swFilter}
              disabled={!canEdit}
              onChange={(switches) => patchSys({ switches })}
            />
            <StringListCard
              title={t('db.variables')}
              values={sys.variables}
              filter={swFilter}
              disabled={!canEdit}
              onChange={(variables) => patchSys({ variables })}
            />
          </div>
        </div>
      )}

      {subTab === 'terms' && (
        <div className="space-y-4">
          <DbCard title="Params">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[...PARAM_LABELS[locale], 'Hit', 'Eva'].map((lbl, i) => (
                <DbField key={i} label={lbl}>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={sys.terms.params[i] ?? ''}
                    onChange={(e) => {
                      const next = [...sys.terms.params];
                      next[i] = e.target.value;
                      patchSys({ terms: { ...sys.terms, params: next } });
                    }}
                    className={dbInputCls}
                  />
                </DbField>
              ))}
            </div>
          </DbCard>

          <DbCard title="Commands">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {COMMAND_NAMES_LABELS.map((lbl, i) => {
                if (sys.terms.commands[i] === null) return null;
                return (
                  <DbField key={i} label={lbl}>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={sys.terms.commands[i] ?? ''}
                      onChange={(e) => {
                        const next = [...sys.terms.commands];
                        next[i] = e.target.value;
                        patchSys({ terms: { ...sys.terms, commands: next } });
                      }}
                      className={dbInputCls}
                    />
                  </DbField>
                );
              })}
            </div>
          </DbCard>

          <DbCard title="Messages">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {Object.entries(sys.terms.messages).map(([k, v]) => (
                <DbField key={k} label={k}>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={v}
                    onChange={(e) =>
                      patchSys({
                        terms: {
                          ...sys.terms,
                          messages: { ...sys.terms.messages, [k]: e.target.value },
                        },
                      })
                    }
                    className={dbInputCls}
                  />
                </DbField>
              ))}
            </div>
          </DbCard>
        </div>
      )}

      {rawOpen && (
        <RawJsonInspector
          title="System.json"
          value={sys}
          canEdit={canEdit}
          onClose={() => setRawOpen(false)}
          onApply={(next) => updateFile('System.json', next as MVSystem)}
        />
      )}
    </div>
  );
}

function StringListCard({
  title,
  values,
  filter = '',
  disabled,
  onChange,
}: {
  title: string;
  values: string[];
  filter?: string;
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const { t } = useI18n();
  const q = filter.trim().toLowerCase();

  return (
    <DbCard
      title={`${title} (${Math.max(0, values.length - 1)})`}
      action={
        !disabled && (
          <button
            type="button"
            onClick={() => onChange([...values, ''])}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
          >
            <Plus className="h-3 w-3" />
            {t('db.addRow')}
          </button>
        )
      }
    >
      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {values.map((v, i) => {
          if (i === 0) return null;
          if (q && !String(i).padStart(4, '0').includes(q) && !v.toLowerCase().includes(q)) {
            return null;
          }
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-10 shrink-0 font-mono text-[10px] text-slate-500">
                {String(i).padStart(4, '0')}
              </span>
              <input
                type="text"
                disabled={disabled}
                value={v}
                onChange={(e) => {
                  const next = [...values];
                  next[i] = e.target.value;
                  onChange(next);
                }}
                className={dbInputCls}
              />
            </div>
          );
        })}
      </div>
    </DbCard>
  );
}
