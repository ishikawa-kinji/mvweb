import { useState } from 'react';
import { Modal } from '../Modal';
import { useI18n } from '../../i18n/I18nContext';
import { imgAssetUrl } from './assetUrls';
import { useImageAssets } from './useAssetList';

const FACE_SIZE = 144;
const COLS = 4;
const ROWS = 2;

export function FacePreview({
  projectId,
  faceName,
  faceIndex,
  size = 72,
  className = '',
}: {
  projectId: string;
  faceName: string;
  faceIndex: number;
  size?: number;
  className?: string;
}) {
  const { t } = useI18n();
  if (!faceName) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-950 text-[10px] text-slate-500 ${className}`}
        style={{ width: size, height: size }}
      >
        {t('picker.none')}
      </div>
    );
  }
  const scale = size / FACE_SIZE;
  const col = faceIndex % COLS;
  const row = Math.floor(faceIndex / COLS);
  const url = imgAssetUrl(projectId, 'faces', faceName);

  return (
    <div
      className={`shrink-0 rounded-lg border border-slate-700 bg-slate-950 ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${url}")`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${COLS * FACE_SIZE * scale}px ${ROWS * FACE_SIZE * scale}px`,
        backgroundPosition: `-${col * FACE_SIZE * scale}px -${row * FACE_SIZE * scale}px`,
      }}
    />
  );
}

export function FacePickerButton({
  projectId,
  faceName,
  faceIndex,
  onChange,
  disabled = false,
}: {
  projectId: string;
  faceName: string;
  faceIndex: number;
  onChange: (name: string, index: number) => void;
  disabled?: boolean;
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
        <FacePreview projectId={projectId} faceName={faceName} faceIndex={faceIndex} size={84} />
        <span className="max-w-[96px] truncate font-mono text-[11px] text-slate-400">
          {faceName ? `${faceName} #${faceIndex}` : '—'}
        </span>
      </button>
      {open && (
        <FacePickerModal
          projectId={projectId}
          faceName={faceName}
          faceIndex={faceIndex}
          onSelect={(name, idx) => {
            onChange(name, idx);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function FacePickerModal({
  projectId,
  faceName,
  faceIndex,
  onSelect,
  onClose,
}: {
  projectId: string;
  faceName: string;
  faceIndex: number;
  onSelect: (name: string, index: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { files, loading } = useImageAssets(projectId, 'faces');
  const [sheet, setSheet] = useState(faceName);

  const activeSheet = sheet || files[0]?.name || '';
  const url = activeSheet ? imgAssetUrl(projectId, 'faces', activeSheet) : '';

  return (
    <Modal title={t('picker.faceTitle')} onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_1fr]">
        <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-1.5">
          <button
            type="button"
            onClick={() => onSelect('', 0)}
            className="mb-1 w-full rounded px-2.5 py-1.5 text-left text-xs text-slate-400 hover:bg-slate-800"
          >
            ({t('picker.none')})
          </button>
          {loading ? (
            <div className="p-2 text-xs text-slate-500">{t('app.loading')}</div>
          ) : (
            files.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => setSheet(f.name)}
                className={`w-full truncate rounded px-2.5 py-1.5 text-left font-mono text-xs transition ${
                  activeSheet === f.name
                    ? 'bg-indigo-600/25 text-indigo-200'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {f.name}
              </button>
            ))
          )}
        </div>

        <div>
          {activeSheet ? (
            <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2">
              {Array.from({ length: 8 }, (_, idx) => {
                const col = idx % COLS;
                const row = Math.floor(idx / COLS);
                const isSelected = activeSheet === faceName && idx === faceIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSelect(activeSheet, idx)}
                    className={`relative aspect-square overflow-hidden rounded-lg border-2 transition ${
                      isSelected
                        ? 'border-indigo-400 ring-2 ring-indigo-500/40'
                        : 'border-slate-800 hover:border-amber-400'
                    }`}
                  >
                    <div
                      className="h-full w-full"
                      style={{
                        backgroundImage: `url("${url}")`,
                        backgroundRepeat: 'no-repeat',
                        backgroundSize: `${COLS * 100}% ${ROWS * 100}%`,
                        backgroundPosition: `${(col / (COLS - 1)) * 100}% ${row * 100}%`,
                      }}
                    />
                    <span className="absolute right-1 bottom-1 rounded bg-black/70 px-1 font-mono text-[10px] text-slate-200">
                      {idx}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">{t('picker.empty')}</div>
          )}
        </div>
      </div>
    </Modal>
  );
}
