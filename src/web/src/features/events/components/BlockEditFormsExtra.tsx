import { Plus, Trash2 } from 'lucide-react';
import { AudioPickerButton } from '../../../components/pickers/AudioPicker';
import { BattlerPickerButton } from '../../../components/pickers/BattlerPicker';
import { CharacterPickerButton } from '../../../components/pickers/CharacterPicker';
import { FacePickerButton } from '../../../components/pickers/FacePicker';
import { ImagePickerButton } from '../../../components/pickers/ImagePicker';
import type { MVAudioFile } from '../../database/types';
import type { EventBlock, EventReferenceData, ShopGood } from '../types';

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500';
const selectCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500';

const VEHICLES = ['Boat', 'Ship', 'Airship'];
const PARAMS = ['Max HP', 'Max MP', 'Attack', 'Defense', 'M.Attack', 'M.Defense', 'Agility', 'Luck'];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-slate-400">{label}</label>
      {children}
    </div>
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

function ActorSelect({ value, refs, allowParty = false, onChange }: { value: number; refs: EventReferenceData; allowParty?: boolean; onChange: (id: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={selectCls}>
      {allowParty && <option value={0}>Entire Party</option>}
      {(refs.actors ?? []).slice(1).map((a) => a && (
        <option key={a.id} value={a.id}>#{a.id} {a.name}</option>
      ))}
    </select>
  );
}

function EnemyIndexSelect({ value, allowEntire = false, onChange }: { value: number; allowEntire?: boolean; onChange: (idx: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={selectCls}>
      {allowEntire && <option value={-1}>Entire Troop</option>}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <option key={i} value={i}>Enemy #{i + 1}</option>
      ))}
    </select>
  );
}

/**
 * Renders visual parameter forms for the remaining 46 MV 1.6.3 event commands (v1.0.0 100% coverage).
 * Returns null if the code is already handled directly inside BlockEditModal.
 */
