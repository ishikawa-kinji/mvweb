import { AlertTriangle, RefreshCw, Users, Wifi, WifiOff, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useCollab } from './CollabContext';

export function PresenceBar() {
  const collab = useCollab();
  const { t } = useI18n();
  if (!collab) return null;

  return (
    <div className="flex items-center gap-2">
      <div
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
          collab.connected
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
        }`}
        title={collab.connected ? t('collab.connected') : t('collab.reconnecting')}
      >
        {collab.connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
        <span>{collab.connected ? t('collab.live') : t('collab.offline')}</span>
      </div>

      {collab.users.length > 0 && (
        <div className="flex items-center -space-x-1.5" title={t('collab.onlineCount', { count: collab.users.length })}>
          {collab.users.slice(0, 6).map((u) => {
            const isSelf = u.clientId === collab.selfClientId;
            const initials = (u.displayName || u.username).slice(0, 2).toUpperCase();
            const loc = u.activeFile ? `${u.activeTab} · ${u.activeFile}` : u.activeTab;
            return (
              <div
                key={u.clientId}
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold text-white shadow ${
                  isSelf ? 'border-white' : 'border-slate-900'
                }`}
                style={{ backgroundColor: u.color }}
                title={`${u.displayName || u.username}${isSelf ? ` (${t('collab.you')})` : ''} — ${loc}`}
              >
                {initials}
              </div>
            );
          })}
          {collab.users.length > 6 && (
            <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-slate-900 bg-slate-700 text-[10px] font-bold text-slate-100">
              +{collab.users.length - 6}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SoftLockBanner({
  file,
  yjsEnabled = false,
}: {
  file: string;
  yjsEnabled?: boolean;
}) {
  const collab = useCollab();
  const { t } = useI18n();
  if (!collab || !file) return null;

  const peers = collab.getPeersOnFile(file);
  if (peers.length === 0) return null;

  const names = peers.map((p) => p.displayName || p.username).join(', ');
  const anyEditing = peers.some((p) => p.editing);

  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
        yjsEnabled
          ? 'border-indigo-500/35 bg-indigo-500/10 text-indigo-200'
          : anyEditing
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
      }`}
    >
      {yjsEnabled ? (
        <Users className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
      ) : (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      )}
      <span>
        {yjsEnabled
          ? t('collab.yjsActiveWith', { names, file })
          : anyEditing
            ? t('collab.softLockEditing', { names, file })
            : t('collab.softLockViewing', { names, file })}
      </span>
    </div>
  );
}

export function ExternalChangeBanner() {
  const collab = useCollab();
  const { t } = useI18n();
  if (!collab || collab.externalChanges.length === 0) return null;

  const isFull = collab.externalChanges.includes('*');
  const displayList = isFull
    ? t('collab.allFiles')
    : collab.externalChanges.slice(0, 4).join(', ') +
      (collab.externalChanges.length > 4 ? ` (+${collab.externalChanges.length - 4})` : '');

  return (
    <div className="border-b border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs text-sky-100 sm:px-6">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>{t('collab.externalChangeMsg', { files: displayList })}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={collab.triggerGlobalReload}
            className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
          >
            <RefreshCw className="h-3 w-3" />
            {t('collab.reloadNow')}
          </button>
          <button
            type="button"
            onClick={collab.clearExternalChanges}
            className="rounded-md border border-sky-400/40 p-1 text-sky-200 hover:bg-sky-500/20"
            title={t('collab.dismiss')}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function CollabToast() {
  const collab = useCollab();
  if (!collab || !collab.toast) return null;
  const isAuto = collab.toast.kind === 'autocommit';
  return (
    <div
      className={`fixed right-5 bottom-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur ${
        isAuto
          ? 'border-indigo-500/40 bg-slate-900/95 text-indigo-100'
          : 'border-emerald-500/40 bg-slate-900/95 text-emerald-100'
      }`}
    >
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${isAuto ? 'bg-indigo-400' : 'bg-emerald-400'}`}
      />
      <span className="flex-1 truncate">{collab.toast.text}</span>
      <button
        type="button"
        onClick={collab.dismissToast}
        className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
