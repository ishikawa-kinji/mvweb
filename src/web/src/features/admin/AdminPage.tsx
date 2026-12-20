import { useEffect, useState, type FormEvent } from 'react';
import { FolderKey, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../../api/client';
import type { ProjectInfo, ProjectPermission, Role, User } from '../../api/types';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, roleBadgeVariant } from '../../components/Badge';
import { Modal } from '../../components/Modal';

export function AdminPage() {
  const { t } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [permUser, setPermUser] = useState<User | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{ users: User[] }>('/admin/users');
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleDelete = async (u: User) => {
    if (!window.confirm(t('admin.deleteConfirm', { name: u.username }))) return;
    setError('');
    try {
      await apiRequest(`/admin/users/${u.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'last_admin') {
        setError(t('admin.lastAdminError'));
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  };

  return (
    <div className="w-full px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('admin.title')}</h1>
          <p className="mt-1 text-sm text-slate-400">{t('admin.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          {t('admin.newUser')}
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {toast}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-900 text-xs text-slate-400 uppercase">
            <tr>
              <th className="px-4 py-3">{t('admin.colUser')}</th>
              <th className="px-4 py-3">{t('admin.colEmail')}</th>
              <th className="px-4 py-3">{t('admin.colRole')}</th>
              <th className="px-4 py-3">{t('admin.colStatus')}</th>
              <th className="px-4 py-3">{t('admin.colProjects')}</th>
              <th className="px-4 py-3 text-right">{t('admin.colActions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {t('app.loading')}
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{u.displayName || u.username}</div>
                    <div className="font-mono text-xs text-slate-400">{u.username}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{u.email || '—'}</td>
                  <td className="px-4 py-3">
                    <Badge variant={roleBadgeVariant(u.role)}>{t(`roles.${u.role}`)}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.isActive ? 'emerald' : 'rose'}>
                      {u.isActive ? t('app.active') : t('app.inactive')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {u.role === 'admin' ? t('admin.allProjects') : u.projectCount}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        title={t('admin.permissions')}
                        onClick={() => setPermUser(u)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
                      >
                        <FolderKey className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title={t('app.edit')}
                        onClick={() => setEditUser(u)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title={t('admin.resetPassword')}
                        onClick={() => setResetUser(u)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                      >
                        <KeyRound className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title={t('app.delete')}
                        onClick={() => void handleDelete(u)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <CreateUserModal
          onClose={() => setCreateOpen(false)}
          onDone={async () => {
            setCreateOpen(false);
            flash(t('admin.userCreated'));
            await load();
          }}
        />
      )}

      {editUser && (
        <EditUserModal
          user={editUser}
          onClose={() => setEditUser(null)}
          onDone={async () => {
            setEditUser(null);
            flash(t('admin.userUpdated'));
            await load();
          }}
        />
      )}

      {resetUser && (
        <ResetPasswordModal
          user={resetUser}
          onClose={() => setResetUser(null)}
          onDone={() => {
            setResetUser(null);
            flash(t('admin.passwordUpdated'));
          }}
        />
      )}

      {permUser && (
        <PermissionsModal
          user={permUser}
          onClose={() => setPermUser(null)}
          onDone={async () => {
            setPermUser(null);
            flash(t('admin.permissionsUpdated'));
            await load();
          }}
        />
      )}
    </div>
  );
}

function CreateUserModal({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('editor');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ username, displayName, email, role, password }),
      });
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('admin.createTitle')} onClose={onClose}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}
        <Field label={t('auth.username')}>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <Field label={t('admin.displayName')}>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <Field label={t('admin.email')}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <Field label={t('admin.role')}>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          >
            <option value="viewer">{t('roles.viewer')}</option>
            <option value="editor">{t('roles.editor')}</option>
            <option value="admin">{t('roles.admin')}</option>
          </select>
        </Field>
        <Field label={t('admin.initialPassword')}>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            {t('app.cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {t('app.create')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditUserModal({
  user,
  onClose,
  onDone,
}: {
  user: User;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState<Role>(user.role);
  const [isActive, setIsActive] = useState(user.isActive);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/admin/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ displayName, email, role, isActive }),
      });
      await onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'last_admin') {
        setError(t('admin.lastAdminError'));
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('admin.editTitle', { name: user.username })} onClose={onClose}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}
        <Field label={t('admin.displayName')}>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <Field label={t('admin.email')}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <Field label={t('admin.role')}>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          >
            <option value="viewer">{t('roles.viewer')}</option>
            <option value="editor">{t('roles.editor')}</option>
            <option value="admin">{t('roles.admin')}</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-indigo-500"
          />
          {t('admin.activeAccount')}
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            {t('app.cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {t('app.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({
  user,
  onClose,
  onDone,
}: {
  user: User;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/admin/users/${user.id}/password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('admin.resetPasswordTitle', { name: user.username })} onClose={onClose}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <p className="text-xs text-slate-400">{t('admin.resetPasswordNote')}</p>
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}
        <Field label={t('admin.initialPassword')}>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            {t('app.cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
          >
            {t('app.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PermissionsModal({
  user,
  onClose,
  onDone,
}: {
  user: User;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [selected, setSelected] = useState<Record<string, '' | 'viewer'>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<{
          permissions: ProjectPermission[];
          projects: ProjectInfo[];
        }>(`/admin/users/${user.id}/permissions`);
        setProjects(res.projects);
        const map: Record<string, '' | 'viewer'> = {};
        for (const p of res.permissions) {
          map[p.projectId] = p.roleOverride === 'viewer' ? 'viewer' : '';
        }
        setSelected(map);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [user.id]);

  const toggleProject = (pid: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (pid in next) delete next[pid];
      else next[pid] = '';
      return next;
    });
  };

  const onSave = async () => {
    setSaving(true);
    setError('');
    try {
      const permissions: ProjectPermission[] = Object.entries(selected).map(
        ([projectId, roleOverride]) => ({
          projectId,
          ...(roleOverride ? { roleOverride } : {}),
        }),
      );
      await apiRequest(`/admin/users/${user.id}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      });
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t('admin.permissionsTitle', { name: user.username })} onClose={onClose} wide>
      {user.role === 'admin' ? (
        <div className="space-y-4">
          <p className="text-sm text-amber-200">{t('admin.permissionsAdminNote')}</p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              {t('app.close')}
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="py-6 text-sm text-slate-400">{t('app.loading')}</div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </div>
          )}
          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60">
            {projects.length === 0 ? (
              <div className="p-4 text-sm text-slate-500">{t('projects.emptyTitle')}</div>
            ) : (
              projects.map((p) => {
                const granted = p.id in selected;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <label className="flex cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={granted}
                        onChange={() => toggleProject(p.id)}
                        className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-indigo-500"
                      />
                      <div>
                        <div className="text-sm font-medium text-white">
                          {p.meta.displayName || p.gameTitle || p.id}
                        </div>
                        <div className="font-mono text-xs text-slate-400">{p.id}</div>
                      </div>
                    </label>
                    {granted && user.role === 'editor' && (
                      <select
                        value={selected[p.id]}
                        onChange={(e) =>
                          setSelected({
                            ...selected,
                            [p.id]: e.target.value as '' | 'viewer',
                          })
                        }
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200"
                      >
                        <option value="">
                          {t('admin.overrideDefault', { role: t(`roles.${user.role}`) })}
                        </option>
                        <option value="viewer">{t('admin.overrideViewer')}</option>
                      </select>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              {t('app.cancel')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave()}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {t('app.save')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-300">{label}</label>
      {children}
    </div>
  );
}
