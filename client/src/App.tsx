import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import LandingPage from './pages/Landing';
import ChatPage from './pages/Chat';
import SettingsPage from './pages/Settings';
import NotFoundPage from './pages/NotFound';
import PrivacyPage from './pages/Privacy';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from './pages/Auth';
import { PageLoader } from './components/Loader';

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useApp();
  if (loading) return <PageLoader label="Preparing your workspace…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useApp();
  if (loading) return <PageLoader label="Loading Abumusa AI…" />;
  if (user) return <Navigate to="/chat" replace />;
  return <>{children}</>;
}

/**
 * Convenience alias: people often guess /auth, /auth?mode=register or
 * /auth?mode=login when sharing links. Send them to the real auth page
 * instead of a dead-end 404.
 */
function AuthAlias() {
  const [params] = useSearchParams();
  const target = params.get('mode') === 'register' ? '/register' : '/login';
  return <Navigate to={target} replace />;
}

export default function App() {
  return (
    <AppProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/login"
          element={
            <GuestOnly>
              <LoginPage />
            </GuestOnly>
          }
        />
        <Route path="/auth" element={<AuthAlias />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route
          path="/register"
          element={
            <GuestOnly>
              <RegisterPage />
            </GuestOnly>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <GuestOnly>
              <ForgotPasswordPage />
            </GuestOnly>
          }
        />
        <Route
          path="/reset-password"
          element={
            <GuestOnly>
              <ResetPasswordPage />
            </GuestOnly>
          }
        />
        <Route
          path="/chat"
          element={
            <Protected>
              <ChatPage />
            </Protected>
          }
        />
        <Route
          path="/chat/:conversationId"
          element={
            <Protected>
              <ChatPage />
            </Protected>
          }
        />
        <Route
          path="/settings"
          element={
            <Protected>
              <SettingsPage />
            </Protected>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppProvider>
  );
}
