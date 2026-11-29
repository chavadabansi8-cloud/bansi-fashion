import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { APP_PANEL, isAdminPanel, isWorkerPanel } from './config/panel';
import { isApkWebView } from './utils/platform';
import './index.css';

const Login = lazy(() => import('./pages/Login'));
const WorkerDashboard = lazy(() => import('./pages/WorkerDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));

const ProtectedRoute = ({ children, requiredRole }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!user) return <Navigate to="/login" replace />;
  if (requiredRole && user.role !== requiredRole) {
    const target = user.role === 'admin' ? '/admin' : '/dashboard';
    return <Navigate to={target} replace />;
  }

  return children;
};

const AppRoutes = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  const userHome = user?.role === 'admin' ? '/admin' : '/dashboard';

  return (
    <Suspense fallback={<div className="loading"><div className="spinner" /></div>}>
      <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to={userHome} replace /> : <Login />}
      />

      {(APP_PANEL === 'all' || isWorkerPanel) && (
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute requiredRole="worker">
              <WorkerDashboard />
            </ProtectedRoute>
          }
        />
      )}

      {(APP_PANEL === 'all' || isAdminPanel) && (
        <Route
          path="/admin"
          element={
            <ProtectedRoute requiredRole="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
      )}

      <Route
        path="/"
        element={
          user
            ? <Navigate to={userHome} replace />
            : <Navigate to="/login" replace />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

function App() {
  useEffect(() => {
    if (isApkWebView()) {
      document.body.classList.add('apk-webview');
      if (localStorage.getItem('bf_apk_dark') === '1') {
        document.body.classList.add('apk-dark');
      }
    } else {
      document.body.classList.remove('apk-webview');
      document.body.classList.remove('apk-dark');
    }
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#1a1a2e',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '12px',
            },
            success: {
              iconTheme: { primary: '#43e97b', secondary: '#fff' }
            },
            error: {
              iconTheme: { primary: '#fc8181', secondary: '#fff' }
            }
          }}
        />
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
