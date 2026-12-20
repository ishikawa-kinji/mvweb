import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  Blocks,
  Database,
  ExternalLink,
  FileJson,
  GitBranch,
  GitCommitHorizontal,
  Image as ImageIcon,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plug,
  RefreshCw,
  Save,
  Settings,
} from 'lucide-react';
import { apiRequest, apiRequestText, ApiError } from '../../api/client';
import type {
  DataFileInfo,
  GitStatus,
  ProjectDetailResponse,
  ProjectInfo,
  ProjectMeta,
  Role,
} from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, roleBadgeVariant } from '../../components/Badge';
import { CollabProvider, useCollab } from '../collab/CollabContext';
import {
  CollabToast,
  ExternalChangeBanner,
  PresenceBar,
  SoftLockBanner,
} from '../collab/CollabWidgets';
import { GitHistoryPanel } from '../collab/GitHistoryPanel';

const DatabaseEditorView = lazy(() =>
  import('../database/editors/DatabaseEditorView').then((m) => ({ default: m.DatabaseEditorView })),
);
const MapEventsWorkspace = lazy(() =>
  import('../events/MapEventsWorkspace').then((m) => ({ default: m.MapEventsWorkspace })),
);
const MapEditorWorkspace = lazy(() =>
  import('../mapeditor/MapEditorWorkspace').then((m) => ({ default: m.MapEditorWorkspace })),
);
const ResourceManagerView = lazy(() =>
  import('../assets/ResourceManagerView').then((m) => ({ default: m.ResourceManagerView })),
);
const PluginManagerView = lazy(() =>
  import('../plugins/PluginManagerView').then((m) => ({ default: m.PluginManagerView })),
);

const VALID_TABS = new Set<TabKey>([
  'overview',
  'mapeditor',
  'database',
  'events',
  'assets',
  'plugins',
  'data',
  'git',
  'playtest',
]);

const SIDEBAR_STORAGE_KEY = 'mvweb.sidebarCollapsed';

function TabPresenceSync({ tab }: { tab: TabKey }) {
  const collab = useCollab();
  useEffect(() => {
    if (!collab) return;
    // Map/Events/Database/DataFiles manage activeFile themselves.
    if (tab !== 'mapeditor' && tab !== 'events' && tab !== 'database' && tab !== 'data') {
      collab.setPresence({ activeTab: tab, activeFile: '', editing: false });
    }
  }, [collab, tab]);
  return null;
}

type TabKey =
  | 'overview'
  | 'mapeditor'
  | 'database'
  | 'events'
  | 'assets'
  | 'plugins'
  | 'data'
  | 'git'
  | 'playtest';

