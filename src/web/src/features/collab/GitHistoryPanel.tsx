import { useCallback, useEffect, useState } from 'react';
import { Clock, GitCommitHorizontal, History, RotateCcw, Settings } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { Badge } from '../../components/Badge';
import { useI18n } from '../../i18n/I18nContext';
import { useCollab } from './CollabContext';

interface CommitInfo {
  hash: string;
  shortHash: string;
  authorName: string;
  authorEmail: string;
  date: string;
  subject: string;
  files: string[];
}

interface CommitDetail extends CommitInfo {
  diff: string;
}

interface AutoCommitStatus {
  enabled: boolean;
  intervalMinutes: number;
  pending: boolean;
  pendingFiles: string[];
  nextCommitAt?: string;
}

export function GitHistoryPanel({
  projectId,
  canEdit,
  isAdmin,
  onChanged,
  onOpenSettings,
}: {
  projectId: string;
  canEdit: boolean;
  isAdmin: boolean;
  onChanged: () => Promise<void>;
  onOpenSettings: () => void;
}) {
  const { t } = useI18n();
  const collab = useCollab();

  const [autoStatus, setAutoStatus] = useState<AutoCommitStatus | null>(null);
  const [countdown, setCountdown] = useState('');
  const [commits, setCommits] = useState<CommitInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CommitDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!autoStatus?.pending || !autoStatus.nextCommitAt) {
      setCountdown('');
      return;
    }
    const update = () => {
      const targetMs = Date.parse(autoStatus.nextCommitAt!);
      const diffSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      const m = Math.floor(diffSec / 60);
      const s = diffSec % 60;
      setCountdown(`${m}:${String(s).padStart(2, '0')}`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [autoStatus?.pending, autoStatus?.nextCommitAt]);

  const handleFlushAutoCommit = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ committed: boolean; commit?: { hash: string } }>(
        `/projects/${encodeURIComponent(projectId)}/git/autocommit/flush`,
        { method: 'POST' },
      );
      if (res.committed && res.commit) {
        setFeedback({ type: 'ok', text: t('workspace.git.commitSuccess', { hash: res.commit.hash }) });
      }
      await onChanged();
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ac, hist] = await Promise.all([
        apiRequest<AutoCommitStatus>(
          `/projects/${encodeURIComponent(projectId)}/git/autocommit`,
        ),
        apiRequest<{ isGitRepo: boolean; commits: CommitInfo[] }>(
          `/projects/${encodeURIComponent(projectId)}/git/history?limit=40`,
        ),
      ]);
      setAutoStatus(ac);
      setCommits(hist.commits ?? []);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, collab?.lastAutoCommit?.at]);

  const inspectCommit = async (hash: string) => {
    setDetailLoading(true);
    setFeedback(null);
    try {
      const detail = await apiRequest<CommitDetail>(
        `/projects/${encodeURIComponent(projectId)}/git/commits/${encodeURIComponent(hash)}`,
      );
      setSelected(detail);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRollbackFile = async (hash: string, path: string) => {
    if (!window.confirm(t('workspace.git.rollbackFileConfirm', { file: path, hash: hash.slice(0, 7) }))) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ hash: string; message: string }>(
        `/projects/${encodeURIComponent(projectId)}/git/rollback/file`,
        {
          method: 'POST',
          body: JSON.stringify({ hash, path }),
        },
      );
      setFeedback({
        type: 'ok',
        text: t('workspace.git.rollbackSuccess', { hash: res.hash }),
      });
      await onChanged();
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRollbackProject = async (hash: string) => {
    if (!window.confirm(t('workspace.git.rollbackProjectConfirm', { hash: hash.slice(0, 7) }))) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ hash: string; message: string }>(
        `/projects/${encodeURIComponent(projectId)}/git/rollback/project`,
        {
          method: 'POST',
          body: JSON.stringify({ hash }),
        },
      );
      setFeedback({
        type: 'ok',
        text: t('workspace.git.rollbackSuccess', { hash: res.hash }),
      });
      await onChanged();
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 border-t border-slate-800 pt-5">
      {/* Auto-Commit Status Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <Clock className="h-4 w-4 text-indigo-400" />
          <span className="font-semibold text-white">{t('workspace.git.autoCommitTitle')}</span>
          {autoStatus?.enabled ? (
            <Badge variant="emerald">
              {t('workspace.git.autoCommitEnabled', { min: autoStatus.intervalMinutes })}
            </Badge>
          ) : (
            <Badge variant="slate">{t('workspace.git.autoCommitDisabled')}</Badge>
          )}
          {autoStatus?.pending && (
            <Badge variant="amber">
              {t('workspace.git.autoCommitPending', { count: autoStatus.pendingFiles.length })}
              {countdown ? ` · ${countdown}` : ''}
            </Badge>
          )}
          {collab?.lastAutoCommit && (
            <span className="font-mono text-[11px] text-slate-400">
              {t('workspace.git.lastAutoCommit', { hash: collab.lastAutoCommit.hash })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canEdit && autoStatus?.enabled && autoStatus.pending && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleFlushAutoCommit()}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <GitCommitHorizontal className="h-3.5 w-3.5" />
              {t('workspace.git.autoCommitFlushNow')}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
          >
            <Settings className="h-3.5 w-3.5" />
            {t('workspace.git.autoCommitConfigure')}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Commit History & Admin Rollback */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="mb-2 flex items-center gap-2 px-1">
            <History className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">{t('workspace.git.historyTitle')}</h3>
          </div>
          {loading ? (
            <p className="p-2 text-xs text-slate-400">{t('app.loading')}</p>
          ) : commits.length === 0 ? (
            <p className="p-2 text-xs text-slate-500">{t('workspace.git.noHistory')}</p>
          ) : (
            <div className="max-h-96 space-y-1 overflow-y-auto">
              {commits.map((c) => {
                const isSel = selected?.hash === c.hash;
                const dateShort = c.date ? c.date.replace('T', ' ').slice(0, 16) : '';
                return (
                  <button
                    key={c.hash}
                    type="button"
                    onClick={() => void inspectCommit(c.hash)}
                    className={`w-full rounded-lg border p-2.5 text-left transition ${
                      isSel
                        ? 'border-indigo-500/50 bg-indigo-600/15'
                        : 'border-transparent hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-slate-100">{c.subject}</span>
                      <span className="shrink-0 font-mono text-[11px] text-indigo-300">
                        {c.shortHash}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">{c.authorName}</span>
                      <span className="shrink-0 font-mono">{dateShort}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-500">
              {t('workspace.git.selectCommit')}
            </div>
          ) : detailLoading ? (
            <div className="p-4 text-xs text-slate-400">{t('app.loading')}</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <GitCommitHorizontal className="h-4 w-4 text-indigo-400" />
                    <span className="font-mono text-xs font-semibold text-indigo-300">
                      {selected.shortHash}
                    </span>
                    <span className="truncate text-sm font-medium text-white">
                      {selected.subject}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {selected.authorName} &lt;{selected.authorEmail}&gt; ·{' '}
                    {selected.date.replace('T', ' ').slice(0, 19)}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRollbackProject(selected.hash)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t('workspace.git.rollbackProject')}
                  </button>
                )}
              </div>

              {selected.files.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-b border-slate-800 bg-slate-900/40 px-4 py-2">
                  {selected.files.map((f) => (
                    <div
                      key={f}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                    >
                      <span>{f}</span>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRollbackFile(selected.hash, f)}
                          title={t('workspace.git.rollbackFile')}
                          className="text-amber-400 hover:text-amber-200 disabled:opacity-40"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <pre className="max-h-96 flex-1 overflow-auto p-3 font-mono text-xs leading-5">
                {selected.diff.split('\n').map((line, idx) => {
                  let cls = 'text-slate-300';
                  if (line.startsWith('+') && !line.startsWith('+++')) {
                    cls = 'bg-emerald-500/15 text-emerald-300';
                  } else if (line.startsWith('-') && !line.startsWith('---')) {
                    cls = 'bg-rose-500/15 text-rose-300';
                  } else if (line.startsWith('@@')) {
                    cls = 'bg-sky-500/10 text-sky-300';
                  }
                  return (
                    <div key={idx} className={`whitespace-pre px-1 ${cls}`}>
                      {line || ' '}
                    </div>
                  );
                })}
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
