import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/Modal';
import { AudioPickerButton } from '../../../components/pickers/AudioPicker';
import { useI18n } from '../../../i18n/I18nContext';
import type { MVAudioFile } from '../../database/types';
import type { MVMoveCommand, MVMoveRoute } from '../types';

const MOVE_CMD_NAMES: Record<number, { de: string; en: string }> = {
  1: { de: 'Nach unten', en: 'Move Down' },
  2: { de: 'Nach links', en: 'Move Left' },
  3: { de: 'Nach rechts', en: 'Move Right' },
  4: { de: 'Nach oben', en: 'Move Up' },
  5: { de: 'Unten links', en: 'Move Lower Left' },
  6: { de: 'Unten rechts', en: 'Move Lower Right' },
  7: { de: 'Oben links', en: 'Move Upper Left' },
  8: { de: 'Oben rechts', en: 'Move Upper Right' },
  9: { de: 'Zufällig', en: 'Move at Random' },
  10: { de: 'Zum Spieler', en: 'Move toward Player' },
  11: { de: 'Vom Spieler weg', en: 'Move away from Player' },
  12: { de: 'Schritt vorwärts', en: '1 Step Forward' },
  13: { de: 'Schritt zurück', en: '1 Step Backward' },
  15: { de: 'Warten (Frames)', en: 'Wait (Frames)' },
  16: { de: 'Drehen: Unten', en: 'Turn Down' },
  17: { de: 'Drehen: Links', en: 'Turn Left' },
  18: { de: 'Drehen: Rechts', en: 'Turn Right' },
  19: { de: 'Drehen: Oben', en: 'Turn Up' },
  20: { de: '90° rechts', en: 'Turn 90° Right' },
  21: { de: '90° links', en: 'Turn 90° Left' },
  22: { de: '180° drehen', en: 'Turn 180°' },
  27: { de: 'Schalter EIN', en: 'Switch ON' },
  28: { de: 'Schalter AUS', en: 'Switch OFF' },
  29: { de: 'Tempo ändern', en: 'Change Speed' },
  30: { de: 'Frequenz ändern', en: 'Change Frequency' },
  31: { de: 'Lauf-Anim EIN', en: 'Walking Anim ON' },
  32: { de: 'Lauf-Anim AUS', en: 'Walking Anim OFF' },
  33: { de: 'Steh-Anim EIN', en: 'Stepping Anim ON' },
  34: { de: 'Steh-Anim AUS', en: 'Stepping Anim OFF' },
  35: { de: 'Blickrichtung fix EIN', en: 'Direction Fix ON' },
  36: { de: 'Blickrichtung fix AUS', en: 'Direction Fix OFF' },
  37: { de: 'Durchlässig EIN', en: 'Through ON' },
  38: { de: 'Durchlässig AUS', en: 'Through OFF' },
  39: { de: 'Transparent EIN', en: 'Transparent ON' },
  40: { de: 'Transparent AUS', en: 'Transparent OFF' },
  42: { de: 'Deckkraft ändern', en: 'Change Opacity' },
  44: { de: 'SE abspielen', en: 'Play SE' },
  45: { de: 'Script', en: 'Script' },
};

const QUICK_GROUPS: { de: string; en: string; codes: number[] }[] = [
  { de: 'Gehen', en: 'Move', codes: [1, 2, 3, 4, 9, 10, 11, 12, 13] },
  { de: 'Drehen', en: 'Turn', codes: [16, 17, 18, 19, 20, 21, 22] },
  { de: 'Timing & Optionen', en: 'Timing & Options', codes: [15, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 42] },
  { de: 'Aktionen', en: 'Actions', codes: [27, 28, 44, 45] },
];