export function ProjectWorkspacePage() {
  const { projectId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useI18n();
  const rawTab = searchParams.get('tab') as TabKey | null;
  const tab: TabKey = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'overview';
  const setTab = useCallback(
    (next: TabKey) => {
      setSearchParams({ tab: next }, { replace: true });
    },
    [setSearchParams],
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [dbDirtyCount, setDbDirtyCount] = useState(0);
  const [eventsDirty, setEventsDirty] = useState(false);
  const [mapDirty, setMapDirty] = useState(false);
  const [pluginsDirty, setPluginsDirty] = useState(false);
  const [rawDataDirty, setRawDataDirty] = useState(false);
  const anyUnsaved = mapDirty || dbDirtyCount > 0 || eventsDirty || pluginsDirty || rawDataDirty;

  useEffect(() => {
    if (!anyUnsaved) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [anyUnsaved]);
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<Role>('viewer');
  const [gitStatus, setGitStatus] = useState<GitStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canEdit = effectiveRole === 'editor' || effectiveRole === 'admin';
  const isAdmin = effectiveRole === 'admin';

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<ProjectDetailResponse>(
        `/projects/${encodeURIComponent(projectId)}`,
      );
      setProject(data.project);
      setEffectiveRole(data.effectiveRole);
      setGitStatus(data.git);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const refreshGit = useCallback(async () => {
    if (!projectId) return;
    try {
      const st = await apiRequest<GitStatus>(
        `/projects/${encodeURIComponent(projectId)}/git/status`,
      );
      setGitStatus(st);
    } catch {
      // ignore
    }
  }, [projectId]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  if (loading) {
    return <div className="p-8 text-sm text-slate-400">{t('app.loading')}</div>;
  }

  if (error || !project) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error || 'Project not found'}
        </div>
        <Link to="/" className="mt-4 inline-flex items-center gap-1.5 text-sm text-indigo-400 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          {t('projects.backToList')}
        </Link>
      </div>
    );
  }

  const displayTitle = project.meta.displayName || project.gameTitle || project.id;
  const changeCount = gitStatus?.files?.length ?? 0;

  return (
    <CollabProvider projectId={project.id} canEdit={canEdit} onGitChanged={() => void refreshGit()}>
      <TabPresenceSync tab={tab} />
      <div className="flex flex-1 flex-col">
        {/* Workspace top bar */}
        <div className="border-b border-slate-800 bg-slate-900/60 px-4 py-3 sm:px-6">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                to="/"
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('projects.backToList')}
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-semibold text-white">{displayTitle}</h1>
                  <Badge variant={roleBadgeVariant(effectiveRole)}>
                    {t(`roles.${effectiveRole}`)}
                  </Badge>
                  {gitStatus?.isGitRepo && (
                    <Badge variant={gitStatus.clean ? 'emerald' : 'amber'}>
                      <GitBranch className="h-3 w-3" />
                      {gitStatus.clean
                        ? t('projects.gitClean')
                        : t('projects.gitChanges', { count: changeCount })}
                    </Badge>
                  )}
                </div>
                <p className="font-mono text-xs text-slate-400">
                  {project.id} · {project.mvVersion}
                  {project.locale ? ` · ${project.locale}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <PresenceBar />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('playtest')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Play className="h-3.5 w-3.5 text-emerald-400" />
                  {t('projects.playtestEmbed')}
                </button>
                <a
                  href={`/play/${encodeURIComponent(project.id)}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Play className="h-3.5 w-3.5" />
                  {t('projects.playtestNewTab')}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        </div>

        <ExternalChangeBanner />

      {project.meta.banner && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 sm:px-6">
          <div className="flex w-full items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{project.meta.banner}</span>
          </div>
        </div>
      )}

      {/* Main split */}
      <div className="flex w-full flex-1 flex-col md:flex-row">
        {/* Collapsible Sidebar */}
        <aside
          className={`w-full shrink-0 border-b border-slate-800 bg-slate-950/50 p-2 md:border-r md:border-b-0 ${
            sidebarCollapsed ? 'md:w-14' : 'md:w-56'
          } transition-[width] duration-150`}
        >
          <div className={`mb-2 hidden md:flex ${sidebarCollapsed ? 'justify-center' : 'justify-end'}`}>
            <button
              type="button"
              onClick={toggleSidebar}
              title={sidebarCollapsed ? t('workspace.sidebar.expand') : t('workspace.sidebar.collapse')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-900 hover:text-slate-100"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>
          <div className="space-y-1">
            <SidebarBtn
              active={tab === 'overview'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.overview')}
              onClick={() => setTab('overview')}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>{t('workspace.sidebar.overview')}</span>}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'mapeditor'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.mapEditor')}
              dot={mapDirty}
              onClick={() => setTab('mapeditor')}
            >
              <MapIcon className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{t('workspace.sidebar.mapEditor')}</span>
                  {mapDirty && <span className="h-2 w-2 rounded-full bg-amber-400" />}
                </>
              )}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'database'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.database')}
              dot={dbDirtyCount > 0}
              onClick={() => setTab('database')}
            >
              <Database className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{t('workspace.sidebar.database')}</span>
                  {dbDirtyCount > 0 && (
                    <span className="rounded-full bg-amber-500/20 px-1.5 text-[11px] font-medium text-amber-300">
                      {dbDirtyCount}
                    </span>
                  )}
                </>
              )}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'events'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.events')}
              dot={eventsDirty}
              onClick={() => setTab('events')}
            >
              <Blocks className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{t('workspace.sidebar.events')}</span>
                  {eventsDirty && <span className="h-2 w-2 rounded-full bg-amber-400" />}
                </>
              )}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'assets'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.assets')}
              onClick={() => setTab('assets')}
            >
              <ImageIcon className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>{t('workspace.sidebar.assets')}</span>}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'plugins'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.plugins')}
              dot={pluginsDirty}
              onClick={() => setTab('plugins')}
            >
              <Plug className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{t('workspace.sidebar.plugins')}</span>
                  {pluginsDirty && <span className="h-2 w-2 rounded-full bg-amber-400" />}
                </>
              )}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'data'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.dataFiles')}
              dot={rawDataDirty}
              onClick={() => setTab('data')}
            >
              <FileJson className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{t('workspace.sidebar.dataFiles')}</span>
                  {rawDataDirty && <span className="h-2 w-2 rounded-full bg-amber-400" />}
                </>
              )}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'git'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.git')}
              dot={Boolean(gitStatus?.isGitRepo && !gitStatus.clean)}
              onClick={() => setTab('git')}
            >
              <GitBranch className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left">{t('workspace.sidebar.git')}</span>
                  {gitStatus?.isGitRepo && !gitStatus.clean && (
                    <span className="rounded-full bg-amber-500/20 px-1.5 text-[11px] font-medium text-amber-300">
                      {changeCount}
                    </span>
                  )}
                </>
              )}
            </SidebarBtn>
            <SidebarBtn
              active={tab === 'playtest'}
              collapsed={sidebarCollapsed}
              title={t('workspace.sidebar.playtest')}
              onClick={() => setTab('playtest')}
            >
              <Play className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>{t('workspace.sidebar.playtest')}</span>}
            </SidebarBtn>
          </div>
        </aside>

        {/* Active pane */}
        <section
          className={`flex min-w-0 flex-1 flex-col ${
            tab === 'mapeditor' ? 'h-[calc(100vh-116px)] min-h-[520px] p-0' : 'p-4 sm:p-6'
          }`}
        >
          <Suspense fallback={<div className="p-8 text-sm text-slate-400">{t('app.loading')}</div>}>
          {tab === 'mapeditor' && (
            <MapEditorWorkspace
              projectId={project.id}
              canEdit={canEdit}
              onSavedAny={() => void refreshGit()}
              onDirtyChange={setMapDirty}
            />
          )}
          {tab === 'overview' && (
            <SettingsTab
              project={project}
              canEdit={canEdit}
              onSaved={(meta, effectiveCodeServerUrlTemplate) => {
                setProject({
                  ...project,
                  hasMetaFile: true,
                  meta,
                  effectiveCodeServerUrlTemplate,
                });
                void refreshGit();
              }}
            />
          )}
          {tab === 'database' && (
            <DatabaseEditorView
              projectId={project.id}
              canEdit={canEdit}
              onSavedAny={() => void refreshGit()}
              onDirtyCountChange={setDbDirtyCount}
            />
          )}
          {tab === 'events' && (
            <MapEventsWorkspace
              projectId={project.id}
              canEdit={canEdit}
              onSavedAny={() => void refreshGit()}
              onDirtyChange={setEventsDirty}
            />
          )}
          {tab === 'assets' && (
            <ResourceManagerView
              projectId={project.id}
              canEdit={canEdit}
              onChanged={() => void refreshGit()}
            />
          )}
          {tab === 'plugins' && (
            <PluginManagerView
              project={project}
              canEdit={canEdit}
              onSaved={() => void refreshGit()}
              onDirtyChange={setPluginsDirty}
              onOpenSettings={() => setTab('overview')}
            />
          )}
          {tab === 'data' && (
            <DataFilesTab
              projectId={project.id}
              canEdit={canEdit}
              onSaved={() => void refreshGit()}
              onDirtyChange={setRawDataDirty}
            />
          )}
          {tab === 'git' && (
            <GitTab
              projectId={project.id}
              gitStatus={gitStatus}
              canEdit={canEdit}
              isAdmin={isAdmin}
              onRefresh={refreshGit}
              onOpenSettings={() => setTab('overview')}
            />
          )}
          {tab === 'playtest' && <PlaytestTab projectId={project.id} />}
          </Suspense>
        </section>
      </div>
      </div>
      <CollabToast />
    </CollabProvider>
  );
}

