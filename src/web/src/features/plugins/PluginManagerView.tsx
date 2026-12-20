import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Code2,
  ExternalLink,
  FileCode2,
  Info,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, apiUpload, ApiError } from '../../api/client';
import type {
  PluginEntry,
  PluginFileInfo,
  PluginParamDef,
  PluginsPayload,
  ProjectInfo,
} from '../../api/types';
import { Badge } from '../../components/Badge';
import { useI18n } from '../../i18n/I18nContext';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildCodeServerUrl(template: string | undefined, projectId: string, pluginName: string): string | null {
  const tpl = template?.trim();
  if (!tpl) return null;
  const filename = pluginName.endsWith('.js') ? pluginName : `${pluginName}.js`;
  return tpl
    .replaceAll('{{projectId}}', encodeURIComponent(projectId))
    .replaceAll('{{filename}}', encodeURIComponent(filename));
}

function cloneEntries(entries: PluginEntry[]): PluginEntry[] {
  return entries.map((e) => ({
    name: e.name,
    status: Boolean(e.status),
    description: e.description ?? '',
    parameters: { ...(e.parameters ?? {}) },
  }));
}

export function PluginManagerView({
  project,
  canEdit,
  onSaved,
  onDirtyChange,
  onOpenSettings,
}: {
  project: ProjectInfo;
  canEdit: boolean;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onOpenSettings: () => void;
}) {
  const { t, locale } = useI18n();
  const [originalEntries, setOriginalEntries] = useState<PluginEntry[]>([]);
  const [entries, setEntries] = useState<PluginEntry[]>([]);
  const [available, setAvailable] = useState<PluginFileInfo[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [leftTab, setLeftTab] = useState<'active' | 'files'>('active');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  // Custom parameter draft
  const [newParamKey, setNewParamKey] = useState('');
  const [newParamVal, setNewParamVal] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(entries) !== JSON.stringify(originalEntries),
    [entries, originalEntries],
  );

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const loadPlugins = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<PluginsPayload>(
        `/projects/${encodeURIComponent(project.id)}/plugins?locale=${encodeURIComponent(locale)}`,
      );
      const nextEntries = cloneEntries(data.entries ?? []);
      setOriginalEntries(cloneEntries(nextEntries));
      setEntries(nextEntries);
      setAvailable(data.available ?? []);
      setSelectedIndex((prev) =>
        nextEntries.length === 0 ? -1 : Math.min(Math.max(0, prev), nextEntries.length - 1),
      );
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  }, [project.id, locale]);

  useEffect(() => {
    void loadPlugins();
  }, [loadPlugins]);

  const availableMap = useMemo(() => {
    const map = new Map<string, PluginFileInfo>();
    for (const f of available) map.set(f.name, f);
    return map;
  }, [available]);

  const configuredNames = useMemo(
    () => new Set(entries.map((e) => e.name)),
    [entries],
  );

  const selectedEntry = selectedIndex >= 0 && selectedIndex < entries.length ? entries[selectedIndex] : null;
  const selectedFile = selectedEntry ? availableMap.get(selectedEntry.name) ?? null : null;

  const extraParamKeys = useMemo(() => {
    if (!selectedEntry) return [];
    const defined = new Set((selectedFile?.params ?? []).map((p) => p.name));
    return Object.keys(selectedEntry.parameters ?? {}).filter((k) => !defined.has(k));
  }, [selectedEntry, selectedFile]);

  const filteredModalFiles = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    if (!q) return available;
    return available.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.author.toLowerCase().includes(q),
    );
  }, [available, addSearch]);

  const updateEntry = (idx: number, patch: Partial<PluginEntry>) => {
    setEntries((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));
    setMsg(null);
  };

  const updateParam = (idx: number, key: string, value: string) => {
    setEntries((prev) =>
      prev.map((e, i) =>
        i === idx ? { ...e, parameters: { ...(e.parameters ?? {}), [key]: value } } : e,
      ),
    );
    setMsg(null);
  };

  const deleteParam = (idx: number, key: string) => {
    setEntries((prev) =>
      prev.map((e, i) => {
        if (i !== idx) return e;
        const nextParams = { ...(e.parameters ?? {}) };
        delete nextParams[key];
        return { ...e, parameters: nextParams };
      }),
    );
    setMsg(null);
  };

  const moveEntry = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= entries.length) return;
    setEntries((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
    setSelectedIndex(target);
    setMsg(null);
  };

  const removeEntry = (idx: number) => {
    setEntries((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setSelectedIndex((cur) => {
        if (next.length === 0) return -1;
        if (cur >= next.length) return next.length - 1;
        return cur;
      });
      return next;
    });
    setMsg(null);
  };

  const addPluginFromFile = (file: PluginFileInfo) => {
    const defaults: Record<string, string> = {};
    for (const p of file.params ?? []) {
      defaults[p.name] = p.default ?? '';
    }
    const newEntry: PluginEntry = {
      name: file.name,
      status: true,
      description: file.description ?? '',
      parameters: defaults,
    };
    setEntries((prev) => {
      const next = [...prev, newEntry];
      setSelectedIndex(next.length - 1);
      return next;
    });
    setAddModalOpen(false);
    setLeftTab('active');
    setMsg(null);
  };

  const saveConfig = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ entries: PluginEntry[] }>(
        `/projects/${encodeURIComponent(project.id)}/plugins`,
        {
          method: 'PUT',
          body: JSON.stringify({ entries }),
        },
      );
      const saved = cloneEntries(res.entries ?? entries);
      setOriginalEntries(cloneEntries(saved));
      setEntries(saved);
      setMsg({ type: 'ok', text: t('plugins.savedMsg') });
      onSaved();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof ApiError ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit && isDirty && !saving) void saveConfig();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const uploadPluginFiles = async (fileList: FileList | File[]) => {
    if (!canEdit) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploading(true);
    setMsg(null);
    let okCount = 0;
    const errors: string[] = [];

    for (const file of files) {
      const fd = new FormData();
      fd.append('file', file);
      try {
        const res = await apiUpload<{ plugin: PluginFileInfo }>(
          `/projects/${encodeURIComponent(project.id)}/plugins/upload?locale=${encodeURIComponent(locale)}`,
          fd,
        );
        okCount += 1;
        setAvailable((prev) => {
          const filtered = prev.filter((p) => p.name !== res.plugin.name);
          return [...filtered, res.plugin].sort((a, b) =>
            a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
          );
        });
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof ApiError ? err.message : String(err)}`);
      }
    }

    if (okCount > 0) onSaved();
    if (errors.length > 0) {
      setMsg({ type: 'err', text: errors.join('; ') });
    } else if (okCount > 0) {
      setMsg({ type: 'ok', text: t('plugins.uploadSuccess', { count: okCount }) });
    }
    setUploading(false);
  };

  const deletePluginFile = async (file: PluginFileInfo) => {
    const inUse = configuredNames.has(file.name);
    const prompt = inUse
      ? t('plugins.deleteFileInUseConfirm', { file: file.file })
      : t('plugins.deleteFileConfirm', { file: file.file });
    if (!window.confirm(prompt)) return;

    try {
      await apiRequest(
        `/projects/${encodeURIComponent(project.id)}/plugins/files/${encodeURIComponent(file.file)}`,
        { method: 'DELETE' },
      );
      setAvailable((prev) => prev.filter((p) => p.file !== file.file));
      setMsg({ type: 'ok', text: t('plugins.deletedFileMsg', { file: file.file }) });
      onSaved();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (!canEdit || !e.dataTransfer.files?.length) return;
    void uploadPluginFiles(e.dataTransfer.files);
  };

  const codeUrl = selectedEntry
    ? buildCodeServerUrl(project.effectiveCodeServerUrlTemplate, project.id, selectedEntry.name)
    : null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-white">{t('plugins.title')}</h2>
            {isDirty && <Badge variant="amber">{t('app.unsavedChanges')}</Badge>}
            {!canEdit && <Badge variant="slate">{t('app.readOnly')}</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-slate-400">{t('plugins.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".js,application/javascript,text/javascript"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void uploadPluginFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? t('assets.uploading') : t('plugins.uploadBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddSearch('');
                  setAddModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('plugins.addBtn')}
              </button>
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={() => {
                  setEntries(cloneEntries(originalEntries));
                  setMsg(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('plugins.revertBtn')}
              </button>
              <button
                type="button"
                disabled={!isDirty || saving}
                onClick={() => void saveConfig()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? t('app.saving') : t('plugins.saveBtn')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Separation note: Game Plugins vs Editor Plugins */}
      <div className="flex items-start gap-2 rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
        <span>{t('plugins.gamePluginsNotice')}</span>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            msg.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">{t('app.loading')}</div>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
          {/* Left pane: Active list & files */}
          <div
            className={`flex min-h-[500px] flex-col overflow-hidden rounded-xl border transition ${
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
            <div className="flex border-b border-slate-800">
              <button
                type="button"
                onClick={() => setLeftTab('active')}
                className={`flex-1 px-3 py-2.5 text-xs font-medium transition ${
                  leftTab === 'active'
                    ? 'border-b-2 border-indigo-500 bg-slate-800/50 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('plugins.tabConfigured')} ({entries.length})
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('files')}
                className={`flex-1 px-3 py-2.5 text-xs font-medium transition ${
                  leftTab === 'files'
                    ? 'border-b-2 border-indigo-500 bg-slate-800/50 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('plugins.tabFiles')} ({available.length})
              </button>
            </div>

            {leftTab === 'active' ? (
              <div className="flex-1 overflow-y-auto p-2">
                {entries.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {t('plugins.emptyList')}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {entries.map((entry, idx) => {
                      const fileExists = availableMap.has(entry.name);
                      const isSel = idx === selectedIndex;
                      return (
                        <div
                          key={`${entry.name}-${idx}`}
                          onClick={() => setSelectedIndex(idx)}
                          className={`group flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 transition ${
                            isSel
                              ? 'border-indigo-500/50 bg-indigo-600/15'
                              : 'border-transparent hover:bg-slate-800/60'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={(e) => {
                              e.stopPropagation();
                              updateEntry(idx, { status: !entry.status });
                            }}
                            title={entry.status ? t('plugins.statusOn') : t('plugins.statusOff')}
                            className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition disabled:opacity-60 ${
                              entry.status ? 'bg-emerald-600' : 'bg-slate-700'
                            }`}
                          >
                            <span
                              className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                                entry.status ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`truncate font-mono text-xs font-medium ${
                                  entry.status ? 'text-slate-100' : 'text-slate-400'
                                }`}
                              >
                                {entry.name}
                              </span>
                              {!fileExists && (
                                <span title={t('plugins.fileMissing')}>
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                                </span>
                              )}
                            </div>
                            {entry.description && (
                              <p className="truncate text-[11px] text-slate-500">
                                {entry.description}
                              </p>
                            )}
                          </div>
                          {canEdit && (
                            <div
                              className="flex shrink-0 items-center gap-0.5 opacity-60 group-hover:opacity-100"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveEntry(idx, -1)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25"
                                title={t('plugins.moveUp')}
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === entries.length - 1}
                                onClick={() => moveEntry(idx, 1)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25"
                                title={t('plugins.moveDown')}
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeEntry(idx)}
                                className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                                title={t('plugins.removeEntry')}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden">
                {canEdit && (
                  <div className="border-b border-slate-800 p-2.5">
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-400 hover:border-slate-500 hover:text-slate-200"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{t('plugins.dropHint')}</span>
                    </div>
                  </div>
                )}
                <div className="flex-1 space-y-1 overflow-y-auto p-2">
                  {available.map((file) => {
                    const inList = configuredNames.has(file.name);
                    const fileCodeUrl = buildCodeServerUrl(
                      project.effectiveCodeServerUrlTemplate,
                      project.id,
                      file.name,
                    );
                    return (
                      <div
                        key={file.file}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                            <span className="truncate font-mono text-xs font-medium text-slate-200">
                              {file.file}
                            </span>
                            {inList && <Badge variant="emerald">{t('plugins.inList')}</Badge>}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                            <span>{formatBytes(file.size)}</span>
                            {file.author && <span className="truncate">{file.author}</span>}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {fileCodeUrl && (
                            <a
                              href={fileCodeUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded border border-slate-700 p-1 text-sky-400 hover:bg-slate-800"
                              title={t('plugins.openInVsCode')}
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => addPluginFromFile(file)}
                                className="rounded border border-slate-700 p-1 text-emerald-400 hover:bg-slate-800"
                                title={t('plugins.addToList')}
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deletePluginFile(file)}
                                className="rounded border border-rose-500/30 p-1 text-rose-400 hover:bg-rose-500/15"
                                title={t('app.delete')}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right pane: Inspector & Parameter Editor */}
          <div className="flex min-h-[500px] flex-col rounded-xl border border-slate-800 bg-slate-900/70">
            {!selectedEntry ? (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
                {t('plugins.selectPlugin')}
              </div>
            ) : (
              <>
                {/* Inspector header */}
                <div className="space-y-3 border-b border-slate-800 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Code2 className="h-5 w-5 text-indigo-400" />
                      <div>
                        <h3 className="font-mono text-sm font-semibold text-white">
                          {selectedEntry.name}.js
                        </h3>
                        {selectedFile?.author && (
                          <p className="text-xs text-slate-400">
                            {t('plugins.authorLabel')}: {selectedFile.author}
                          </p>
                        )}
                      </div>
                      <Badge variant={selectedEntry.status ? 'emerald' : 'slate'}>
                        {selectedEntry.status ? t('plugins.statusOn') : t('plugins.statusOff')}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {codeUrl ? (
                        <a
                          href={codeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          {t('plugins.openInVsCode')}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={onOpenSettings}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                          title={t('plugins.codeServerNotConfigured')}
                        >
                          <Settings className="h-3.5 w-3.5 text-slate-400" />
                          {t('plugins.configureVsCode')}
                        </button>
                      )}
                    </div>
                  </div>

                  {!selectedFile && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('plugins.fileMissingDetail', { file: `${selectedEntry.name}.js` })}</span>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">
                      {t('plugins.descriptionLabel')}
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={selectedEntry.description}
                      onChange={(e) =>
                        updateEntry(selectedIndex, { description: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                    />
                  </div>

                  {selectedFile?.help && (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70">
                      <button
                        type="button"
                        onClick={() => setHelpOpen((o) => !o)}
                        className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-medium text-slate-300 hover:text-white"
                      >
                        {helpOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        {t('plugins.helpHeader')}
                      </button>
                      {helpOpen && (
                        <pre className="max-h-56 overflow-auto border-t border-slate-800 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-300">
                          {selectedFile.help}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                {/* Parameters */}
                <div className="flex-1 space-y-4 overflow-y-auto p-4">
                  <h4 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    {t('plugins.parametersTitle')}
                  </h4>

                  {(selectedFile?.params ?? []).length === 0 && extraParamKeys.length === 0 ? (
                    <p className="text-xs text-slate-500">{t('plugins.noParameters')}</p>
                  ) : (
                    <div className="space-y-3">
                      {(selectedFile?.params ?? []).map((def) => {
                        const val = selectedEntry.parameters?.[def.name] ?? def.default ?? '';
                        const isDefault = val === (def.default ?? '');
                        return (
                          <ParamRow
                            key={def.name}
                            def={def}
                            value={val}
                            canEdit={canEdit}
                            isDefault={isDefault}
                            onChange={(nextVal) => updateParam(selectedIndex, def.name, nextVal)}
                            onReset={() => updateParam(selectedIndex, def.name, def.default ?? '')}
                            resetLabel={t('plugins.resetDefault')}
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Extra / custom parameters */}
                  {(extraParamKeys.length > 0 || canEdit) && (
                    <div className="space-y-2 border-t border-slate-800 pt-4">
                      {extraParamKeys.length > 0 && (
                        <>
                          <h5 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                            {t('plugins.extraParameters')}
                          </h5>
                          <div className="space-y-2">
                            {extraParamKeys.map((key) => (
                              <div
                                key={key}
                                className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2"
                              >
                                <span className="w-40 shrink-0 truncate font-mono text-xs text-indigo-300" title={key}>
                                  {key}
                                </span>
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={selectedEntry.parameters[key] ?? ''}
                                  onChange={(e) => updateParam(selectedIndex, key, e.target.value)}
                                  className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                                />
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => deleteParam(selectedIndex, key)}
                                    className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                                    title={t('app.delete')}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </>
                      )}

                      {canEdit && (
                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <input
                            type="text"
                            value={newParamKey}
                            onChange={(e) => setNewParamKey(e.target.value)}
                            placeholder={t('plugins.newParamKey')}
                            className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                          />
                          <input
                            type="text"
                            value={newParamVal}
                            onChange={(e) => setNewParamVal(e.target.value)}
                            placeholder={t('plugins.newParamValue')}
                            className="min-w-[160px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                          />
                          <button
                            type="button"
                            disabled={!newParamKey.trim()}
                            onClick={() => {
                              updateParam(selectedIndex, newParamKey.trim(), newParamVal);
                              setNewParamKey('');
                              setNewParamVal('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t('plugins.addParamBtn')}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Plugin Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <h3 className="text-base font-semibold text-white">{t('plugins.addModalTitle')}</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-slate-800 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder={t('assets.searchPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-slate-100 outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {filteredModalFiles.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">{t('assets.empty')}</div>
              ) : (
                filteredModalFiles.map((file) => {
                  const alreadyIn = configuredNames.has(file.name);
                  return (
                    <button
                      key={file.file}
                      type="button"
                      onClick={() => addPluginFromFile(file)}
                      className="flex w-full items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-left transition hover:border-indigo-500/50 hover:bg-slate-800/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-white">
                            {file.name}
                          </span>
                          {alreadyIn && <Badge variant="emerald">{t('plugins.inList')}</Badge>}
                        </div>
                        {file.description && (
                          <p className="mt-0.5 text-xs text-slate-400">{file.description}</p>
                        )}
                        <p className="mt-1 text-[11px] text-slate-500">
                          {file.file} · {formatBytes(file.size)}
                          {file.author ? ` · ${file.author}` : ''}
                        </p>
                      </div>
                      <Plus className="mt-1 h-4 w-4 shrink-0 text-indigo-400" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ParamRow({
  def,
  value,
  canEdit,
  isDefault,
  onChange,
  onReset,
  resetLabel,
}: {
  def: PluginParamDef;
  value: string;
  canEdit: boolean;
  isDefault: boolean;
  onChange: (nextVal: string) => void;
  onReset: () => void;
  resetLabel: string;
}) {
  const typeLower = (def.type ?? '').toLowerCase();
  const hasOptions = (def.options ?? []).length > 0;
  const isMultiline =
    typeLower === 'note' ||
    typeLower === 'multiline_string' ||
    value.includes('\n') ||
    value.length > 100;

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-medium text-slate-100">{def.text || def.name}</span>
          {def.text && (
            <span className="ml-2 font-mono text-[11px] text-slate-500">{def.name}</span>
          )}
          {def.type && (
            <span className="ml-2 rounded border border-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              {def.type}
            </span>
          )}
        </div>
        {canEdit && !isDefault && (
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] text-indigo-400 hover:underline"
          >
            {resetLabel}
          </button>
        )}
      </div>
      {def.desc && <p className="mb-2 text-[11px] text-slate-400">{def.desc}</p>}

      {typeLower === 'boolean' ? (
        <select
          disabled={!canEdit}
          value={value === 'true' ? 'true' : 'false'}
          onChange={(e) => onChange(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
        >
          <option value="true">{def.on || 'true'} (true)</option>
          <option value="false">{def.off || 'false'} (false)</option>
        </select>
      ) : hasOptions ? (
        <select
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full max-w-sm rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
        >
          {!def.options!.some((o) => o.value === value) && value !== '' && (
            <option value={value}>{value}</option>
          )}
          {def.options!.map((o) => (
            <option key={`${o.label}-${o.value}`} value={o.value}>
              {o.label}
              {o.label !== o.value ? ` (${o.value})` : ''}
            </option>
          ))}
        </select>
      ) : typeLower === 'number' ? (
        <input
          type="number"
          disabled={!canEdit}
          min={def.min}
          max={def.max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
        />
      ) : isMultiline ? (
        <textarea
          rows={3}
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
        />
      ) : (
        <input
          type="text"
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
        />
      )}
    </div>
  );
}
