import { useState } from 'react';
import { Plus, Route, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/Modal';
import { AudioPickerButton } from '../../../components/pickers/AudioPicker';
import { FacePickerButton } from '../../../components/pickers/FacePicker';
import { ImagePickerButton } from '../../../components/pickers/ImagePicker';
import { useI18n } from '../../../i18n/I18nContext';
import type { MVAudioFile } from '../../database/types';
import { getCommandDef } from '../catalog';
import { MoveRouteEditorModal } from './MoveRouteEditorModal';
import { renderExtraCommandForm } from './BlockEditFormsExtra';
import type { EventBlock, EventReferenceData, MVMoveRoute } from '../types';

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500';
const selectCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500';

export function BlockEditModal({
  block,
  refs,
  onSave,
  onClose,
}: {
  block: EventBlock;
  refs: EventReferenceData;
  onSave: (next: EventBlock) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState<EventBlock>(() => JSON.parse(JSON.stringify(block)) as EventBlock);
  const [routeModalOpen, setRouteModalOpen] = useState(false);

  const def = getCommandDef(draft.code);
  const p = draft.parameters;
  const setParam = (idx: number, val: unknown) => {
    const next = [...p];
    next[idx] = val;
    setDraft({ ...draft, parameters: next });
  };

  const switches = refs.system?.switches ?? [];
  const variables = refs.system?.variables ?? [];
  const mapInfos = refs.mapInfos ?? [];

  const renderForm = () => {
    if (!def.implemented) {
      return (
        <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <div className="font-semibold">{t('events.notImplementedTitle')}</div>
          <p className="text-amber-100/80">{t('events.notImplementedBody', { code: draft.code })}</p>
          <div className="rounded bg-slate-950/70 p-2 font-mono text-[11px] text-slate-300">
            code: {draft.code} · params: {JSON.stringify(draft.parameters)}
          </div>
        </div>
      );
    }

    switch (draft.code) {
      case 101: // Show Text
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">Face</div>
                <FacePickerButton
                  projectId={refs.projectId}
                  faceName={String(p[0] ?? '')}
                  faceIndex={Number(p[1] ?? 0)}
                  onChange={(name, idx) => {
                    const next = [...p];
                    next[0] = name;
                    next[1] = idx;
                    setDraft({ ...draft, parameters: next });
                  }}
                />
              </div>
              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Background">
                    <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                      <option value={0}>Window</option>
                      <option value={1}>Dim</option>
                      <option value={2}>Transparent</option>
                    </select>
                  </Field>
                  <Field label="Position">
                    <select value={Number(p[3] ?? 2)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                      <option value={0}>Top</option>
                      <option value={1}>Middle</option>
                      <option value={2}>Bottom</option>
                    </select>
                  </Field>
                </div>
                <Field label="Text (max. 4 lines)">
                  <textarea
                    rows={4}
                    value={(draft.lines ?? []).join('\n')}
                    onChange={(e) => setDraft({ ...draft, lines: e.target.value.split('\n') })}
                    className={`${inputCls} font-mono`}
                  />
                </Field>
              </div>
            </div>
          </div>
        );

      case 102: { // Show Choices
        const choices = Array.isArray(p[0]) ? p[0].map(String) : ['Yes', 'No'];
        const updateChoices = (nextChoices: string[]) => {
          const nextParams = [...p];
          nextParams[0] = nextChoices;
          const prevBranches = draft.choiceBranches ?? [];
          const nextBranches = nextChoices.map((label, idx) => ({
            index: idx,
            label,
            blocks: prevBranches[idx]?.blocks ?? [],
          }));
          setDraft({ ...draft, parameters: nextParams, choiceBranches: nextBranches });
        };
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              {choices.map((c, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-6 font-mono text-xs text-slate-500">#{idx + 1}</span>
                  <input
                    type="text"
                    value={c}
                    onChange={(e) => {
                      const copy = [...choices];
                      copy[idx] = e.target.value;
                      updateChoices(copy);
                    }}
                    className={inputCls}
                  />
                  {choices.length > 1 && (
                    <button type="button" onClick={() => updateChoices(choices.filter((_, i) => i !== idx))} className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {choices.length < 6 && (
                <button
                  type="button"
                  onClick={() => updateChoices([...choices, `Choice ${choices.length + 1}`])}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 hover:border-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" /> Add choice
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Default">
                <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                  <option value={-1}>None</option>
                  {choices.map((c, i) => <option key={i} value={i}>#{i + 1}: {c}</option>)}
                </select>
              </Field>
              <Field label="Cancel">
                <select
                  value={Number(p[1] ?? -1)}
                  onChange={(e) => {
                    const cancelVal = Number(e.target.value);
                    const nextParams = [...p];
                    nextParams[1] = cancelVal;
                    setDraft({
                      ...draft,
                      parameters: nextParams,
                      hasCancelBranch: cancelVal === -2,
                      cancelBlocks: cancelVal === -2 ? (draft.cancelBlocks ?? []) : [],
                    });
                  }}
                  className={selectCls}
                >
                  <option value={-2}>Branch</option>
                  <option value={-1}>Disallow</option>
                  {choices.map((c, i) => <option key={i} value={i}>#{i + 1}: {c}</option>)}
                </select>
              </Field>
              <Field label="Position">
                <select value={Number(p[3] ?? 2)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Left</option>
                  <option value={1}>Middle</option>
                  <option value={2}>Right</option>
                </select>
              </Field>
              <Field label="Background">
                <select value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Window</option>
                  <option value={1}>Dim</option>
                  <option value={2}>Transparent</option>
                </select>
              </Field>
            </div>
          </div>
        );
      }

      case 103: // Input Number
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Variable">
              <VarSelect value={Number(p[0] ?? 1)} variables={variables} onChange={(v) => setParam(0, v)} />
            </Field>
            <Field label="Digits (1-8)">
              <input type="number" min={1} max={8} value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Math.max(1, Math.min(8, Number(e.target.value) || 1)))} className={`${inputCls} font-mono`} />
            </Field>
          </div>
        );

      case 104: // Select Item
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Variable">
              <VarSelect value={Number(p[0] ?? 1)} variables={variables} onChange={(v) => setParam(0, v)} />
            </Field>
            <Field label="Item Type">
              <select value={Number(p[1] ?? 2)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={1}>Regular Item</option>
                <option value={2}>Key Item</option>
                <option value={3}>Hidden Item A</option>
                <option value={4}>Hidden Item B</option>
              </select>
            </Field>
          </div>
        );

      case 108: // Comment
        return (
          <Field label="Comment">
            <textarea
              rows={5}
              value={(draft.lines ?? [String(p[0] ?? '')]).join('\n')}
              onChange={(e) => {
                const lines = e.target.value.split('\n');
                setDraft({ ...draft, lines, parameters: [lines[0] ?? ''] });
              }}
              className={`${inputCls} font-mono`}
            />
          </Field>
        );

      case 111: { // Conditional Branch
        const type = Number(p[0] ?? 0);
        return (
          <div className="space-y-3">
            <Field label="Condition Type">
              <select
                value={type}
                onChange={(e) => {
                  const tVal = Number(e.target.value);
                  let nextP: unknown[] = [tVal, 1, 0];
                  if (tVal === 1) nextP = [1, 1, 0, 0, 0];
                  else if (tVal === 2) nextP = [2, 'A', 0];
                  else if (tVal === 7) nextP = [7, 0, 0];
                  else if (tVal === 8 || tVal === 9 || tVal === 10) nextP = [tVal, 1];
                  else if (tVal === 11) nextP = [11, 'ok'];
                  else if (tVal === 12) nextP = [12, ''];
                  setDraft({ ...draft, parameters: nextP });
                }}
                className={selectCls}
              >
                <option value={0}>Switch</option>
                <option value={1}>Variable</option>
                <option value={2}>Self Switch</option>
                <option value={7}>Gold</option>
                <option value={8}>Item</option>
                <option value={9}>Weapon</option>
                <option value={10}>Armor</option>
                <option value={11}>Button</option>
                <option value={12}>Script</option>
              </select>
            </Field>

            {type === 0 && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Switch">
                  <SwitchSelect value={Number(p[1] ?? 1)} switches={switches} onChange={(v) => setParam(1, v)} />
                </Field>
                <Field label="State">
                  <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                    <option value={0}>ON</option>
                    <option value={1}>OFF</option>
                  </select>
                </Field>
              </div>
            )}

            {type === 1 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Variable">
                  <VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} />
                </Field>
                <Field label="Operator">
                  <select value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value))} className={selectCls}>
                    <option value={0}>==</option>
                    <option value={1}>&gt;=</option>
                    <option value={2}>&lt;=</option>
                    <option value={3}>&gt;</option>
                    <option value={4}>&lt;</option>
                    <option value={5}>!=</option>
                  </select>
                </Field>
                <Field label="Compare To">
                  <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                    <option value={0}>Constant</option>
                    <option value={1}>Variable</option>
                  </select>
                </Field>
                <Field label="Value">
                  {Number(p[2]) === 1 ? (
                    <VarSelect value={Number(p[3] ?? 1)} variables={variables} onChange={(v) => setParam(3, v)} />
                  ) : (
                    <input type="number" value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
                  )}
                </Field>
              </div>
            )}

            {type === 2 && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Self Switch">
                  <select value={String(p[1] ?? 'A')} onChange={(e) => setParam(1, e.target.value)} className={selectCls}>
                    {['A', 'B', 'C', 'D'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
                  </select>
                </Field>
                <Field label="State">
                  <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                    <option value={0}>ON</option>
                    <option value={1}>OFF</option>
                  </select>
                </Field>
              </div>
            )}

            {type === 7 && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Condition">
                  <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                    <option value={0}>&gt;=</option>
                    <option value={1}>&lt;=</option>
                    <option value={2}>&lt;</option>
                  </select>
                </Field>
                <Field label="Gold">
                  <input type="number" min={0} value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
                </Field>
              </div>
            )}

            {type === 8 && (
              <Field label="Item">
                <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                  {refs.items.filter(Boolean).map((it) => <option key={it!.id} value={it!.id}>{it!.id}: {it!.name || '—'}</option>)}
                </select>
              </Field>
            )}
            {type === 9 && (
              <Field label="Weapon">
                <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                  {refs.weapons.filter(Boolean).map((it) => <option key={it!.id} value={it!.id}>{it!.id}: {it!.name || '—'}</option>)}
                </select>
              </Field>
            )}
            {type === 10 && (
              <Field label="Armor">
                <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                  {refs.armors.filter(Boolean).map((it) => <option key={it!.id} value={it!.id}>{it!.id}: {it!.name || '—'}</option>)}
                </select>
              </Field>
            )}
            {type === 11 && (
              <Field label="Button">
                <select value={String(p[1] ?? 'ok')} onChange={(e) => setParam(1, e.target.value)} className={selectCls}>
                  {['ok', 'cancel', 'shift', 'down', 'left', 'right', 'up', 'pageup', 'pagedown'].map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </Field>
            )}
            {type === 12 && (
              <Field label="Script">
                <input type="text" value={String(p[1] ?? '')} onChange={(e) => setParam(1, e.target.value)} className={`${inputCls} font-mono`} />
              </Field>
            )}

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(draft.hasElse)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    hasElse: e.target.checked,
                    elseBlocks: e.target.checked ? (draft.elseBlocks ?? []) : [],
                  })
                }
                className="accent-indigo-500"
              />
              {t('events.createElseBranch')}
            </label>
          </div>
        );
      }

      case 117: // Common Event
        return (
          <Field label="Common Event">
            <select value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              {refs.commonEvents.filter(Boolean).map((ce) => (
                <option key={ce!.id} value={ce!.id}>{String(ce!.id).padStart(4, '0')}: {ce!.name || '—'}</option>
              ))}
            </select>
          </Field>
        );

      case 118: // Label
      case 119: // Jump to Label
        return (
          <Field label="Label Name">
            <input type="text" value={String(p[0] ?? '')} onChange={(e) => setParam(0, e.target.value)} className={inputCls} />
          </Field>
        );

      case 121: // Control Switches
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Start Switch">
              <SwitchSelect value={Number(p[0] ?? 1)} switches={switches} onChange={(v) => {
                const next = [...p];
                next[0] = v;
                if (Number(next[1]) < v) next[1] = v;
                setDraft({ ...draft, parameters: next });
              }} />
            </Field>
            <Field label="End Switch">
              <SwitchSelect value={Number(p[1] ?? p[0] ?? 1)} switches={switches} onChange={(v) => setParam(1, v)} />
            </Field>
            <Field label="Operation">
              <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                <option value={0}>ON</option>
                <option value={1}>OFF</option>
              </select>
            </Field>
          </div>
        );

      case 122: // Control Variables
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Start Variable">
                <VarSelect value={Number(p[0] ?? 1)} variables={variables} onChange={(v) => {
                  const next = [...p];
                  next[0] = v;
                  if (Number(next[1]) < v) next[1] = v;
                  setDraft({ ...draft, parameters: next });
                }} />
              </Field>
              <Field label="End Variable">
                <VarSelect value={Number(p[1] ?? p[0] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} />
              </Field>
              <Field label="Operation">
                <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Set (=)</option>
                  <option value={1}>Add (+=)</option>
                  <option value={2}>Sub (-=)</option>
                  <option value={3}>Mul (*=)</option>
                  <option value={4}>Div (/=)</option>
                  <option value={5}>Mod (%=)</option>
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Operand">
                <select value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Constant</option>
                  <option value={1}>Variable</option>
                  <option value={2}>Random</option>
                  <option value={4}>Script</option>
                </select>
              </Field>
              {Number(p[3]) === 0 && (
                <Field label="Value">
                  <input type="number" value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
                </Field>
              )}
              {Number(p[3]) === 1 && (
                <Field label="Source Variable">
                  <VarSelect value={Number(p[4] ?? 1)} variables={variables} onChange={(v) => setParam(4, v)} />
                </Field>
              )}
              {Number(p[3]) === 2 && (
                <>
                  <Field label="Min">
                    <input type="number" value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
                  </Field>
                  <Field label="Max">
                    <input type="number" value={Number(p[5] ?? 10)} onChange={(e) => setParam(5, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
                  </Field>
                </>
              )}
              {Number(p[3]) === 4 && (
                <Field label="Script" className="sm:col-span-2">
                  <input type="text" value={String(p[4] ?? '')} onChange={(e) => setParam(4, e.target.value)} className={`${inputCls} font-mono`} />
                </Field>
              )}
            </div>
          </div>
        );

      case 123: // Control Self Switch
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Self Switch">
              <select value={String(p[0] ?? 'A')} onChange={(e) => setParam(0, e.target.value)} className={selectCls}>
                {['A', 'B', 'C', 'D'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
              </select>
            </Field>
            <Field label="Operation">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>ON</option>
                <option value={1}>OFF</option>
              </select>
            </Field>
          </div>
        );

      case 125: // Change Gold
        return (
          <div className="grid grid-cols-3 gap-3">
            <Field label="Operation">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={0}>Increase (+)</option>
                <option value={1}>Decrease (-)</option>
              </select>
            </Field>
            <Field label="Operand">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Constant</option>
                <option value={1}>Variable</option>
              </select>
            </Field>
            <Field label="Amount">
              {Number(p[1]) === 1 ? (
                <VarSelect value={Number(p[2] ?? 1)} variables={variables} onChange={(v) => setParam(2, v)} />
              ) : (
                <input type="number" min={0} value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
              )}
            </Field>
          </div>
        );

      case 126:
      case 127:
      case 128: {
        const pool = draft.code === 126 ? refs.items : draft.code === 127 ? refs.weapons : refs.armors;
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Item">
              <select value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                {pool.filter(Boolean).map((it) => <option key={it!.id} value={it!.id}>{it!.id}: {it!.name || '—'}</option>)}
              </select>
            </Field>
            <Field label="Operation">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Increase (+)</option>
                <option value={1}>Decrease (-)</option>
              </select>
            </Field>
            <Field label="Amount">
              <input type="number" min={1} value={Number(p[3] ?? 1)} onChange={(e) => setParam(3, Math.max(1, Number(e.target.value) || 1))} className={`${inputCls} font-mono`} />
            </Field>
          </div>
        );
      }

      case 129: // Change Party Member
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Actor">
              <select value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                {refs.actors.filter(Boolean).map((a) => <option key={a!.id} value={a!.id}>{a!.id}: {a!.name || '—'}</option>)}
              </select>
            </Field>
            <Field label="Operation">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Add</option>
                <option value={1}>Remove</option>
              </select>
            </Field>
          </div>
        );

      case 201: // Transfer Player
        return (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Map">
              <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                {mapInfos.filter(Boolean).map((m) => (
                  <option key={m!.id} value={m!.id}>{String(m!.id).padStart(3, '0')}: {m!.name || '—'}</option>
                ))}
              </select>
            </Field>
            <Field label="X">
              <input type="number" min={0} value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Y">
              <input type="number" min={0} value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label="Direction">
              <select value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value))} className={selectCls}>
                <option value={0}>Retain</option>
                <option value={2}>Down</option>
                <option value={4}>Left</option>
                <option value={6}>Right</option>
                <option value={8}>Up</option>
              </select>
            </Field>
            <Field label="Fade">
              <select value={Number(p[5] ?? 0)} onChange={(e) => setParam(5, Number(e.target.value))} className={selectCls}>
                <option value={0}>Black</option>
                <option value={1}>White</option>
                <option value={2}>None</option>
              </select>
            </Field>
          </div>
        );

      case 205: { // Set Movement Route
        const route = (p[1] as MVMoveRoute) ?? { list: [{ code: 0 }], repeat: false, skippable: false, wait: true };
        const steps = route.list.filter((c) => c.code !== 0).length;
        return (
          <div className="space-y-3">
            <Field label="Target">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={-1}>Player (-1)</option>
                <option value={0}>This Event (0)</option>
                {(refs.mapEvents ?? []).map((ev) => (
                  <option key={ev.id} value={ev.id}>#{ev.id}: {ev.name}</option>
                ))}
              </select>
            </Field>
            <button
              type="button"
              onClick={() => setRouteModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/20"
            >
              <Route className="h-4 w-4" />
              {t('events.editMoveRoute')} ({steps} steps)
            </button>
            {routeModalOpen && (
              <MoveRouteEditorModal
                projectId={refs.projectId}
                value={route}
                onClose={() => setRouteModalOpen(false)}
                onSave={(nextRoute) => {
                  setParam(1, nextRoute);
                  setRouteModalOpen(false);
                }}
              />
            )}
          </div>
        );
      }

      case 223: { // Tint Screen
        const tone = Array.isArray(p[0]) ? p[0].map(Number) : [0, 0, 0, 0];
        return (
          <div className="space-y-3">
            {['Red', 'Green', 'Blue', 'Gray'].map((lbl, idx) => (
              <label key={lbl} className="flex items-center gap-3 text-xs text-slate-300">
                <span className="w-12">{lbl}</span>
                <input
                  type="range"
                  min={idx === 3 ? 0 : -255}
                  max={255}
                  value={tone[idx] ?? 0}
                  onChange={(e) => {
                    const nextTone = [...tone];
                    nextTone[idx] = Number(e.target.value);
                    setParam(0, nextTone);
                  }}
                  className="flex-1 accent-indigo-500"
                />
                <span className="w-10 text-right font-mono">{tone[idx] ?? 0}</span>
              </label>
            ))}
            <div className="flex items-center gap-4">
              <Field label="Duration (frames)">
                <input type="number" min={1} value={Number(p[1] ?? 60)} onChange={(e) => setParam(1, Math.max(1, Number(e.target.value) || 1))} className={`${inputCls} w-28 font-mono`} />
              </Field>
              <label className="mt-4 flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" />
                Wait for Completion
              </label>
            </div>
          </div>
        );
      }

      case 230: // Wait
        return (
          <Field label={`Frames (${((Number(p[0] ?? 0)) / 60).toFixed(2)}s)`}>
            <input type="number" min={1} value={Number(p[0] ?? 60)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={`${inputCls} w-40 font-mono`} />
          </Field>
        );

      case 231: // Show Picture
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[100px_1fr]">
              <Field label="Picture #">
                <input type="number" min={1} max={100} value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={`${inputCls} font-mono`} />
              </Field>
              <Field label="Image">
                <ImagePickerButton
                  projectId={refs.projectId}
                  category="pictures"
                  name={String(p[1] ?? '')}
                  onChange={(name) => setParam(1, name)}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Origin">
                <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Upper Left</option>
                  <option value={1}>Center</option>
                </select>
              </Field>
              <Field label="X">
                <input type="number" value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
              </Field>
              <Field label="Y">
                <input type="number" value={Number(p[5] ?? 0)} onChange={(e) => setParam(5, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
              </Field>
              <Field label="Opacity (0-255)">
                <input type="number" min={0} max={255} value={Number(p[8] ?? 255)} onChange={(e) => setParam(8, Number(e.target.value) || 0)} className={`${inputCls} font-mono`} />
              </Field>
            </div>
          </div>
        );

      case 235: // Erase Picture
        return (
          <Field label="Picture #">
            <input type="number" min={1} max={100} value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={`${inputCls} w-32 font-mono`} />
          </Field>
        );

      case 241:
      case 245:
      case 249:
      case 250: {
        const cat = draft.code === 241 ? 'bgm' : draft.code === 245 ? 'bgs' : draft.code === 249 ? 'me' : 'se';
        return (
          <Field label={cat.toUpperCase()}>
            <AudioPickerButton
              projectId={refs.projectId}
              category={cat}
              value={(p[0] as MVAudioFile) ?? { name: '', volume: 90, pitch: 100, pan: 0 }}
              onChange={(audio) => setParam(0, audio)}
            />
          </Field>
        );
      }

      case 242: // Fadeout BGM
        return (
          <Field label="Duration (seconds)">
            <input type="number" min={1} value={Number(p[0] ?? 10)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={`${inputCls} w-32 font-mono`} />
          </Field>
        );

      case 355: // Script
        return (
          <Field label="JavaScript">
            <textarea
              rows={6}
              spellCheck={false}
              value={(draft.lines ?? [String(p[0] ?? '')]).join('\n')}
              onChange={(e) => {
                const lines = e.target.value.split('\n');
                setDraft({ ...draft, lines, parameters: [lines[0] ?? ''] });
              }}
              className={`${inputCls} font-mono`}
            />
          </Field>
        );

      case 211: // Change Transparency
        return (
          <Field label="Transparency">
            <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              <option value={0}>ON (Transparent)</option>
              <option value={1}>OFF (Normal)</option>
            </select>
          </Field>
        );

      case 212: // Show Animation
      case 213: // Show Balloon Icon
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Character">
                <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                  <option value={-1}>Player</option>
                  <option value={0}>This Event</option>
                  {(refs.mapEvents ?? []).map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      #{ev.id} {ev.name}
                    </option>
                  ))}
                </select>
              </Field>
              {draft.code === 212 ? (
                <Field label="Animation ID">
                  <input type="number" min={1} value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
                </Field>
              ) : (
                <Field label="Balloon Icon">
                  <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                    {['Exclamation', 'Question', 'Music Note', 'Heart', 'Anger', 'Sweat', 'Cobweb', 'Silence', 'Light Bulb', 'Zzz'].map((label, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {idx + 1}: {label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" />
              Wait for completion
            </label>
          </div>
        );

      case 224: { // Flash Screen
        const col = Array.isArray(p[0]) ? p[0].map(Number) : [255, 255, 255, 170];
        const setCol = (idx: number, val: number) => {
          const next = [...col];
          next[idx] = val;
          setParam(0, next);
        };
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-4 gap-2">
              {['Red (0–255)', 'Green (0–255)', 'Blue (0–255)', 'Intensity (0–255)'].map((lbl, idx) => (
                <Field key={lbl} label={lbl}>
                  <input type="number" min={0} max={255} value={col[idx] ?? 0} onChange={(e) => setCol(idx, Math.max(0, Math.min(255, Number(e.target.value) || 0)))} className={inputCls} />
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Field label="Duration (frames)">
                <input type="number" min={1} max={999} value={Number(p[1] ?? 60)} onChange={(e) => setParam(1, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
              <label className="mt-4 flex items-center gap-2">
                <input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" />
                Wait for completion
              </label>
            </div>
          </div>
        );
      }

      case 225: // Shake Screen
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Power (1–9)">
                <input type="number" min={1} max={9} value={Number(p[0] ?? 5)} onChange={(e) => setParam(0, Math.max(1, Math.min(9, Number(e.target.value) || 1)))} className={inputCls} />
              </Field>
              <Field label="Speed (1–9)">
                <input type="number" min={1} max={9} value={Number(p[1] ?? 5)} onChange={(e) => setParam(1, Math.max(1, Math.min(9, Number(e.target.value) || 1)))} className={inputCls} />
              </Field>
              <Field label="Duration (frames)">
                <input type="number" min={1} max={999} value={Number(p[2] ?? 60)} onChange={(e) => setParam(2, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[3])} onChange={(e) => setParam(3, e.target.checked)} className="accent-indigo-500" />
              Wait for completion
            </label>
          </div>
        );

      case 232: // Move Picture
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Picture #">
                <input type="number" min={1} max={100} value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
              <Field label="Origin">
                <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Upper Left</option>
                  <option value={1}>Center</option>
                </select>
              </Field>
              <Field label="Designation">
                <select value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Direct</option>
                  <option value={1}>Variables</option>
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <Field label={p[3] === 1 ? 'X Var ID' : 'X'}>
                <input type="number" value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value) || 0)} className={inputCls} />
              </Field>
              <Field label={p[3] === 1 ? 'Y Var ID' : 'Y'}>
                <input type="number" value={Number(p[5] ?? 0)} onChange={(e) => setParam(5, Number(e.target.value) || 0)} className={inputCls} />
              </Field>
              <Field label="Scale X %">
                <input type="number" value={Number(p[6] ?? 100)} onChange={(e) => setParam(6, Number(e.target.value) || 100)} className={inputCls} />
              </Field>
              <Field label="Scale Y %">
                <input type="number" value={Number(p[7] ?? 100)} onChange={(e) => setParam(7, Number(e.target.value) || 100)} className={inputCls} />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Opacity (0–255)">
                <input type="number" min={0} max={255} value={Number(p[8] ?? 255)} onChange={(e) => setParam(8, Math.max(0, Math.min(255, Number(e.target.value) || 0)))} className={inputCls} />
              </Field>
              <Field label="Blend Mode">
                <select value={Number(p[9] ?? 0)} onChange={(e) => setParam(9, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Normal</option>
                  <option value={1}>Additive</option>
                  <option value={2}>Multiply</option>
                  <option value={3}>Screen</option>
                </select>
              </Field>
              <Field label="Duration (frames)">
                <input type="number" min={1} max={999} value={Number(p[10] ?? 60)} onChange={(e) => setParam(10, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[11])} onChange={(e) => setParam(11, e.target.checked)} className="accent-indigo-500" />
              Wait for completion
            </label>
          </div>
        );

      case 233: // Rotate Picture
        return (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <Field label="Picture #">
              <input type="number" min={1} max={100} value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
            </Field>
            <Field label="Speed (-90..90)">
              <input type="number" min={-90} max={90} value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Math.max(-90, Math.min(90, Number(e.target.value) || 0)))} className={inputCls} />
            </Field>
          </div>
        );

      case 234: { // Tint Picture
        const tone = Array.isArray(p[1]) ? p[1].map(Number) : [0, 0, 0, 0];
        const setTone = (idx: number, val: number) => {
          const next = [...tone];
          next[idx] = val;
          setParam(1, next);
        };
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Picture #">
                <input type="number" min={1} max={100} value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
              <Field label="Duration (frames)">
                <input type="number" min={1} max={999} value={Number(p[2] ?? 60)} onChange={(e) => setParam(2, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </Field>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {['Red (-255..255)', 'Green (-255..255)', 'Blue (-255..255)', 'Gray (0..255)'].map((lbl, idx) => (
                <Field key={lbl} label={lbl}>
                  <input type="number" min={idx === 3 ? 0 : -255} max={255} value={tone[idx] ?? 0} onChange={(e) => setTone(idx, Number(e.target.value) || 0)} className={inputCls} />
                </Field>
              ))}
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[3])} onChange={(e) => setParam(3, e.target.checked)} className="accent-indigo-500" />
              Wait for completion
            </label>
          </div>
        );
      }

      case 236: // Set Weather Effect
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Weather Type">
                <select value={String(p[0] ?? 'none')} onChange={(e) => setParam(0, e.target.value)} className={selectCls}>
                  <option value="none">None</option>
                  <option value="rain">Rain</option>
                  <option value="storm">Storm</option>
                  <option value="snow">Snow</option>
                </select>
              </Field>
              <Field label="Power (1–9)">
                <input type="number" min={1} max={9} value={Number(p[1] ?? 5)} onChange={(e) => setParam(1, Math.max(1, Math.min(9, Number(e.target.value) || 1)))} className={inputCls} />
              </Field>
              <Field label="Duration (frames)">
                <input type="number" min={0} max={999} value={Number(p[2] ?? 60)} onChange={(e) => setParam(2, Math.max(0, Number(e.target.value) || 0))} className={inputCls} />
              </Field>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[3])} onChange={(e) => setParam(3, e.target.checked)} className="accent-indigo-500" />
              Wait for completion
            </label>
          </div>
        );

      case 246: // Fadeout BGS
        return (
          <Field label="Duration (seconds)">
            <input type="number" min={1} max={60} value={Number(p[0] ?? 10)} onChange={(e) => setParam(0, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
          </Field>
        );

      case 311: // Change HP
      case 312: // Change MP
        return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target Mode">
                <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Fixed</option>
                  <option value={1}>Variable</option>
                </select>
              </Field>
              {p[0] === 1 ? (
                <Field label="Actor Variable">
                  <VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} />
                </Field>
              ) : (
                <Field label="Actor">
                  <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                    <option value={0}>Entire Party</option>
                    {(refs.actors ?? []).slice(1).map((a) => a && (
                      <option key={a.id} value={a.id}>#{a.id} {a.name}</option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Operation">
                <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Increase (+)</option>
                  <option value={1}>Decrease (-)</option>
                </select>
              </Field>
              <Field label="Operand">
                <select value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Constant</option>
                  <option value={1}>Variable</option>
                </select>
              </Field>
              {p[3] === 1 ? (
                <Field label="Value Variable">
                  <VarSelect value={Number(p[4] ?? 1)} variables={variables} onChange={(v) => setParam(4, v)} />
                </Field>
              ) : (
                <Field label="Amount">
                  <input type="number" min={1} value={Number(p[4] ?? 100)} onChange={(e) => setParam(4, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
                </Field>
              )}
            </div>
            {draft.code === 311 && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(p[5])} onChange={(e) => setParam(5, e.target.checked)} className="accent-indigo-500" />
                Allow Knock Out
              </label>
            )}
          </div>
        );

      case 313: // Change State
        return (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <Field label="Target Mode">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={0}>Fixed</option>
                <option value={1}>Variable</option>
              </select>
            </Field>
            {p[0] === 1 ? (
              <Field label="Actor Variable">
                <VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} />
              </Field>
            ) : (
              <Field label="Actor">
                <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Entire Party</option>
                  {(refs.actors ?? []).slice(1).map((a) => a && (
                    <option key={a.id} value={a.id}>#{a.id} {a.name}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Operation">
              <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                <option value={0}>Add</option>
                <option value={1}>Remove</option>
              </select>
            </Field>
            <Field label="State">
              <select value={Number(p[3] ?? 1)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                {(refs.states ?? []).slice(1).map((st) => st && (
                  <option key={st.id} value={st.id}>#{st.id} {st.name}</option>
                ))}
              </select>
            </Field>
          </div>
        );

      case 314: // Recover All
        return (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <Field label="Target Mode">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={0}>Fixed</option>
                <option value={1}>Variable</option>
              </select>
            </Field>
            {p[0] === 1 ? (
              <Field label="Actor Variable">
                <VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} />
              </Field>
            ) : (
              <Field label="Actor">
                <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                  <option value={0}>Entire Party</option>
                  {(refs.actors ?? []).slice(1).map((a) => a && (
                    <option key={a.id} value={a.id}>#{a.id} {a.name}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        );

      case 356: // Plugin Command
        return (
          <Field label="Plugin Command">
            <input type="text" value={String(p[0] ?? '')} onChange={(e) => setParam(0, e.target.value)} className={`${inputCls} font-mono`} />
          </Field>
        );

      case 112:
      case 113:
      case 115:
      case 206:
      case 214:
      case 217:
      case 221:
      case 222:
      case 243:
      case 244:
      case 251:
      case 340:
      case 351:
      case 352:
      case 353:
      case 354:
        return <p className="text-xs text-slate-400">{t('events.noParams')}</p>;
      default: {
        const extra = renderExtraCommandForm(draft, refs, setDraft, setParam);
        if (extra !== null) return extra;
        return <p className="text-xs text-slate-400">{t('events.noParams')}</p>;
      }
    }
  };

  return (
    <Modal title={`${def[locale]} (${draft.code})`} onClose={onClose} wide>
      <div className="space-y-4">
        {renderForm()}
        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
            {t('app.cancel')}
          </button>
          {def.implemented && (
            <button
              type="button"
              onClick={() => onSave(draft)}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('picker.apply')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="mb-1 block text-[11px] font-medium text-slate-400">{label}</label>
      {children}
    </div>
  );
}

function SwitchSelect({ value, switches, onChange }: { value: number; switches: string[]; onChange: (id: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={selectCls}>
      {switches.slice(1).map((n, i) => (
        <option key={i + 1} value={i + 1}>
          {String(i + 1).padStart(4, '0')}: {n || '—'}
        </option>
      ))}
    </select>
  );
}

function VarSelect({ value, variables, onChange }: { value: number; variables: string[]; onChange: (id: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={selectCls}>
      {variables.slice(1).map((n, i) => (
        <option key={i + 1} value={i + 1}>
          {String(i + 1).padStart(4, '0')}: {n || '—'}
        </option>
      ))}
    </select>
  );
}