function SidebarBtn({
  active,
  collapsed,
  title,
  dot,
  onClick,
  children,
}: {
  active: boolean;
  collapsed?: boolean;
  title?: string;
  dot?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={collapsed ? title : undefined}
      onClick={onClick}
      className={`relative flex w-full items-center rounded-lg py-2 text-sm font-medium transition ${
        collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
      } ${
        active
          ? 'bg-indigo-600/20 text-indigo-300 ring-1 ring-indigo-500/40'
          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
      }`}
    >
      {children}
      {collapsed && dot && (
        <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-400" />
      )}
    </button>
  );
}

function SettingsTab({
  project,
  canEdit,
  onSaved,
}: {
  project: ProjectInfo;
  canEdit: boolean;
  onSaved: (meta: ProjectMeta, effectiveCodeServerUrlTemplate?: string) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<ProjectMeta>(project.meta);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setForm(project.meta);
  }, [project]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setError('');
    try {
      const res = await apiRequest<{ meta: ProjectMeta; effectiveCodeServerUrlTemplate?: string }>(
        `/projects/${encodeURIComponent(project.id)}/meta`,
        {
          method: 'PUT',
          body: JSON.stringify(form),
        },
      );
      setMsg(t('workspace.settings.savedMsg'));
      onSaved(res.meta, res.effectiveCodeServerUrlTemplate);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-white">{t('workspace.settings.title')}</h2>
      <p className="mt-1 text-sm text-slate-400">{t('workspace.settings.subtitle')}</p>

      {!canEdit && (
        <div className="mt-4 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300">
          {t('workspace.settings.readOnlyHint')}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {error}
        </div>
      )}
      {msg && (
        <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {msg}
        </div>
      )}

      <form onSubmit={(e) => void onSubmit(e)} className="mt-5 space-y-5">
        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t('workspace.settings.displayName')}
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.displayName ?? ''}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              placeholder={project.gameTitle || project.id}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t('workspace.settings.description')}
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={form.description ?? ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t('workspace.settings.banner')}
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.banner ?? ''}
              onChange={(e) => setForm({ ...form, banner: e.target.value })}
              placeholder={t('workspace.settings.bannerPlaceholder')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            {t('workspace.settings.gitSection')}
          </h3>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form.git?.autoCommit ?? false}
              onChange={(e) =>
                setForm({ ...form, git: { ...form.git, autoCommit: e.target.checked } })
              }
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-indigo-500"
            />
            {t('workspace.settings.autoCommit')}
          </label>
          <div className="max-w-xs">
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t('workspace.settings.autoCommitInterval')}
            </label>
            <input
              type="number"
              min={1}
              max={120}
              disabled={!canEdit}
              value={form.git?.autoCommitIntervalMinutes ?? 5}
              onChange={(e) =>
                setForm({
                  ...form,
                  git: {
                    ...form.git,
                    autoCommitIntervalMinutes: Math.max(1, Number(e.target.value) || 5),
                  },
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            {t('workspace.settings.externalEditors')}
          </h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t('workspace.settings.codeServerTemplate')}
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.externalEditors?.pluginCodeUrlTemplate ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  externalEditors: { pluginCodeUrlTemplate: e.target.value },
                })
              }
              placeholder="https://code.example.local/?folder=/projects/{{projectId}}&file=js/plugins/{{filename}}"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
            <p className="mt-1 text-xs text-slate-500">
              {t('workspace.settings.codeServerHint')}
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {busy ? t('app.saving') : t('app.save')}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

