import React, { Suspense, useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
const DashboardLayout = React.lazy(() => import('./components/DashboardLayout').then((module) => ({ default: module.DashboardLayout })));
const TimetableProvider = React.lazy(() => import('./context/TimetableContext').then((module) => ({ default: module.TimetableProvider })));
import { LoginPageView } from './components/views/LoginPageView';
import { VerifyEmailView } from './components/views/VerifyEmailView';
import { WorkspaceSelectionView } from './components/views/WorkspaceSelectionView';
import { WorkspaceType } from './types';
import { WorkspaceSkeleton } from './components/ui/SkeletonLoader';

// The login screen resets the address bar to '/', so remember a deep link (e.g. a refreshed
// /coordinator/timetable) before that happens and restore it once the session is known.
const WORKSPACE_SLUGS: Record<string, WorkspaceType> = { student: 'Student', cr: 'CR', faculty: 'Faculty', coordinator: 'Coordinator', hod: 'HOD', admin: 'Admin' };
const INITIAL_DEEP_LINK = typeof window !== 'undefined' && WORKSPACE_SLUGS[window.location.pathname.split('/').filter(Boolean)[0] ?? '']
  ? window.location.pathname + window.location.search
  : null;
let deepLinkConsumed = false;

function MainLayout() {
  const { authStatus, authorizedWorkspaces, switchWorkspace, logout } = useAuth();
  const [showLoginPage, setShowLoginPage] = useState(true);
  const [showWorkspacePicker, setShowWorkspacePicker] = useState(false);
  const [showEmailVerification, setShowEmailVerification] = useState(() => window.location.pathname === '/verify-email');

  useEffect(() => {
    if (authStatus === 'AUTHENTICATED') {
      setShowLoginPage(false);
      if (INITIAL_DEEP_LINK && !deepLinkConsumed) {
        const linkedWorkspace = WORKSPACE_SLUGS[INITIAL_DEEP_LINK.split('/').filter(Boolean)[0]];
        deepLinkConsumed = true;
        if (linkedWorkspace && authorizedWorkspaces?.includes(linkedWorkspace)) {
          switchWorkspace(linkedWorkspace);
          window.history.replaceState(null, '', INITIAL_DEEP_LINK);
          setShowWorkspacePicker(false);
        }
      }
    }
  }, [authStatus, authorizedWorkspaces, switchWorkspace]);

  const handleLoginSuccess = (incomingWorkspaces?: WorkspaceType[]) => {
    setShowLoginPage(false);
    const ws = incomingWorkspaces || authorizedWorkspaces;
    const linkedWorkspace = INITIAL_DEEP_LINK && !deepLinkConsumed
      ? WORKSPACE_SLUGS[INITIAL_DEEP_LINK.split('/').filter(Boolean)[0]]
      : undefined;
    deepLinkConsumed = true;
    if (linkedWorkspace && ws?.includes(linkedWorkspace)) {
      switchWorkspace(linkedWorkspace);
      window.history.replaceState(null, '', INITIAL_DEEP_LINK!);
      setShowWorkspacePicker(false);
      return;
    }
    if (ws && ws.length > 1) {
      setShowWorkspacePicker(true);
    } else {
      setShowWorkspacePicker(false);
    }
  };

  const handleSelectWorkspace = (ws: WorkspaceType) => {
    switchWorkspace(ws);
    setShowWorkspacePicker(false);
  };

  const handleSignOut = async () => {
    const revocation = logout();
    setShowWorkspacePicker(false);
    setShowLoginPage(true);
    window.history.replaceState(null, '', '/');
    await revocation;
  };

  const returnToLogin = () => {
    window.history.replaceState(null, '', '/');
    setShowEmailVerification(false);
    setShowLoginPage(true);
  };

  if (showEmailVerification) {
    return <VerifyEmailView onBackToLogin={returnToLogin} />;
  }

  if (showLoginPage && authStatus === 'AUTH_LOADING') {
    return (
      <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#0c0c0e] py-8">
        <WorkspaceSkeleton label="Restoring your session…" />
      </div>
    );
  }

  if (showLoginPage) {
    return (
      <LoginPageView
        onSuccessLogin={handleLoginSuccess}
      />
    );
  }

  if (showWorkspacePicker && authorizedWorkspaces.length > 1) {
    return (
      <WorkspaceSelectionView
        workspaces={authorizedWorkspaces}
        onSelectWorkspace={handleSelectWorkspace}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F6F2] dark:bg-[#0c0c0e] py-8"><WorkspaceSkeleton label="Loading your workspace…" /></div>}>
      <TimetableProvider>
        <DashboardLayout
          onSignOutToLogin={handleSignOut}
          onOpenWorkspacePicker={() => setShowWorkspacePicker(true)}
        />
      </TimetableProvider>
    </Suspense>
  );
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error.' };
  }
  componentDidCatch(error: Error) {
    console.error('[APP ERROR BOUNDARY]', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="min-h-screen flex items-center justify-center bg-[#F7F6F2] dark:bg-[#0c0c0e] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#E5E2D9] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center space-y-4 shadow-sm">
            <h1 className="text-lg font-serif font-bold text-stone-900 dark:text-zinc-100">Something went wrong</h1>
            <p className="text-xs text-stone-600 dark:text-zinc-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#8C1B2E] hover:bg-[#731625] text-white text-xs font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <MainLayout />
        </AuthProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}
