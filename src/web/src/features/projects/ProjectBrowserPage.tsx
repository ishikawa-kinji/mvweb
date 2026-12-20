import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, FolderOpen, GitBranch, Info, Play, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../api/client';
import type { ProjectListItem } from '../../api/types';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, roleBadgeVariant } from '../../components/Badge';

export function ProjectBrowserPage() {
  const { t } = useI18n();
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{ projects: ProjectListItem[] }>('/projects');
      setProjects(data.projects);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="w-full px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('projects.title')}</h1>
          <p className="mt-1 text-sm text-slate-400">{t('projects.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          {t('app.reload')}
        </button>
      </div>

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-indigo-500/20 bg-indigo-500/5 px-4 py-3 text-sm text-indigo-200/90">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
        <span>{t('projects.licenseNotice')}</span>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-400">{t('app.loading')}</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
          <FolderOpen className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <h2 className="text-base font-semibold text-slate-200">{t('projects.emptyTitle')}</h2>
          <p className="mt-1 text-sm text-slate-400">{t('projects.emptyBody')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          {projects.map((p) => {
            const title = p.meta?.displayName || p.gameTitle || p.id;
            const changeCount = p.git?.files?.length ?? 0;

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/80 p-5 shadow-sm transition hover:border-slate-700"
              >
                <div>
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold text-white">{title}</h2>
                      <p className="truncate font-mono text-xs text-slate-400">{p.id}</p>
                    </div>
                    <Badge variant={roleBadgeVariant(p.effectiveRole)}>
                      {t(`roles.${p.effectiveRole}`)}
                    </Badge>
                  </div>

                  {p.meta?.description && (
                    <p className="mb-3 line-clamp-2 text-sm text-slate-300">{p.meta.description}</p>
                  )}

                  <div className="mb-4 flex flex-wrap gap-2 text-xs text-slate-400">
                    <Badge variant="slate">
                      {t('projects.mvVersion')}: {p.mvVersion || '—'}
                    </Badge>
                    {p.locale && (
                      <Badge variant="slate">
                        {t('projects.locale')}: {p.locale}
                      </Badge>
                    )}
                    {p.git?.isGitRepo ? (
                      p.git.clean ? (
                        <Badge variant="emerald">
                          <GitBranch className="h-3 w-3" />
                          {t('projects.gitClean')}
                        </Badge>
                      ) : (
                        <Badge variant="amber">
                          <GitBranch className="h-3 w-3" />
                          {t('projects.gitChanges', { count: changeCount })}
                        </Badge>
                      )
                    ) : (
                      <Badge variant="slate">{t('projects.gitNoRepo')}</Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 border-t border-slate-800 pt-3">
                  <Link
                    to={`/projects/${encodeURIComponent(p.id)}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500"
                  >
                    <FolderOpen className="h-4 w-4" />
                    {t('projects.openWorkspace')}
                  </Link>
                  <a
                    href={`/play/${encodeURIComponent(p.id)}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
                    title={t('projects.playtestNewTab')}
                  >
                    <Play className="h-4 w-4 text-emerald-400" />
                    <ExternalLink className="h-3 w-3 text-slate-400" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