function DataFilesTab({
  projectId,
  canEdit,
  onSaved,
  onDirtyChange,
}: {
  projectId: string;
  canEdit: boolean;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useI18n();
  const collab = useCollab();
  const [files, setFiles] = useState<DataFileInfo[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [original, setOriginal] = useState('');
  const [content, setContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const isDirty = selected !== '' && content !== original;

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    collab?.setPresence({
      activeTab: 'data',
      activeFile: selected ? `data/${selected}` : '',
      editing: isDirty,
    });
  }, [collab, selected, isDirty]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<{ files: DataFileInfo[] }>(
          `/projects/${encodeURIComponent(projectId)}/data`,
        );
        setFiles(res.files);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
  }, [projectId]);

  const openFile = async (name: string) => {
    if (isDirty && !window.confirm(t('workspace.data.discardPrompt'))) {
      return;
    }
    setSelected(name);
    setLoadingFile(true);
    setMsg('');
    setError('');
    try {
      const text = await apiRequestText(
        `/projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(name)}`,
      );
      setOriginal(text);
      setContent(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingFile(false);
    }
  };

  const saveFile = async () => {
    if (!selected) return;
    setError('');
    setMsg('');
    try {
      JSON.parse(content);
    } catch (err) {
      setError(
        t('workspace.data.invalidJson', {
          msg: err instanceof Error ? err.message : String(err),
        }),
      );
      return;
    }

    setSaving(true);
    try {
      const normalized = await apiRequestText(
        `/projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(selected)}`,
        {
          method: 'PUT',
          body: content,
        },
      );
      setOriginal(normalized);
      setContent(normalized);
      setMsg(t('workspace.data.savedMsg', { file: selected }));
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit && isDirty && !saving) void saveFile();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-4 space-y-2">
        <div>
          <h2 className="text-lg font-semibold text-white">{t('workspace.data.title')}</h2>
          <p className="mt-1 text-sm text-slate-400">{t('workspace.data.subtitle')}</p>
        </div>
        {selected && <SoftLockBanner file={`data/${selected}`} />}
      </div>

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
        <div className="max-h-[68vh] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/70 p-2">
          <div className="space-y-0.5">
            {files.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => void openFile(f.name)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                  selected === f.name
                    ? 'bg-indigo-600/20 font-medium text-indigo-300'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="truncate font-mono">{f.name}</span>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {Math.max(1, Math.round(f.size / 1024))} KB
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-[420px] flex-col rounded-xl border border-slate-800 bg-slate-900/70">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
              {t('workspace.data.selectFile')}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-medium text-white">{selected}</span>
                  {isDirty && <Badge variant="amber">{t('app.unsavedChanges')}</Badge>}
                  {!canEdit && <Badge variant="slate">{t('app.readOnly')}</Badge>}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    disabled={saving || !isDirty}
                    onClick={() => void saveFile()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? t('app.saving') : t('app.save')}
                  </button>
                )}
              </div>

              {error && (
                <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
                  {error}
                </div>
              )}
              {msg && (
                <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-300">
                  {msg}
                </div>
              )}

              {loadingFile ? (
                <div className="p-6 text-sm text-slate-400">{t('app.loading')}</div>
              ) : (
                <textarea
                  readOnly={!canEdit}
                  spellCheck={false}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    setMsg('');
                  }}
                  className="flex-1 resize-none rounded-b-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200 outline-none"
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function GitTab({
  projectId,
  gitStatus,
  canEdit,
  isAdmin,
  onRefresh,
  onOpenSettings,
}: {
  projectId: string;
  gitStatus: GitStatus | null;
  canEdit: boolean;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onOpenSettings: () => void;
}) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [diffText, setDiffText] = useState<string>('');
  const [diffLoading, setDiffLoading] = useState(false);
  const [commitMsg, setCommitMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDiff = useCallback(
    async (file: string) => {
      if (!gitStatus?.isGitRepo) return;
      setSelectedFile(file);
      setDiffLoading(true);
      try {
        const q = file ? `?file=${encodeURIComponent(file)}` : '';
        const res = await apiRequest<{ diff: string }>(
          `/projects/${encodeURIComponent(projectId)}/git/diff${q}`,
        );
        setDiffText(res.diff);
      } catch (err) {
        setDiffText(err instanceof Error ? err.message : String(err));
      } finally {
        setDiffLoading(false);
      }
    },
    [projectId, gitStatus?.isGitRepo],
  );

  useEffect(() => {
    if (gitStatus?.isGitRepo && !gitStatus.clean && !selectedFile) {
      void loadDiff('');
    }
  }, [gitStatus, selectedFile, loadDiff]);

  const handleCommit = async (e: FormEvent) => {
    e.preventDefault();
    if (!commitMsg.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ hash: string }>(
        `/projects/${encodeURIComponent(projectId)}/git/commit`,
        {
          method: 'POST',
          body: JSON.stringify({ message: commitMsg }),
        },
      );
      setCommitMsg('');
      setDiffText('');
      setSelectedFile('');
      setFeedback({ type: 'ok', text: t('workspace.git.commitSuccess', { hash: res.hash }) });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async (action: 'pull' | 'push') => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ output: string }>(
        `/projects/${encodeURIComponent(projectId)}/git/${action}`,
        { method: 'POST' },
      );
      setFeedback({ type: 'ok', text: res.output || `git ${action} OK` });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const diffLines = useMemo(() => (diffText ? diffText.split('\n') : []), [diffText]);

  if (!gitStatus?.isGitRepo) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
        {t('workspace.git.notARepo')}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">{t('workspace.git.title')}</h2>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
            <Badge variant="sky">
              <GitBranch className="h-3 w-3" />
              {gitStatus.branch || 'HEAD'}
            </Badge>
            {(gitStatus.ahead > 0 || gitStatus.behind > 0) && (
              <span className="font-mono">
                ↑{gitStatus.ahead} ↓{gitStatus.behind}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t('app.reload')}
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSync('pull')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                {t('workspace.git.pull')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSync('push')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                {t('workspace.git.push')}
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`whitespace-pre-wrap rounded-lg border px-4 py-2.5 font-mono text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {gitStatus.clean ? (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-6 text-center text-sm text-emerald-300">
          {t('workspace.git.clean')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-slate-300">
                  {t('workspace.git.changedFiles', { count: gitStatus.files.length })}
                </span>
                <button
                  type="button"
                  onClick={() => void loadDiff('')}
                  className="text-xs text-indigo-400 hover:underline"
                >
                  {t('workspace.git.allDiff')}
                </button>
              </div>
              <div className="max-h-64 space-y-0.5 overflow-y-auto">
                {gitStatus.files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => void loadDiff(f.path)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      selectedFile === f.path
                        ? 'bg-indigo-600/20 text-indigo-200'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className={`w-6 shrink-0 font-mono font-bold ${
                        f.untracked
                          ? 'text-emerald-400'
                          : f.status.includes('D')
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {f.status}
                    </span>
                    <span className="truncate font-mono">{f.path}</span>
                  </button>
                ))}
              </div>
            </div>

            {canEdit ? (
              <form
                onSubmit={(e) => void handleCommit(e)}
                className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <GitCommitHorizontal className="h-4 w-4 text-indigo-400" />
                  {t('workspace.git.commitTitle')}
                </h3>
                <textarea
                  rows={3}
                  required
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder={t('workspace.git.commitPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
                />
                {user && (
                  <p className="font-mono text-[11px] text-slate-500">
                    {t('workspace.git.commitAuthor', {
                      name: user.displayName || user.username,
                      email: user.email || `${user.username}@mvweb.local`,
                    })}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy || !commitMsg.trim()}
                  className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {t('workspace.git.commitAction')}
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
                {t('workspace.git.readOnlyNote')}
              </div>
            )}
          </div>

          <div className="flex min-h-[380px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            <div className="border-b border-slate-800 bg-slate-900 px-4 py-2 font-mono text-xs text-slate-300">
              {selectedFile || t('workspace.git.allDiff')}
            </div>
            {diffLoading ? (
              <div className="p-4 text-xs text-slate-400">{t('app.loading')}</div>
            ) : diffLines.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">{t('workspace.git.noDiff')}</div>
            ) : (
              <pre className="flex-1 overflow-auto p-3 font-mono text-xs leading-5">
                {diffLines.map((line, idx) => {
                  let cls = 'text-slate-300';
                  if (line.startsWith('+') && !line.startsWith('+++')) {
                    cls = 'bg-emerald-500/15 text-emerald-300';
                  } else if (line.startsWith('-') && !line.startsWith('---')) {
                    cls = 'bg-rose-500/15 text-rose-300';
                  } else if (line.startsWith('@@')) {
                    cls = 'bg-sky-500/10 text-sky-300';
                  } else if (line.startsWith('diff --git')) {
                    cls = 'font-bold text-indigo-300';
                  }
                  return (
                    <div key={idx} className={`whitespace-pre px-1 ${cls}`}>
                      {line || ' '}
                    </div>
                  );
                })}
              </pre>
            )}
          </div>
        </div>
      )}

      <GitHistoryPanel
        projectId={projectId}
        canEdit={canEdit}
        isAdmin={isAdmin}
        onChanged={onRefresh}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
}

function PlaytestTab({ projectId }: { projectId: string }) {
  const { t } = useI18n();
  const [reloadKey, setReloadKey] = useState(0);
  const url = `/play/${encodeURIComponent(projectId)}/`;

  return (
    <div className="flex flex-1 flex-col space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">{t('workspace.playtest.title')}</h2>
          <p className="text-xs text-slate-400">
            {t('workspace.playtest.subtitle', { id: projectId })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t('workspace.playtest.reloadFrame')}
          </button>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t('workspace.playtest.openNewTab')}
          </a>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
        <iframe
          key={reloadKey}
          src={url}
          title={`Playtest ${projectId}`}
          className="h-[660px] w-full border-0 bg-black"
          allow="autoplay; fullscreen"
        />
      </div>
    </div>
  );
}
