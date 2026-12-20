import { useEffect, useState } from 'react';
import { Modal } from '../Modal';
import { useI18n } from '../../i18n/I18nContext';
import { imgAssetUrl } from './assetUrls';

const ICON_SIZE = 32;
const COLS = 16;

export function IconPreview({
  projectId,
  iconIndex,
  size = 24,
  className = '',
}: {
  projectId: string;
  iconIndex: number;
  size?: number;
  className?: string;
}) {
  if (iconIndex <= 0) {
    return (
      <span
        className={`inline-block shrink-0 rounded border border-slate-800 bg-slate-950/60 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const scale = size / ICON_SIZE;
  const col = iconIndex % COLS;
  const row = Math.floor(iconIndex / COLS);
  const url = imgAssetUrl(projectId, 'system', 'IconSet');

  return (
    <span
      className={`inline-block shrink-0 ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${url}")`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${COLS * ICON_SIZE * scale}px auto`,
        backgroundPosition: `-${col * ICON_SIZE * scale}px -${row * ICON_SIZE * scale}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
}

export function IconPickerButton({
  projectId,
  value,
  onChange,
  disabled = false,
}: {
  projectId: string;
  value: number;
  onChange: (next: number) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-indigo-500 disabled:opacity-60"
      >
        <IconPreview projectId={projectId} iconIndex={value} size={24} />
        <span className="font-mono text-slate-300">#{value}</span>
      </button>
      {open && (
        <IconPickerModal
          projectId={projectId}
          value={value}
          onSelect={(idx) => {
            onChange(idx);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function IconPickerModal({
  projectId,
  value,
  onSelect,
  onClose,
}: {
  projectId: string;
  value: number;
  onSelect: (idx: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const url = imgAssetUrl(projectId, 'system', 'IconSet');
  const [rows, setRows] = useState(20);
  const [hovered, setHovered] = useState<number | null>(null);
  const [jump, setJump] = useState(String(value));

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalHeight > 0) {
        setRows(Math.max(1, Math.floor(img.naturalHeight / ICON_SIZE)));
      }
    };
    img.src = url;
  }, [url]);

  const sheetWidth = COLS * ICON_SIZE;
  const sheetHeight = rows * ICON_SIZE;
  const active = hovered ?? value;

  return (
    <Modal title={t('picker.iconTitle')} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <IconPreview projectId={projectId} iconIndex={active} size={28} />
            <span className="font-mono">
              {t('picker.indexLabel')}: {active}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={rows * COLS - 1}
              value={jump}
              onChange={(e) => setJump(e.target.value)}
              className="w-20 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => onSelect(Math.max(0, Number(jump) || 0))}
              className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('picker.apply')}
            </button>
            <button
              type="button"
              onClick={() => onSelect(0)}
              className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              {t('picker.none')}
            </button>
          </div>
        </div>

        <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2">
          <div
            className="relative mx-auto cursor-pointer select-none"
            style={{
              width: sheetWidth,
              height: sheetHeight,
              backgroundImage: `url("${url}")`,
              backgroundSize: `${sheetWidth}px ${sheetHeight}px`,
              backgroundRepeat: 'no-repeat',
              imageRendering: 'pixelated',
            }}
            onMouseLeave={() => setHovered(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.floor((e.clientX - rect.left) / ICON_SIZE);
              const y = Math.floor((e.clientY - rect.top) / ICON_SIZE);
              if (x >= 0 && x < COLS && y >= 0 && y < rows) {
                setHovered(y * COLS + x);
              }
            }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.floor((e.clientX - rect.left) / ICON_SIZE);
              const y = Math.floor((e.clientY - rect.top) / ICON_SIZE);
              if (x >= 0 && x < COLS && y >= 0 && y < rows) {
                onSelect(y * COLS + x);
              }
            }}
          >
            {value > 0 && value < rows * COLS && (
              <div
                className="pointer-events-none absolute border-2 border-indigo-400 bg-indigo-500/20"
                style={{
                  left: (value % COLS) * ICON_SIZE,
                  top: Math.floor(value / COLS) * ICON_SIZE,
                  width: ICON_SIZE,
                  height: ICON_SIZE,
                }}
              />
            )}
            {hovered !== null && hovered !== value && (
              <div
                className="pointer-events-none absolute border border-amber-300 bg-amber-300/15"
                style={{
                  left: (hovered % COLS) * ICON_SIZE,
                  top: Math.floor(hovered / COLS) * ICON_SIZE,
                  width: ICON_SIZE,
                  height: ICON_SIZE,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
