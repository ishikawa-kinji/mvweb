import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { AppShell } from './layouts/AppShell';
import { ProjectBrowserPage } from './features/projects/ProjectBrowserPage';
import { ProjectWorkspacePage } from './features/projects/ProjectWorkspacePage';
import { AdminPage } from './features/admin/AdminPage';

function AppRoutes() {
  const { user, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        {t('app.loading')}
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<ProjectBrowserPage />} />
        <Route path="/projects/:projectId" element={<ProjectWorkspacePage />} />
        <Route
          path="/admin"
          element={user.role === 'admin' ? <AdminPage /> : <Navigate to="/" replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}

export default App;
