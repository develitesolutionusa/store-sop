import { useCallback, useEffect, useState } from 'react';
import { SessionProvider, useSession } from '@/src/hooks/useSession';
import { useTheme } from '@/src/hooks/useTheme';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useIdleLogout } from '@/src/hooks/useIdleLogout';
import { ToastProvider } from '@/src/components/ui/toast';
import { LogoMark } from '@/src/components/ui/logo-mark';
import { AppLoader } from '@/src/components/ui/loader';
import { LoginPage } from '@/src/features/auth/login-page';
import { EmployeeApp } from '@/src/features/employee/employee-app';
import { AdminApp } from '@/src/features/admin/admin-app';
import { SuperApp } from '@/src/features/super/super-app';
import {
  adminTabFromPath,
  employeeTabFromPath,
  homePathForRole,
  isPathAllowedForRole,
  pathForAdminTab,
  pathForEmployeeTab,
  pathForSuperTab,
  superTabFromPath,
} from '@/src/routes';

function AppRouter() {
  const {
    context,
    loading,
    forcedSignOutMessage,
    recoveryMode,
    clearForcedMessage,
    clearRecoveryMode,
    setContext,
    refreshContext,
    logout,
  } = useSession();
  const { isDark, toggleTheme } = useTheme();
  const isOnline = useOnlineStatus();

  const [pathname, setPathname] = useState<string>(
    () => window.location.pathname || '/'
  );

  const navigate = useCallback((nextPath: string, replace = false) => {
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
    setPathname(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Enforce role route guards on every navigation / session change
  useEffect(() => {
    if (loading) return;
    if (!context) {
      if (pathname !== '/login') {
        navigate('/login', true);
      }
      return;
    }
    if (!isPathAllowedForRole(pathname, context.role)) {
      navigate(homePathForRole(context.role), true);
    }
  }, [context, loading, pathname, navigate]);

  // Idle auto sign-out: 10 min employees, 30 min admin/super_admin
  useIdleLogout(Boolean(context), context?.role, () => {
    logout('Signed out due to inactivity.');
  });

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        <LogoMark size="lg" />
        <AppLoader label="Loading Store SOP..." />
      </div>
    );
  }

  if (!context) {
    return (
      <LoginPage
        forcedMessage={forcedSignOutMessage}
        recoveryMode={recoveryMode}
        onClearForcedMessage={clearForcedMessage}
        onClearRecoveryMode={clearRecoveryMode}
        onSignedIn={(ctx) => {
          setContext(ctx);
          navigate(homePathForRole(ctx.role), true);
        }}
      />
    );
  }

  // Strict role-isolated rendering: never render another role's screen
  if (context.role === 'super_admin') {
    const activeTab = superTabFromPath(pathname);
    return (
      <SuperApp
        context={context}
        activeTab={activeTab}
        onTabChange={(tab) => navigate(pathForSuperTab(tab))}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        isOnline={isOnline}
        onSignOut={() => logout()}
      />
    );
  }

  if (context.role === 'admin' && context.company) {
    const activeTab = adminTabFromPath(pathname);
    return (
      <AdminApp
        context={context}
        activeTab={activeTab}
        onTabChange={(tab) => navigate(pathForAdminTab(tab))}
        onRefreshContext={refreshContext}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        isOnline={isOnline}
        onSignOut={() => logout()}
      />
    );
  }

  if (context.role === 'employee' && context.company) {
    const activeTab = employeeTabFromPath(pathname);
    return (
      <EmployeeApp
        context={context}
        activeTab={activeTab}
        onTabChange={(tab) => navigate(pathForEmployeeTab(tab))}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        isOnline={isOnline}
        onSignOut={() => logout()}
      />
    );
  }

  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <SessionProvider>
        <AppRouter />
      </SessionProvider>
    </ToastProvider>
  );
}
