import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { apiRequest, apiUpload, ApiError } from '../../api/client';
import type { AssetReference } from '../../api/types';
import {
  AUDIO_CATEGORIES,
  IMAGE_CATEGORIES,
  audioAssetUrl,
  imgAssetUrl,
  pickPlayableAudioExt,
  type AudioAssetInfo,
  type AudioCategory,
  type ImageAssetInfo,
  type ImageCategory,
} from '../../components/pickers/assetUrls';
import { invalidateAssetCache } from '../../components/pickers/useAssetList';
import { Badge } from '../../components/Badge';
import { useI18n } from '../../i18n/I18nContext';

type SelectedCategory =
  | { kind: 'img'; category: ImageCategory }
  | { kind: 'audio'; category: AudioCategory };

interface DeleteTarget {
  kind: 'img' | 'audio';
  category: string;
  filename: string;
  baseName: string;
}

function formatBytes(bytes: number | undefined): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function ResourceManagerView({
  projectId,
  canEdit,
  onChanged,
}: {
  projectId: string;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<SelectedCategory>({ kind: 'img', category: 'faces' });
  const [images, setImages] = useState<ImageAssetInfo[]>([]);
  const [audios, setAudios] = useState<AudioAssetInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewImg, setPreviewImg] = useState<ImageAssetInfo | null>(null);
  const [previewLightBg, setPreviewLightBg] = useState(false);

  // Reference check & delete modal state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refs, setRefs] = useState<AssetReference[]>([]);
  const [deleting, setDeleting] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [playingTrack, setPlayingTrack] = useState<{ name: string; ext: string; url: string } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.75);

  const stopAudio = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setPlayingTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      if (selected.kind === 'img') {
        const res = await apiRequest<{ files: ImageAssetInfo[] }>(
          `/projects/${encodeURIComponent(projectId)}/assets/img/${selected.category}`,
        );
        setImages(res.files ?? []);
      } else {
        const res = await apiRequest<{ files: AudioAssetInfo[] }>(
          `/projects/${encodeURIComponent(projectId)}/assets/audio/${selected.category}`,
        );
        setAudios(res.files ?? []);
      }
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, [projectId, selected]);

  useEffect(() => {
    setStatusMsg(null);
    setSearch('');
    stopAudio();
    void loadList();
  }, [loadList, stopAudio]);

  const filteredImages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return images;
    return images.filter((f) => f.name.toLowerCase().includes(q) || f.file.toLowerCase().includes(q));
  }, [images, search]);

  const filteredAudios = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return audios;
    return audios.filter((f) => f.name.toLowerCase().includes(q));
  }, [audios, search]);

  const uploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!canEdit) return;
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setUploading(true);
      setStatusMsg(null);
      let okCount = 0;
      const errors: string[] = [];

      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        try {
          const endpoint =
            selected.kind === 'img'
              ? `/projects/${encodeURIComponent(projectId)}/assets/img/${selected.category}`
              : `/projects/${encodeURIComponent(projectId)}/assets/audio/${selected.category}`;
          await apiUpload(endpoint, fd);
          okCount += 1;
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : String(err);
          errors.push(`${file.name}: ${msg}`);
        }
      }

      if (okCount > 0) {
        invalidateAssetCache(projectId, selected.kind, selected.category);
        setRevision((r) => r + 1);
        await loadList();
        onChanged();
      }

      if (errors.length > 0) {
        setStatusMsg({
          type: 'err',
          text:
            okCount > 0
              ? `${t('assets.uploadPartial', { ok: okCount })} — ${errors.join('; ')}`
              : errors.join('; '),
        });
      } else if (okCount > 0) {
        setStatusMsg({
          type: 'ok',
          text: t('assets.uploadSuccess', { count: okCount }),
        });
      }
      setUploading(false);
    },
    [canEdit, selected, projectId, loadList, onChanged, t],
  );

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (!canEdit || !e.dataTransfer.files?.length) return;
    void uploadFiles(e.dataTransfer.files);
  };

  const openDeleteModal = async (target: DeleteTarget) => {
    setDeleteTarget(target);
    setRefs([]);
    setRefsLoading(true);
    try {
      const res = await apiRequest<{ references: AssetReference[] }>(
        `/projects/${encodeURIComponent(projectId)}/assets/references?name=${encodeURIComponent(target.baseName)}`,
      );
      setRefs(res.references ?? []);
    } catch {
      setRefs([]);
    } finally {
      setRefsLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const url = `/projects/${encodeURIComponent(projectId)}/assets/${deleteTarget.kind}/${deleteTarget.category}/${encodeURIComponent(deleteTarget.filename)}`;
      await apiRequest(url, { method: 'DELETE' });
      if (playingTrack?.name === deleteTarget.baseName) {
        stopAudio();
      }
      if (previewImg?.file === deleteTarget.filename) {
        setPreviewImg(null);
      }
      invalidateAssetCache(projectId, deleteTarget.kind, deleteTarget.category);
      setRevision((r) => r + 1);
      setStatusMsg({ type: 'ok', text: t('assets.deletedMsg', { file: deleteTarget.filename }) });
      setDeleteTarget(null);
      await loadList();
      onChanged();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : String(err) });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const playAudioItem = (item: AudioAssetInfo, preferredExt?: string) => {
    if (selected.kind !== 'audio') return;
    const ext = preferredExt ?? pickPlayableAudioExt(item.formats);
    if (!ext) return;
    const url = `${audioAssetUrl(projectId, selected.category, item.name, ext)}?v=${revision}`;

    if (playingTrack?.name === item.name && playingTrack.ext === ext) {
      const el = audioRef.current;
      if (!el) return;
      if (el.paused) {
        void el.play();
      } else {
        el.pause();
      }
      return;
    }

    setPlayingTrack({ name: item.name, ext, url });
    setCurrentTime(0);
    setDuration(0);
    requestAnimationFrame(() => {
      const el = audioRef.current;
      if (el) {
        el.src = url;
        el.volume = volume;
        void el.play().catch(() => {
          setStatusMsg({ type: 'err', text: t('assets.audioPlayError') });
        });
      }
    });
  };

  const acceptAttr = selected.kind === 'img' ? '.png,image/png' : '.ogg,.m4a,audio/ogg,audio/mp4';

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">{t('assets.title')}</h2>
          <p className="mt-0.5 text-sm text-slate-400">{t('assets.subtitle')}</p>
        </div>
        {canEdit && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={acceptAttr}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void uploadFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? t('assets.uploading') : t('assets.uploadBtn')}
            </button>
          </>
        )}
      </div>

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
        {/* Category sidebar */}
        <nav className="max-h-[72vh] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
          <p className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            <ImageIcon className="h-3.5 w-3.5" />
            {t('assets.imagesGroup')}
          </p>
          <div className="space-y-0.5">
            {IMAGE_CATEGORIES.map((cat) => {
              const active = selected.kind === 'img' && selected.category === cat;
              return (
                <button
                  key={`img-${cat}`}
                  type="button"
                  onClick={() => setSelected({ kind: 'img', category: cat })}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                    active
                      ? 'bg-indigo-600/20 font-medium text-indigo-300'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono">{cat}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            <Music className="h-3.5 w-3.5" />
            {t('assets.audioGroup')}
          </p>
          <div className="space-y-0.5">
            {AUDIO_CATEGORIES.map((cat) => {
              const active = selected.kind === 'audio' && selected.category === cat;
              return (
                <button
                  key={`audio-${cat}`}
                  type="button"
                  onClick={() => setSelected({ kind: 'audio', category: cat })}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                    active
                      ? 'bg-indigo-600/20 font-medium text-indigo-300'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono">{cat}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Main browser pane */}
        <div
          className={`flex min-h-[500px] flex-col rounded-xl border transition ${
            dragOver
              ? 'border-indigo-400 bg-indigo-950/20'
              : 'border-slate-800 bg-slate-900/70'
          }`}
          onDragOver={(e) => {
            if (!canEdit) return;
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setDragOver(false);
          }}
          onDrop={handleDrop}
        >
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-white">
                {selected.kind}/{selected.category}/
              </span>
              <Badge variant="slate">
                {selected.kind === 'img' ? filteredImages.length : filteredAudios.length}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('assets.searchPlaceholder')}
                  className="w-48 rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  invalidateAssetCache(projectId, selected.kind, selected.category);
                  setRevision((r) => r + 1);
                  void loadList();
                }}
                title={t('app.refresh')}
                className="rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-300 hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Drag & Drop upload bar */}
          {canEdit && (
            <div className="border-b border-slate-800 px-4 py-2.5">
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-2.5 text-xs transition ${
                  dragOver
                    ? 'border-indigo-400 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                }`}
              >
                <Upload className="h-4 w-4" />
                <span>
                  {selected.kind === 'img'
                    ? t('assets.dropHintImage')
                    : t('assets.dropHintAudio')}
                </span>
              </div>
            </div>
          )}

          {statusMsg && (
            <div
              className={`border-b px-4 py-2 text-xs ${
                statusMsg.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {loading ? (
              <div className="py-12 text-center text-sm text-slate-400">{t('app.loading')}</div>
            ) : selected.kind === 'img' ? (
              filteredImages.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">{t('assets.empty')}</div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-3">
                  {filteredImages.map((img) => {
                    const url = `${imgAssetUrl(projectId, selected.category, img.file)}?v=${revision}`;
                    return (
                      <div
                        key={img.file}
                        className="group flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-slate-950/70 transition hover:border-slate-600"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewImg(img)}
                          className="relative flex h-28 items-center justify-center overflow-hidden p-2"
                          style={{
                            backgroundImage:
                              'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
                            backgroundSize: '16px 16px',
                            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                          }}
                        >
                          <img
                            src={url}
                            alt={img.name}
                            loading="lazy"
                            className="max-h-full max-w-full object-contain"
                          />
                        </button>
                        <div className="flex flex-1 flex-col gap-1 border-t border-slate-800/80 p-2.5">
                          <div className="truncate font-mono text-xs font-medium text-slate-100" title={img.file}>
                            {img.file}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              {img.width && img.height
                                ? `${img.width}×${img.height} px`
                                : '—'}
                            </span>
                            <span>{formatBytes(img.size)}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewImg(img)}
                              title={t('assets.preview')}
                              className="rounded border border-slate-700 p-1 text-slate-300 hover:bg-slate-800"
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  void openDeleteModal({
                                    kind: 'img',
                                    category: selected.category,
                                    filename: img.file,
                                    baseName: img.name,
                                  })
                                }
                                title={t('app.delete')}
                                className="rounded border border-rose-500/30 p-1 text-rose-400 hover:bg-rose-500/15"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : filteredAudios.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">{t('assets.empty')}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] tracking-wider text-slate-500 uppercase">
                      <th className="w-10 pb-2" />
                      <th className="pb-2">{t('assets.colName')}</th>
                      <th className="pb-2">{t('assets.colFormats')}</th>
                      <th className="pb-2">{t('assets.colStatus')}</th>
                      {canEdit && <th className="pb-2 text-right">{t('assets.colActions')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredAudios.map((item) => {
                      const hasOgg = item.formats.includes('ogg');
                      const hasM4a = item.formats.includes('m4a');
                      const isThisPlaying = playingTrack?.name === item.name && isPlaying;
                      return (
                        <tr key={item.name} className="hover:bg-slate-800/40">
                          <td className="py-2 pr-2">
                            <button
                              type="button"
                              onClick={() => playAudioItem(item)}
                              title={t('assets.play')}
                              className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                                isThisPlaying
                                  ? 'border-indigo-400 bg-indigo-600 text-white'
                                  : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-indigo-500'
                              }`}
                            >
                              {isThisPlaying ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5 translate-x-[1px]" />
                              )}
                            </button>
                          </td>
                          <td className="py-2 pr-3 font-mono font-medium text-slate-100">
                            {item.name}
                          </td>
                          <td className="py-2 pr-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.formats.map((fmt) => (
                                <Badge key={fmt} variant="indigo">
                                  {fmt.toUpperCase()}
                                  {item.sizes?.[fmt] ? ` · ${formatBytes(item.sizes[fmt])}` : ''}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="py-2 pr-3">
                            {hasOgg && hasM4a ? (
                              <Badge variant="emerald">{t('assets.formatsComplete')}</Badge>
                            ) : (
                              <Badge variant="amber">
                                <AlertTriangle className="h-3 w-3" />
                                {!hasM4a
                                  ? t('assets.missingM4a')
                                  : t('assets.missingOgg')}
                              </Badge>
                            )}
                          </td>
                          {canEdit && (
                            <td className="py-2 text-right">
                              <div className="inline-flex items-center gap-1">
                                {item.formats.map((fmt) => (
                                  <button
                                    key={fmt}
                                    type="button"
                                    onClick={() =>
                                      void openDeleteModal({
                                        kind: 'audio',
                                        category: selected.category,
                                        filename: `${item.name}.${fmt}`,
                                        baseName: item.name,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-1.5 py-0.5 text-[11px] text-rose-400 hover:bg-rose-500/15"
                                    title={`${item.name}.${fmt}`}
                                  >
                                    <Trash2 className="h-3 w-3" />.{fmt}
                                  </button>
                                ))}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Integrated Audio Player Bar */}
          {selected.kind === 'audio' && (
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 bg-slate-950/80 px-4 py-2.5">
              <audio
                ref={audioRef}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!playingTrack}
                  onClick={() => {
                    const el = audioRef.current;
                    if (!el || !playingTrack) return;
                    if (el.paused) void el.play();
                    else el.pause();
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-30"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={!playingTrack}
                  onClick={stopAudio}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                >
                  <Square className="h-3 w-3" />
                </button>
              </div>
              <div className="min-w-[140px] truncate text-xs text-slate-300">
                {playingTrack ? (
                  <>
                    <span className="font-mono font-medium text-white">{playingTrack.name}</span>{' '}
                    <span className="text-slate-500">(.{playingTrack.ext})</span>
                  </>
                ) : (
                  <span className="text-slate-500">{t('assets.playerIdle')}</span>
                )}
              </div>
              <div className="flex flex-1 items-center gap-2">
                <span className="w-10 text-right font-mono text-[11px] text-slate-400">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  disabled={!playingTrack}
                  value={currentTime}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setCurrentTime(val);
                    if (audioRef.current) audioRef.current.currentTime = val;
                  }}
                  className="h-1 flex-1 accent-indigo-500 disabled:opacity-40"
                />
                <span className="w-10 font-mono text-[11px] text-slate-400">
                  {formatTime(duration)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="h-1 w-20 accent-indigo-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Image Preview Modal */}
      {previewImg && selected.kind === 'img' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div>
                <div className="font-mono text-sm font-semibold text-white">{previewImg.file}</div>
                <div className="text-xs text-slate-400">
                  {previewImg.width && previewImg.height
                    ? `${previewImg.width}×${previewImg.height} px · `
                    : ''}
                  {formatBytes(previewImg.size)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewLightBg((b) => !b)}
                  className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                >
                  {previewLightBg ? t('assets.bgDark') : t('assets.bgLight')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewImg(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div
              className="flex flex-1 items-center justify-center overflow-auto p-6"
              style={{
                backgroundColor: previewLightBg ? '#e2e8f0' : '#0f172a',
                backgroundImage: previewLightBg
                  ? 'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)'
                  : 'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              }}
            >
              <img
                src={`${imgAssetUrl(projectId, selected.category, previewImg.file)}?v=${revision}`}
                alt={previewImg.name}
                className="max-h-[65vh] max-w-full object-contain"
              />
            </div>
            {canEdit && (
              <div className="flex justify-end border-t border-slate-800 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const target: DeleteTarget = {
                      kind: 'img',
                      category: selected.category,
                      filename: previewImg.file,
                      baseName: previewImg.name,
                    };
                    setPreviewImg(null);
                    void openDeleteModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('app.delete')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pre-Deletion Reference Check Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-white">{t('assets.deleteModalTitle')}</h3>
            <p className="mt-1 font-mono text-xs text-slate-300">
              {deleteTarget.kind}/{deleteTarget.category}/{deleteTarget.filename}
            </p>

            <div className="mt-4">
              {refsLoading ? (
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-400">
                  {t('assets.checkingRefs')}
                </div>
              ) : refs.length > 0 ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <div className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{t('assets.refsFoundWarning', { name: deleteTarget.baseName })}</span>
                  </div>
                  <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto pl-6 font-mono text-[11px] text-amber-100">
                    {refs.map((r) => (
                      <li key={r.file}>
                        {r.file} <span className="text-amber-300/80">({r.count}×)</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  {t('assets.noRefsFound')}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                {t('app.cancel')}
              </button>
              <button
                type="button"
                disabled={deleting || refsLoading}
                onClick={() => void confirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {refs.length > 0 ? t('assets.deleteAnyway') : t('app.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
