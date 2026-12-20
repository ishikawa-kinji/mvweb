import { useEffect, useRef, useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import { Modal } from '../Modal';
import { useI18n } from '../../i18n/I18nContext';
import { audioAssetUrl, pickPlayableAudioExt, type AudioCategory } from './assetUrls';
import { useAudioAssets } from './useAssetList';
import type { MVAudioFile } from '../../features/database/types';

export function AudioPickerButton({
  projectId,
  category,
  value,
  onChange,
  disabled = false,
  compact = false,
}: {
  projectId: string;
  category: AudioCategory;
  value: MVAudioFile;
  onChange: (next: MVAudioFile) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/80 text-left text-xs text-slate-200 transition hover:border-indigo-500 disabled:opacity-60 ${
          compact ? 'px-2 py-1' : 'w-full px-2.5 py-1.5'
        }`}
      >
        <Volume2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
        <span className="truncate font-mono">
          {value?.name ? `${value.name} (${value.volume}%, ${value.pitch}%)` : '—'}
        </span>
      </button>
      {open && (
        <AudioPickerModal
          projectId={projectId}
          category={category}
          value={value ?? { name: '', volume: 90, pitch: 100, pan: 0 }}
          onSelect={(next) => {
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function AudioPickerModal({
  projectId,
  category,
  value,
  onSelect,
  onClose,
}: {
  projectId: string;
  category: AudioCategory;
  value: MVAudioFile;
  onSelect: (next: MVAudioFile) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { files, loading } = useAudioAssets(projectId, category);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<MVAudioFile>({
    name: value.name ?? '',
    volume: value.volume ?? 90,
    pitch: value.pitch ?? 100,
    pan: value.pan ?? 0,
  });
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlaying(false);
  };

  useEffect(() => {
    return () => stopAudio();
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, draft.volume / 100));
      audioRef.current.playbackRate = Math.max(0.5, Math.min(2, draft.pitch / 100));
    }
  }, [draft.volume, draft.pitch]);

  const playSelected = (name: string) => {
    stopAudio();
    const asset = files.find((f) => f.name === name);
    if (!asset) return;
    const ext = pickPlayableAudioExt(asset.formats);
    if (!ext) return;

    const el = new Audio(audioAssetUrl(projectId, category, name, ext));
    el.volume = Math.max(0, Math.min(1, draft.volume / 100));
    el.playbackRate = Math.max(0.5, Math.min(2, draft.pitch / 100));
    el.loop = category === 'bgm' || category === 'bgs';
    el.onended = () => setPlaying(false);
    el.onerror = () => setPlaying(false);
    audioRef.current = el;
    setPlaying(true);
    void el.play().catch(() => setPlaying(false));
  };

  const filtered = files.filter((f) =>
    f.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Modal
      title={`${t('picker.audioTitle')} (${category.toUpperCase()})`}
      onClose={() => {
        stopAudio();
        onClose();
      }}
      wide
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_220px]">
        <div className="space-y-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('picker.searchPlaceholder')}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-1.5">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                setDraft({ ...draft, name: '' });
              }}
              className={`w-full rounded px-2.5 py-1.5 text-left text-xs ${
                draft.name === ''
                  ? 'bg-indigo-600/25 text-indigo-200'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              ({t('picker.none')})
            </button>
            {loading ? (
              <div className="p-3 text-xs text-slate-500">{t('app.loading')}</div>
            ) : (
              filtered.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => setDraft({ ...draft, name: f.name })}
                  onDoubleClick={() => {
                    setDraft({ ...draft, name: f.name });
                    playSelected(f.name);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left font-mono text-xs ${
                    draft.name === f.name
                      ? 'bg-indigo-600/25 text-indigo-200'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{f.name}</span>
                  <span className="shrink-0 text-[10px] text-slate-500">
                    {f.formats.join('/')}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!draft.name}
                onClick={() => playSelected(draft.name)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                {t('picker.play')}
              </button>
              <button
                type="button"
                disabled={!playing}
                onClick={stopAudio}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>{t('picker.volume')}</span>
                <span className="font-mono">{draft.volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={draft.volume}
                onChange={(e) => setDraft({ ...draft, volume: Number(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>{t('picker.pitch')}</span>
                <span className="font-mono">{draft.pitch}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                value={draft.pitch}
                onChange={(e) => setDraft({ ...draft, pitch: Number(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>{t('picker.pan')}</span>
                <span className="font-mono">{draft.pan}</span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={draft.pan}
                onChange={(e) => setDraft({ ...draft, pan: Number(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                onClose();
              }}
              className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              {t('app.cancel')}
            </button>
            <button
              type="button"
              onClick={() => {
                stopAudio();
                onSelect(draft);
              }}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('picker.apply')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
