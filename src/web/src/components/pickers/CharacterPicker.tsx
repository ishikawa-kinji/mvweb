import { useEffect, useRef, useState } from 'react';
import { Modal } from '../Modal';
import { useI18n } from '../../i18n/I18nContext';
import { imgAssetUrl } from './assetUrls';
import { useImageAssets } from './useAssetList';

export function isSingleCharacterSheet(name: string): boolean {
  return /^[!]*\$/.test(name);
}

export function CharacterPreview({
  projectId,
  characterName,
  characterIndex,
  size = 64,
  className = '',
}: {
  projectId: string;
  characterName: string;
  characterIndex: number;
  size?: number;
  className?: string;
}) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !characterName) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const img = new Image();
    img.onload = () => {
      if (!canvasRef.current) return;
      const single = isSingleCharacterSheet(characterName);
      const pw = single ? img.naturalWidth / 3 : img.naturalWidth / 12;
      const ph = single ? img.naturalHeight / 4 : img.naturalHeight / 8;
      const charIdx = single ? 0 : characterIndex;
      const sx = ((charIdx % 4) * 3 + 1) * pw;
      const sy = Math.floor(charIdx / 4) * 4 * ph;

      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      const scale = Math.min(size / pw, size / ph);
      const dw = pw * scale;
      const dh = ph * scale;
      ctx.drawImage(img, sx, sy, pw, ph, (size - dw) / 2, (size - dh) / 2, dw, dh);
    };
    img.src = imgAssetUrl(projectId, 'characters', characterName);
  }, [projectId, characterName, characterIndex, size]);

  if (!characterName) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-950 text-[10px] text-slate-500 ${className}`}
        style={{ width: size, height: size }}
      >
        {t('picker.none')}
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={`shrink-0 rounded-lg border border-slate-700 bg-slate-950 ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

export function CharacterPickerButton({
  projectId,
  characterName,
  characterIndex,
  onChange,
  disabled = false,
}: {
  projectId: string;
  characterName: string;
  characterIndex: number;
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
        <CharacterPreview
          projectId={projectId}
          characterName={characterName}
          characterIndex={characterIndex}
          size={84}
        />
        <span className="max-w-[96px] truncate font-mono text-[11px] text-slate-400">
          {characterName
            ? isSingleCharacterSheet(characterName)
              ? characterName
              : `${characterName} #${characterIndex}`
            : '—'}
        </span>
      </button>
      {open && (
        <CharacterPickerModal
          projectId={projectId}
          characterName={characterName}
          characterIndex={characterIndex}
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

function CharacterPickerModal({
  projectId,
  characterName,
  characterIndex,
  onSelect,
  onClose,
}: {
  projectId: string;
  characterName: string;
  characterIndex: number;
  onSelect: (name: string, index: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { files, loading } = useImageAssets(projectId, 'characters');
  const [sheet, setSheet] = useState(characterName);

  const activeSheet = sheet || files[0]?.name || '';
  const single = activeSheet ? isSingleCharacterSheet(activeSheet) : false;

  return (
    <Modal title={t('picker.characterTitle')} onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr]">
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
            single ? (
              <div className="flex justify-center rounded-lg border border-slate-800 bg-slate-950 p-6">
                <button
                  type="button"
                  onClick={() => onSelect(activeSheet, 0)}
                  className={`rounded-xl border-2 p-3 transition ${
                    activeSheet === characterName
                      ? 'border-indigo-400 bg-indigo-500/10'
                      : 'border-slate-700 hover:border-amber-400'
                  }`}
                >
                  <CharacterPreview
                    projectId={projectId}
                    characterName={activeSheet}
                    characterIndex={0}
                    size={128}
                    className="border-0 bg-transparent"
                  />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2">
                {Array.from({ length: 8 }, (_, idx) => {
                  const isSelected = activeSheet === characterName && idx === characterIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelect(activeSheet, idx)}
                      className={`relative flex items-center justify-center rounded-lg border-2 p-2 transition ${
                        isSelected
                          ? 'border-indigo-400 bg-indigo-500/10'
                          : 'border-slate-800 hover:border-amber-400'
                      }`}
                    >
                      <CharacterPreview
                        projectId={projectId}
                        characterName={activeSheet}
                        characterIndex={idx}
                        size={72}
                        className="border-0 bg-transparent"
                      />
                      <span className="absolute right-1 bottom-1 rounded bg-black/70 px-1 font-mono text-[10px] text-slate-200">
                        {idx}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">{t('picker.empty')}</div>
          )}
        </div>
      </div>
    </Modal>
  );
}
