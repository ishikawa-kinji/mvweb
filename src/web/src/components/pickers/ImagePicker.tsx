import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { Modal } from '../Modal';
import { useI18n } from '../../i18n/I18nContext';
import { imgAssetUrl, type ImageCategory } from './assetUrls';
import { useImageAssets } from './useAssetList';

export function ImagePickerButton({
  projectId,
  category,
  name,
  hue = 0,
  showHue = false,
  onChange,
  disabled = false,
  label,
}: {
  projectId: string;
  category: ImageCategory;
  name: string;
  hue?: number;
  showHue?: boolean;
  onChange: (name: string, hue: number) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-left text-xs text-slate-200 transition hover:border-indigo-500 disabled:opacity-60"
      >
        <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-800 bg-slate-900">
          {name ? (
            <img
              src={imgAssetUrl(projectId, category, name)}
              alt={name}
              className="max-h-full max-w-full object-contain"
              style={{ filter: hue ? `hue-rotate(${hue}deg)` : undefined }}
            />
          ) : (
            <ImageIcon className="h-4 w-4 text-slate-600" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {label && <div className="text-[10px] text-slate-500 uppercase">{label}</div>}
          <div className="truncate font-mono text-xs text-slate-200">
            {name ? (showHue && hue ? `${name} (${hue}°)` : name) : '—'}
          </div>
        </div>
      </button>
      {open && (
        <ImagePickerModal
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

function ImagePickerModal({
  projectId,
  category,
  name,
  hue,
  showHue,
  onSelect,
  onClose,
}: {
  projectId: string;
  category: ImageCategory;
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
    <Modal title={`${t('picker.imageTitle')} (${category})`} onClose={onClose} wide>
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

        <div className="grid max-h-[400px] grid-cols-2 gap-2.5 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2 sm:grid-cols-3 md:grid-cols-4">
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
                  className={`flex flex-col gap-1.5 rounded-lg border p-2 text-xs transition ${
                    active
                      ? 'border-indigo-400 bg-indigo-500/15 text-white'
                      : 'border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded bg-slate-900">
                    <img
                      src={imgAssetUrl(projectId, category, f.name)}
                      alt={f.name}
                      className="max-h-full max-w-full object-contain"
                      style={{ filter: showHue && selectedHue ? `hue-rotate(${selectedHue}deg)` : undefined }}
                    />
                  </div>
                  <span className="truncate text-center font-mono text-[11px]">{f.name}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