export function renderExtraCommandForm(
  draft: EventBlock,
  refs: EventReferenceData,
  setDraft: (next: EventBlock) => void,
  setParam: (idx: number, val: unknown) => void,
): React.ReactNode | null {
  const p = draft.parameters;
  const variables = refs.system?.variables ?? [];
  const mapInfos = refs.mapInfos ?? [];

  switch (draft.code) {
    case 105: // Show Scrolling Text
      return (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <Field label="Speed (1–8)">
              <input type="number" min={1} max={8} value={Number(p[0] ?? 2)} onChange={(e) => setParam(0, Math.max(1, Math.min(8, Number(e.target.value) || 2)))} className={inputCls} />
            </Field>
            <label className="mt-4 flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[1])} onChange={(e) => setParam(1, e.target.checked)} className="accent-indigo-500" />
              No Fast Forward
            </label>
          </div>
          <Field label="Scrolling Text">
            <textarea
              rows={5}
              value={(draft.lines ?? ['']).join('\n')}
              onChange={(e) => setDraft({ ...draft, lines: e.target.value.split('\n') })}
              className={`${inputCls} font-mono`}
            />
          </Field>
        </div>
      );

    case 124: // Control Timer
      return (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <Field label="Operation">
            <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              <option value={0}>Start</option>
              <option value={1}>Stop</option>
            </select>
          </Field>
          {Number(p[0] ?? 0) === 0 && (
            <Field label="Duration (seconds)">
              <input type="number" min={1} max={5999} value={Number(p[1] ?? 60)} onChange={(e) => setParam(1, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
            </Field>
          )}
        </div>
      );

    case 132: // Change Battle BGM
    case 133: // Change Victory ME
    case 139: { // Change Defeat ME
      const cat = draft.code === 132 ? 'bgm' : 'me';
      const audio = (p[0] as MVAudioFile) ?? { name: '', volume: 90, pitch: 100, pan: 0 };
      return (
        <Field label={draft.code === 132 ? 'Battle BGM' : draft.code === 133 ? 'Victory ME' : 'Defeat ME'}>
          <AudioPickerButton projectId={refs.projectId} category={cat} value={audio} onChange={(next) => setParam(0, next)} />
        </Field>
      );
    }

    case 134: // Save Access
    case 135: // Menu Access
    case 136: // Encounter Disable
    case 137: // Formation Access
      return (
        <Field label="Setting">
          <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
            <option value={0}>Disable</option>
            <option value={1}>Enable</option>
          </select>
        </Field>
      );

    case 138: { // Change Window Color
      const tone = Array.isArray(p[0]) ? p[0].map(Number) : [0, 0, 0, 0];
      const setTone = (idx: number, val: number) => {
        const next = [tone[0] ?? 0, tone[1] ?? 0, tone[2] ?? 0, 0];
        next[idx] = val;
        setParam(0, next);
      };
      return (
        <div className="grid grid-cols-3 gap-3 text-xs">
          {['Red (-255..255)', 'Green (-255..255)', 'Blue (-255..255)'].map((lbl, idx) => (
            <Field key={lbl} label={lbl}>
              <input type="number" min={-255} max={255} value={tone[idx] ?? 0} onChange={(e) => setTone(idx, Math.max(-255, Math.min(255, Number(e.target.value) || 0)))} className={inputCls} />
            </Field>
          ))}
        </div>
      );
    }

    case 140: { // Change Vehicle BGM
      const audio = (p[1] as MVAudioFile) ?? { name: '', volume: 90, pitch: 100, pan: 0 };
      return (
        <div className="space-y-3 text-xs">
          <Field label="Vehicle">
            <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              {VEHICLES.map((v, i) => <option key={v} value={i}>{v}</option>)}
            </select>
          </Field>
          <Field label="BGM">
            <AudioPickerButton projectId={refs.projectId} category="bgm" value={audio} onChange={(next) => setParam(1, next)} />
          </Field>
        </div>
      );
    }

    case 202: // Set Vehicle Location
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Vehicle">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                {VEHICLES.map((v, i) => <option key={v} value={i}>{v}</option>)}
              </select>
            </Field>
            <Field label="Designation">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Direct</option>
                <option value={1}>Variables</option>
              </select>
            </Field>
          </div>
          {p[1] === 1 ? (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Map ID Var"><VarSelect value={Number(p[2] ?? 1)} variables={variables} onChange={(v) => setParam(2, v)} /></Field>
              <Field label="X Var"><VarSelect value={Number(p[3] ?? 1)} variables={variables} onChange={(v) => setParam(3, v)} /></Field>
              <Field label="Y Var"><VarSelect value={Number(p[4] ?? 1)} variables={variables} onChange={(v) => setParam(4, v)} /></Field>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Map">
                <select value={Number(p[2] ?? 1)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                  {mapInfos.filter(Boolean).map((m) => m && <option key={m.id} value={m.id}>#{m.id} {m.name}</option>)}
                </select>
              </Field>
              <Field label="X"><input type="number" min={0} value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
              <Field label="Y"><input type="number" min={0} value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
            </div>
          )}
        </div>
      );

    case 203: // Set Event Location
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Character">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={0}>This Event</option>
                {(refs.mapEvents ?? []).map((ev) => <option key={ev.id} value={ev.id}>#{ev.id} {ev.name}</option>)}
              </select>
            </Field>
            <Field label="Mode">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Direct</option>
                <option value={1}>Variables</option>
                <option value={2}>Exchange with Event</option>
              </select>
            </Field>
          </div>
          {p[1] === 0 && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="X"><input type="number" min={0} value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
              <Field label="Y"><input type="number" min={0} value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
            </div>
          )}
          {p[1] === 1 && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="X Var"><VarSelect value={Number(p[2] ?? 1)} variables={variables} onChange={(v) => setParam(2, v)} /></Field>
              <Field label="Y Var"><VarSelect value={Number(p[3] ?? 1)} variables={variables} onChange={(v) => setParam(3, v)} /></Field>
            </div>
          )}
          {p[1] === 2 && (
            <Field label="Other Event">
              <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                <option value={0}>This Event</option>
                {(refs.mapEvents ?? []).map((ev) => <option key={ev.id} value={ev.id}>#{ev.id} {ev.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Direction">
            <select value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value))} className={selectCls}>
              <option value={0}>Retain</option>
              <option value={2}>Down</option>
              <option value={4}>Left</option>
              <option value={6}>Right</option>
              <option value={8}>Up</option>
            </select>
          </Field>
        </div>
      );

    case 204: // Scroll Map
      return (
        <div className="grid grid-cols-3 gap-3 text-xs">
          <Field label="Direction">
            <select value={Number(p[0] ?? 2)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              <option value={2}>Down</option>
              <option value={4}>Left</option>
              <option value={6}>Right</option>
              <option value={8}>Up</option>
            </select>
          </Field>
          <Field label="Distance (tiles)">
            <input type="number" min={1} max={100} value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
          </Field>
          <Field label="Speed (1–6)">
            <select value={Number(p[2] ?? 4)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
              {[1, 2, 3, 4, 5, 6].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>
      );

    case 216: // Change Player Followers
      return (
        <Field label="Followers">
          <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
            <option value={0}>ON (Show)</option>
            <option value={1}>OFF (Hide)</option>
          </select>
        </Field>
      );

    case 261: // Play Movie
      return (
        <Field label="Movie filename (in /movies/, without extension)">
          <input type="text" value={String(p[0] ?? '')} onChange={(e) => setParam(0, e.target.value)} placeholder="Opening" className={`${inputCls} font-mono`} />
        </Field>
      );

    case 281: // Change Map Display Name
      return (
        <Field label="Display Name">
          <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
            <option value={0}>ON</option>
            <option value={1}>OFF</option>
          </select>
        </Field>
      );

    case 282: // Change Tileset
      return (
        <Field label="Tileset">
          <select value={Number(p[0] ?? 1)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
            {(refs.tilesets ?? []).slice(1).map((ts) => ts && (
              <option key={ts.id} value={ts.id}>#{ts.id} {ts.name}</option>
            ))}
          </select>
        </Field>
      );

    case 283: // Change Battle Back
      return (
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <Field label="Battleback 1">
            <ImagePickerButton projectId={refs.projectId} category="battlebacks1" name={String(p[0] ?? '')} onChange={(v) => setParam(0, v)} />
          </Field>
          <Field label="Battleback 2">
            <ImagePickerButton projectId={refs.projectId} category="battlebacks2" name={String(p[1] ?? '')} onChange={(v) => setParam(1, v)} />
          </Field>
        </div>
      );

    case 284: // Change Parallax
      return (
        <div className="space-y-3 text-xs">
          <Field label="Parallax Image">
            <ImagePickerButton projectId={refs.projectId} category="parallaxes" name={String(p[0] ?? '')} onChange={(v) => setParam(0, v)} />
          </Field>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(p[1])} onChange={(e) => setParam(1, e.target.checked)} className="accent-indigo-500" /> Loop Horizontally</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" /> Loop Vertically</label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Scroll X"><input type="number" value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value) || 0)} className={inputCls} /></Field>
            <Field label="Scroll Y"><input type="number" value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value) || 0)} className={inputCls} /></Field>
          </div>
        </div>
      );

    case 285: // Get Location Info
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Store in Variable"><VarSelect value={Number(p[0] ?? 1)} variables={variables} onChange={(v) => setParam(0, v)} /></Field>
            <Field label="Info Type">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Terrain Tag</option>
                <option value={1}>Event ID</option>
                <option value={2}>Tile ID (Layer 1)</option>
                <option value={3}>Tile ID (Layer 2)</option>
                <option value={4}>Tile ID (Layer 3)</option>
                <option value={5}>Tile ID (Layer 4)</option>
                <option value={6}>Region ID</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Designation">
              <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                <option value={0}>Direct</option>
                <option value={1}>Variables</option>
              </select>
            </Field>
            {p[2] === 1 ? (
              <>
                <Field label="X Var"><VarSelect value={Number(p[3] ?? 1)} variables={variables} onChange={(v) => setParam(3, v)} /></Field>
                <Field label="Y Var"><VarSelect value={Number(p[4] ?? 1)} variables={variables} onChange={(v) => setParam(4, v)} /></Field>
              </>
            ) : (
              <>
                <Field label="X"><input type="number" min={0} value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
                <Field label="Y"><input type="number" min={0} value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
              </>
            )}
          </div>
        </div>
      );

    case 301: // Battle Processing
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Troop Selection">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={0}>Direct Designation</option>
                <option value={1}>Designation with Variable</option>
                <option value={2}>Same as Random Encounter</option>
              </select>
            </Field>
            {p[0] === 0 && (
              <Field label="Troop">
                <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                  {(refs.troops ?? []).slice(1).map((tr) => tr && <option key={tr.id} value={tr.id}>#{tr.id} {tr.name}</option>)}
                </select>
              </Field>
            )}
            {p[0] === 1 && (
              <Field label="Troop Variable"><VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} /></Field>
            )}
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" /> Can Escape</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(p[3])} onChange={(e) => setParam(3, e.target.checked)} className="accent-indigo-500" /> Can Lose</label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(draft.hasBattleBranches)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    hasBattleBranches: e.target.checked,
                    winBlocks: draft.winBlocks ?? [],
                    escapeBlocks: draft.escapeBlocks ?? [],
                    loseBlocks: draft.loseBlocks ?? [],
                  })
                }
                className="accent-indigo-500"
              />
              Enable Win/Escape/Lose Branches (601–604)
            </label>
          </div>
        </div>
      );

    case 302: { // Shop Processing
      const goods: ShopGood[] =
        draft.shopGoods && draft.shopGoods.length > 0
          ? draft.shopGoods
          : [{ type: Number(p[0] ?? 0), id: Number(p[1] ?? 1), priceType: Number(p[2] ?? 0), price: Number(p[3] ?? 0) }];
      const setGoods = (next: ShopGood[]) => {
        const first = next[0] ?? { type: 0, id: 1, priceType: 0, price: 0 };
        setDraft({
          ...draft,
          shopGoods: next,
          parameters: [first.type, first.id, first.priceType, first.price, Boolean(p[4])],
        });
      };
      const itemsForType = (t: number) =>
        t === 1 ? (refs.weapons ?? []) : t === 2 ? (refs.armors ?? []) : (refs.items ?? []);
      return (
        <div className="space-y-3 text-xs">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={Boolean(p[4])} onChange={(e) => setParam(4, e.target.checked)} className="accent-indigo-500" />
            Purchase Only
          </label>
          <div className="space-y-1.5">
            {goods.map((g, idx) => (
              <div key={idx} className="grid grid-cols-[100px_1fr_95px_85px_28px] items-center gap-1.5">
                <select
                  value={g.type}
                  onChange={(e) => {
                    const next = [...goods];
                    next[idx] = { ...g, type: Number(e.target.value), id: 1 };
                    setGoods(next);
                  }}
                  className={selectCls}
                >
                  <option value={0}>Item</option>
                  <option value={1}>Weapon</option>
                  <option value={2}>Armor</option>
                </select>
                <select
                  value={g.id}
                  onChange={(e) => {
                    const next = [...goods];
                    next[idx] = { ...g, id: Number(e.target.value) };
                    setGoods(next);
                  }}
                  className={selectCls}
                >
                  {itemsForType(g.type).slice(1).map((it) => it && (
                    <option key={it.id} value={it.id}>#{it.id} {it.name}</option>
                  ))}
                </select>
                <select
                  value={g.priceType}
                  onChange={(e) => {
                    const next = [...goods];
                    next[idx] = { ...g, priceType: Number(e.target.value) };
                    setGoods(next);
                  }}
                  className={selectCls}
                >
                  <option value={0}>Std Price</option>
                  <option value={1}>Custom</option>
                </select>
                <input
                  type="number"
                  min={0}
                  disabled={g.priceType === 0}
                  value={g.price}
                  onChange={(e) => {
                    const next = [...goods];
                    next[idx] = { ...g, price: Math.max(0, Number(e.target.value) || 0) };
                    setGoods(next);
                  }}
                  className={`${inputCls} disabled:opacity-40`}
                />
                <button
                  type="button"
                  disabled={goods.length <= 1}
                  onClick={() => setGoods(goods.filter((_, i) => i !== idx))}
                  className="rounded p-1 text-rose-400 hover:bg-rose-500/15 disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setGoods([...goods, { type: 0, id: 1, priceType: 0, price: 0 }])}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-indigo-500"
          >
            <Plus className="h-3 w-3" /> Add Shop Item
          </button>
        </div>
      );
    }

    case 303: // Name Input Processing
      return (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <Field label="Actor"><ActorSelect value={Number(p[0] ?? 1)} refs={refs} onChange={(v) => setParam(0, v)} /></Field>
          <Field label="Max Characters"><input type="number" min={1} max={16} value={Number(p[1] ?? 8)} onChange={(e) => setParam(1, Math.max(1, Math.min(16, Number(e.target.value) || 8)))} className={inputCls} /></Field>
        </div>
      );

    case 315: // Change EXP
    case 316: // Change Level
    case 326: // Change TP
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
              <Field label="Actor Variable"><VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} /></Field>
            ) : (
              <Field label="Actor"><ActorSelect value={Number(p[1] ?? 0)} refs={refs} allowParty onChange={(v) => setParam(1, v)} /></Field>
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
              <Field label="Value Variable"><VarSelect value={Number(p[4] ?? 1)} variables={variables} onChange={(v) => setParam(4, v)} /></Field>
            ) : (
              <Field label="Amount"><input type="number" min={1} value={Number(p[4] ?? 1)} onChange={(e) => setParam(4, Math.max(1, Number(e.target.value) || 1))} className={inputCls} /></Field>
            )}
          </div>
          {(draft.code === 315 || draft.code === 316) && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[5])} onChange={(e) => setParam(5, e.target.checked)} className="accent-indigo-500" />
              Show Level Up
            </label>
          )}
        </div>
      );

    case 317: // Change Parameter
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <Field label="Target Mode">
              <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
                <option value={0}>Fixed</option>
                <option value={1}>Variable</option>
              </select>
            </Field>
            {p[0] === 1 ? (
              <Field label="Actor Var"><VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} /></Field>
            ) : (
              <Field label="Actor"><ActorSelect value={Number(p[1] ?? 0)} refs={refs} allowParty onChange={(v) => setParam(1, v)} /></Field>
            )}
            <Field label="Parameter">
              <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                {PARAMS.map((lbl, i) => <option key={lbl} value={i}>{lbl}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Operation">
              <select value={Number(p[3] ?? 0)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
                <option value={0}>Increase (+)</option>
                <option value={1}>Decrease (-)</option>
              </select>
            </Field>
            <Field label="Operand">
              <select value={Number(p[4] ?? 0)} onChange={(e) => setParam(4, Number(e.target.value))} className={selectCls}>
                <option value={0}>Constant</option>
                <option value={1}>Variable</option>
              </select>
            </Field>
            {p[4] === 1 ? (
              <Field label="Value Var"><VarSelect value={Number(p[5] ?? 1)} variables={variables} onChange={(v) => setParam(5, v)} /></Field>
            ) : (
              <Field label="Amount"><input type="number" min={1} value={Number(p[5] ?? 1)} onChange={(e) => setParam(5, Math.max(1, Number(e.target.value) || 1))} className={inputCls} /></Field>
            )}
          </div>
        </div>
      );

    case 318: // Change Skill
      return (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <Field label="Target Mode">
            <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              <option value={0}>Fixed</option>
              <option value={1}>Variable</option>
            </select>
          </Field>
          {p[0] === 1 ? (
            <Field label="Actor Var"><VarSelect value={Number(p[1] ?? 1)} variables={variables} onChange={(v) => setParam(1, v)} /></Field>
          ) : (
            <Field label="Actor"><ActorSelect value={Number(p[1] ?? 0)} refs={refs} allowParty onChange={(v) => setParam(1, v)} /></Field>
          )}
          <Field label="Operation">
            <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
              <option value={0}>Learn</option>
              <option value={1}>Forget</option>
            </select>
          </Field>
          <Field label="Skill">
            <select value={Number(p[3] ?? 1)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
              {(refs.skills ?? []).slice(1).map((sk) => sk && <option key={sk.id} value={sk.id}>#{sk.id} {sk.name}</option>)}
            </select>
          </Field>
        </div>
      );

    case 319: { // Change Equipment
      const slot = Number(p[1] ?? 1);
      const equipList = slot === 1 ? (refs.weapons ?? []) : (refs.armors ?? []);
      return (
        <div className="grid grid-cols-3 gap-3 text-xs">
          <Field label="Actor"><ActorSelect value={Number(p[0] ?? 1)} refs={refs} onChange={(v) => setParam(0, v)} /></Field>
          <Field label="Equip Slot">
            <select value={slot} onChange={(e) => {
              const next = [...p];
              next[1] = Number(e.target.value);
              next[2] = 0;
              setDraft({ ...draft, parameters: next });
            }} className={selectCls}>
              {(refs.system?.equipTypes ?? ['', 'Weapon', 'Shield', 'Head', 'Body', 'Accessory']).slice(1).map((et, i) => (
                <option key={i + 1} value={i + 1}>{i + 1}: {et || `Slot ${i + 1}`}</option>
              ))}
            </select>
          </Field>
          <Field label="Equipment">
            <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
              <option value={0}>(None)</option>
              {equipList.slice(1).map((it) => it && <option key={it.id} value={it.id}>#{it.id} {it.name}</option>)}
            </select>
          </Field>
        </div>
      );
    }

    case 320: // Change Name
    case 324: // Change Nickname
    case 325: // Change Profile
      return (
        <div className="space-y-3 text-xs">
          <Field label="Actor"><ActorSelect value={Number(p[0] ?? 1)} refs={refs} onChange={(v) => setParam(0, v)} /></Field>
          {draft.code === 325 ? (
            <Field label="Profile">
              <textarea rows={3} value={String(p[1] ?? '')} onChange={(e) => setParam(1, e.target.value)} className={inputCls} />
            </Field>
          ) : (
            <Field label={draft.code === 320 ? 'New Name' : 'New Nickname'}>
              <input type="text" value={String(p[1] ?? '')} onChange={(e) => setParam(1, e.target.value)} className={inputCls} />
            </Field>
          )}
        </div>
      );

    case 321: // Change Class
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Actor"><ActorSelect value={Number(p[0] ?? 1)} refs={refs} onChange={(v) => setParam(0, v)} /></Field>
            <Field label="Class">
              <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                {(refs.classes ?? []).slice(1).map((c) => c && <option key={c.id} value={c.id}>#{c.id} {c.name}</option>)}
              </select>
            </Field>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" />
            Save EXP and Level
          </label>
        </div>
      );

    case 322: // Change Actor Images
      return (
        <div className="space-y-3 text-xs">
          <Field label="Actor"><ActorSelect value={Number(p[0] ?? 1)} refs={refs} onChange={(v) => setParam(0, v)} /></Field>
          <div className="flex flex-wrap gap-4">
            <Field label="Character">
              <CharacterPickerButton
                projectId={refs.projectId}
                characterName={String(p[1] ?? '')}
                characterIndex={Number(p[2] ?? 0)}
                onChange={(name, idx) => {
                  const next = [...p];
                  next[1] = name;
                  next[2] = idx;
                  setDraft({ ...draft, parameters: next });
                }}
              />
            </Field>
            <Field label="Face">
              <FacePickerButton
                projectId={refs.projectId}
                faceName={String(p[3] ?? '')}
                faceIndex={Number(p[4] ?? 0)}
                onChange={(name, idx) => {
                  const next = [...p];
                  next[3] = name;
                  next[4] = idx;
                  setDraft({ ...draft, parameters: next });
                }}
              />
            </Field>
            <Field label="SV Battler">
              <BattlerPickerButton
                projectId={refs.projectId}
                category="sv_actors"
                name={String(p[5] ?? '')}
                onChange={(name) => setParam(5, name)}
              />
            </Field>
          </div>
        </div>
      );

    case 323: // Change Vehicle Image
      return (
        <div className="space-y-3 text-xs">
          <Field label="Vehicle">
            <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              {VEHICLES.map((v, i) => <option key={v} value={i}>{v}</option>)}
            </select>
          </Field>
          <Field label="Character">
            <CharacterPickerButton
              projectId={refs.projectId}
              characterName={String(p[1] ?? '')}
              characterIndex={Number(p[2] ?? 0)}
              onChange={(name, idx) => {
                const next = [...p];
                next[1] = name;
                next[2] = idx;
                setDraft({ ...draft, parameters: next });
              }}
            />
          </Field>
        </div>
      );

    case 331: // Change Enemy HP
    case 332: // Change Enemy MP
    case 342: // Change Enemy TP
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Enemy"><EnemyIndexSelect value={Number(p[0] ?? -1)} allowEntire onChange={(v) => setParam(0, v)} /></Field>
            <Field label="Operation">
              <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                <option value={0}>Increase (+)</option>
                <option value={1}>Decrease (-)</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Operand">
              <select value={Number(p[2] ?? 0)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
                <option value={0}>Constant</option>
                <option value={1}>Variable</option>
              </select>
            </Field>
            {p[2] === 1 ? (
              <Field label="Value Variable"><VarSelect value={Number(p[3] ?? 1)} variables={variables} onChange={(v) => setParam(3, v)} /></Field>
            ) : (
              <Field label="Amount"><input type="number" min={1} value={Number(p[3] ?? 100)} onChange={(e) => setParam(3, Math.max(1, Number(e.target.value) || 1))} className={inputCls} /></Field>
            )}
          </div>
          {draft.code === 331 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(p[4])} onChange={(e) => setParam(4, e.target.checked)} className="accent-indigo-500" />
              Allow Knock Out
            </label>
          )}
        </div>
      );

    case 333: // Change Enemy State
      return (
        <div className="grid grid-cols-3 gap-3 text-xs">
          <Field label="Enemy"><EnemyIndexSelect value={Number(p[0] ?? -1)} allowEntire onChange={(v) => setParam(0, v)} /></Field>
          <Field label="Operation">
            <select value={Number(p[1] ?? 0)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
              <option value={0}>Add</option>
              <option value={1}>Remove</option>
            </select>
          </Field>
          <Field label="State">
            <select value={Number(p[2] ?? 1)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
              {(refs.states ?? []).slice(1).map((st) => st && <option key={st.id} value={st.id}>#{st.id} {st.name}</option>)}
            </select>
          </Field>
        </div>
      );

    case 334: // Enemy Recover All
      return <Field label="Enemy"><EnemyIndexSelect value={Number(p[0] ?? -1)} allowEntire onChange={(v) => setParam(0, v)} /></Field>;

    case 335: // Enemy Appear
      return <Field label="Enemy"><EnemyIndexSelect value={Number(p[0] ?? 0)} onChange={(v) => setParam(0, v)} /></Field>;

    case 336: // Enemy Transform
      return (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <Field label="Enemy"><EnemyIndexSelect value={Number(p[0] ?? 0)} onChange={(v) => setParam(0, v)} /></Field>
          <Field label="Transform Into">
            <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
              {(refs.enemies ?? []).slice(1).map((en) => en && <option key={en.id} value={en.id}>#{en.id} {en.name}</option>)}
            </select>
          </Field>
        </div>
      );

    case 337: // Show Battle Animation
      return (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Enemy"><EnemyIndexSelect value={Number(p[0] ?? 0)} onChange={(v) => setParam(0, v)} /></Field>
            <Field label="Animation">
              <select value={Number(p[1] ?? 1)} onChange={(e) => setParam(1, Number(e.target.value))} className={selectCls}>
                {(refs.animations ?? []).slice(1).map((an) => an && <option key={an.id} value={an.id}>#{an.id} {an.name}</option>)}
              </select>
            </Field>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={Boolean(p[2])} onChange={(e) => setParam(2, e.target.checked)} className="accent-indigo-500" />
            All Enemies
          </label>
        </div>
      );

    case 339: // Force Action
      return (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <Field label="Subject Type">
            <select value={Number(p[0] ?? 0)} onChange={(e) => setParam(0, Number(e.target.value))} className={selectCls}>
              <option value={0}>Enemy</option>
              <option value={1}>Actor</option>
            </select>
          </Field>
          {p[0] === 1 ? (
            <Field label="Actor"><ActorSelect value={Number(p[1] ?? 1)} refs={refs} onChange={(v) => setParam(1, v)} /></Field>
          ) : (
            <Field label="Enemy"><EnemyIndexSelect value={Number(p[1] ?? 0)} onChange={(v) => setParam(1, v)} /></Field>
          )}
          <Field label="Skill">
            <select value={Number(p[2] ?? 1)} onChange={(e) => setParam(2, Number(e.target.value))} className={selectCls}>
              {(refs.skills ?? []).slice(1).map((sk) => sk && <option key={sk.id} value={sk.id}>#{sk.id} {sk.name}</option>)}
            </select>
          </Field>
          <Field label="Target Index">
            <select value={Number(p[3] ?? -1)} onChange={(e) => setParam(3, Number(e.target.value))} className={selectCls}>
              <option value={-2}>Last Target</option>
              <option value={-1}>Random</option>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <option key={i} value={i}>Index #{i + 1}</option>)}
            </select>
          </Field>
        </div>
      );

    default:
      return null;
  }
}
