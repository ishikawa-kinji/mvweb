import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { GitCommitHorizontal, Save } from 'lucide-react';
import { apiRequest } from '../../../api/client';
import type { GitStatus } from '../../../api/types';
import { Modal } from '../../../components/Modal';
import { useI18n } from '../../../i18n/I18nContext';
import { useDatabase } from '../DatabaseContext';

export function PreCommitDiffModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { projectId, canEdit, dirtyFiles, saveAllDirty } = useDatabase();
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [diff, setDiff] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadGit = useCallback(async () => {
    setLoading(true);
    try {
      const st = await apiRequest<GitStatus>(`/projects/${encodeURIComponent(projectId)}/git/status`);
      setStatus(st);
      if (st.isGitRepo && !st.clean) {
        const d = await apiRequest<{ diff: string }>(`/projects/${encodeURIComponent(projectId)}/git/diff`);
        setDiff(d.diff);
      } else {
        setDiff('');
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadGit();
  }, [loadGit]);

  const handleSaveAll = async () => {
    const ok = await saveAllDirty();
    if (ok) {
      await loadGit();
    }
  };

  const handleCommit = async (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ hash: string }>(
        `/projects/${encodeURIComponent(projectId)}/git/commit`,
        {
          method: 'POST',
          body: JSON.stringify({ message }),
        },
      );
      setMessage('');
      setFeedback({ type: 'ok', text: t('workspace.git.commitSuccess', { hash: res.hash }) });
      await loadGit();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('db.diffAndCommit')} onClose={onClose} wide>
      <div className="space-y-4">
        {dirtyFiles.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <span>{t('db.unsavedBeforeDiff', { count: dirtyFiles.size })}</span>
            {canEdit && (
              <button
                type="button"
                onClick={() => void handleSaveAll()}
                className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-500"
              >
                <Save className="h-3.5 w-3.5" />
                {t('db.saveAll')}
              </button>
            )}
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-400">{t('app.loading')}</div>
        ) : !status?.isGitRepo ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs text-slate-400">
            {t('workspace.git.notARepo')}
          </div>
        ) : status.clean ? (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 text-center text-xs text-emerald-300">
            {t('workspace.git.clean')}
          </div>
        ) : (
          <>
            <pre className="max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-5">
              {diff.split('\n').map((line, idx) => {
                let cls = 'text-slate-300';
                if (line.startsWith('+') && !line.startsWith('+++')) cls = 'bg-emerald-500/15 text-emerald-300';
                else if (line.startsWith('-') && !line.startsWith('---')) cls = 'bg-rose-500/15 text-rose-300';
                else if (line.startsWith('@@')) cls = 'bg-sky-500/10 text-sky-300';
                else if (line.startsWith('diff --git')) cls = 'font-bold text-indigo-300';
                return (
                  <div key={idx} className={`whitespace-pre px-1 ${cls}`}>
                    {line || ' '}
                  </div>
                );
              })}
            </pre>

            {canEdit && (
              <form onSubmit={(e) => void handleCommit(e)} className="space-y-2">
                <input
                  type="text"
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t('workspace.git.commitPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-500"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy || !message.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <GitCommitHorizontal className="h-3.5 w-3.5" />
                    {t('workspace.git.commitAction')}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
