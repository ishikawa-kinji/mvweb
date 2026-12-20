import { useEffect, useRef, useState } from 'react';
import { Modal } from '../Modal';
import { useI18n } from '../../i18n/I18nContext';
import { imgAssetUrl } from './assetUrls';
import { useImageAssets } from './useAssetList';

export type BattlerCategory = 'sv_actors' | 'enemies' | 'sv_enemies';

export function BattlerPreview({
  projectId,
  category,
  name,
  hue = 0,
  size = 84,
  className = '',
}: {
  projectId: string;
  category: BattlerCategory;
  name: string;
  hue?: number;
  size?: number;
  className?: string;
}) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (category !== 'sv_actors' || !name) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const cw = img.naturalWidth / 9;
      const ch = img.naturalHeight / 6;
      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      const scale = Math.min(size / cw, size / ch);
      const dw = cw * scale;
      const dh = ch * scale;
      ctx.drawImage(img, 0, 0, cw, ch, (size - dw) / 2, (size - dh) / 2, dw, dh);
    };
    img.src = imgAssetUrl(projectId, category, name);
  }, [projectId, category, name, size]);

  if (!name) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-950 text-[10px] text-slate-500 ${className}`}
        style={{ width: size, height: size }}
      >
        {t('picker.none')}
      </div>
    );
  }

  if (category === 'sv_actors') {
    return (
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className={`shrink-0 rounded-lg border border-slate-700 bg-slate-950 ${className}`}
        style={{ imageRendering: 'pixelated', filter: hue ? `hue-rotate(${hue}deg)` : undefined }}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950 p-1 ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={imgAssetUrl(projectId, category, name)}
        alt={name}
        className="max-h-full max-w-full object-contain"
        style={{ filter: hue ? `hue-rotate(${hue}deg)` : undefined }}
      />
    </div>
  );
}

export function BattlerPickerButton({
  projectId,
  category,
  name,
  hue = 0,
  showHue = false,
  onChange,
  disabled = false,
  size = 84,
}: {
  projectId: string;
  category: BattlerCategory;
  name: string;
  hue?: number;
  showHue?: boolean;
  onChange: (name: string, hue: number) => void;
  disabled?: boolean;
  size?: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex flex-col items-center gap-1 rounded-xl border border-slate-700 bg-slate-950/70 p-2 text-xs text-slate-300 transition hover:border-indigo-500 disabled:opacity-60"
      >
        <BattlerPreview
          projectId={projectId}
          category={category}
          name={name}
          hue={hue}
          size={size}
        />
        <span className="max-w-[110px] truncate font-mono text-[11px] text-slate-400">
          {name ? (showHue && hue ? `${name} (${hue}°)` : name) : '—'}
        </span>
      </button>
      {open && (
        <BattlerPickerModal
          projectId={projectId}
          category={category}
          name={name}
          hue={hue}
          showHue={showHue}
          onSelect={(n, h) => {
            onChange(n, h);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function BattlerPickerModal({
  projectId,
  category,
  name,
  hue,
  showHue,
  onSelect,
  onClose,
}: {
  projectId: string;
  category: BattlerCategory;
  name: string;
  hue: number;
  showHue: boolean;
  onSelect: (name: string, hue: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { files, loading } = useImageAssets(projectId, category);
  const [search, setSearch] = useState('');
  const [selectedName, setSelectedName] = useState(name);
  const [selectedHue, setSelectedHue] = useState(hue);

  const filtered = files.filter((f) =>
    f.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Modal title={t('picker.battlerTitle')} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('picker.searchPlaceholder')}
            className="w-56 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelect('', 0)}
              className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              {t('picker.none')}
            </button>
            {showHue && (
              <button
                type="button"
                onClick={() => onSelect(selectedName, selectedHue)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                {t('picker.apply')}
              </button>
            )}
          </div>
        </div>

        {showHue && (
          <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs">
            <span className="text-slate-300">{t('picker.hueLabel')}:</span>
            <input
              type="range"
              min={0}
              max={360}
              value={selectedHue}
              onChange={(e) => setSelectedHue(Number(e.target.value))}
              className="flex-1 accent-indigo-500"
            />
            <span className="w-10 text-right font-mono text-slate-200">{selectedHue}°</span>
          </div>
        )}

        <div className="grid max-h-[380px] grid-cols-3 gap-2 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2 sm:grid-cols-4 md:grid-cols-5">
          {loading ? (
            <div className="col-span-full p-6 text-center text-xs text-slate-500">
              {t('app.loading')}
            </div>
          ) : filtered.length === 0 ? (
            <div className="col-span-full p-6 text-center text-xs text-slate-500">
              {t('picker.empty')}
            </div>
          ) : (
            filtered.map((f) => {
              const active = f.name === selectedName;
              return (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => {
                    if (showHue) setSelectedName(f.name);
                    else onSelect(f.name, 0);
                  }}
                  onDoubleClick={() => onSelect(f.name, selectedHue)}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-xs transition ${
                    active
                      ? 'border-indigo-400 bg-indigo-500/15 text-white'
                      : 'border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <BattlerPreview
                    projectId={projectId}
                    category={category}
                    name={f.name}
                    hue={showHue ? selectedHue : 0}
                    size={72}
                    className="border-0 bg-transparent"
                  />
                  <span className="w-full truncate text-center font-mono text-[10px]">
                    {f.name}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