export function MoveRouteEditorModal({
  projectId,
  value,
  onSave,
  onClose,
}: {
  projectId: string;
  value: MVMoveRoute;
  onSave: (next: MVMoveRoute) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [route, setRoute] = useState<MVMoveRoute>(() => JSON.parse(JSON.stringify(value)) as MVMoveRoute);

  const items = route.list.filter((c) => c.code !== 0);

  const setItems = (nextItems: MVMoveCommand[]) => {
    setRoute({ ...route, list: [...nextItems, { code: 0 }] });
  };

  const addCmd = (code: number) => {
    let parameters: unknown[] | undefined;
    if (code === 15) parameters = [15];
    else if (code === 27 || code === 28) parameters = [1];
    else if (code === 29) parameters = [4];
    else if (code === 30) parameters = [3];
    else if (code === 42) parameters = [255];
    else if (code === 44) parameters = [{ name: '', volume: 90, pitch: 100, pan: 0 }];
    else if (code === 45) parameters = [''];
    setItems([...items, parameters ? { code, parameters } : { code }]);
  };

  const move = (idx: number, delta: number) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [el] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, el);
    setItems(copy);
  };

  const updateParam = (idx: number, val: unknown) => {
    const copy = [...items];
    copy[idx] = { ...copy[idx], parameters: [val] };
    setItems(copy);
  };

  return (
    <Modal title={t('events.moveRouteTitle')} onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_220px]">
        <div className="space-y-2">
          <div className="max-h-80 space-y-1.5 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2">
            {items.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">{t('events.noCommands')}</div>
            ) : (
              items.map((cmd, idx) => {
                const label = MOVE_CMD_NAMES[cmd.code]?.[locale] ?? `Move #${cmd.code}`;
                return (
                  <div key={idx} className="flex flex-wrap items-center gap-2 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs">
                    <span className="w-5 font-mono text-[10px] text-slate-500">{idx + 1}</span>
                    <span className="flex-1 font-medium text-slate-200">{label}</span>

                    {(cmd.code === 15 || cmd.code === 27 || cmd.code === 28 || cmd.code === 29 || cmd.code === 30 || cmd.code === 42) && (
                      <input
                        type="number"
                        value={Number(cmd.parameters?.[0] ?? 0)}
                        onChange={(e) => updateParam(idx, Number(e.target.value) || 0)}
                        className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-100"
                      />
                    )}
                    {cmd.code === 45 && (
                      <input
                        type="text"
                        value={String(cmd.parameters?.[0] ?? '')}
                        onChange={(e) => updateParam(idx, e.target.value)}
                        className="w-40 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-100"
                      />
                    )}
                    {cmd.code === 44 && (
                      <AudioPickerButton
                        projectId={projectId}
                        category="se"
                        compact
                        value={(cmd.parameters?.[0] as MVAudioFile) ?? { name: '', volume: 90, pitch: 100, pan: 0 }}
                        onChange={(se) => updateParam(idx, se)}
                      />
                    )}

                    <div className="flex items-center gap-0.5">
                      <button type="button" onClick={() => move(idx, -1)} className="rounded p-1 text-slate-400 hover:bg-slate-800">
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => move(idx, 1)} className="rounded p-1 text-slate-400 hover:bg-slate-800">
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={route.repeat} onChange={(e) => setRoute({ ...route, repeat: e.target.checked })} className="accent-indigo-500" />
              Repeat
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={route.skippable} onChange={(e) => setRoute({ ...route, skippable: e.target.checked })} className="accent-indigo-500" />
              Skippable
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={route.wait} onChange={(e) => setRoute({ ...route, wait: e.target.checked })} className="accent-indigo-500" />
              Wait for Completion
            </label>
          </div>
        </div>

        <div className="max-h-80 space-y-3 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
          {QUICK_GROUPS.map((g) => (
            <div key={g.en}>
              <div className="mb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                {g[locale]}
              </div>
              <div className="space-y-1">
                {g.codes.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => addCmd(c)}
                    className="flex w-full items-center gap-1.5 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-left text-[11px] text-slate-200 hover:border-indigo-500"
                  >
                    <Plus className="h-3 w-3 shrink-0 text-indigo-400" />
                    <span className="truncate">{MOVE_CMD_NAMES[c]?.[locale]}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
          {t('app.cancel')}
        </button>
        <button type="button" onClick={() => onSave(route)} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500">
          {t('picker.apply')}
        </button>
      </div>
    </Modal>
  );
}
