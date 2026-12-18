import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { ToastContainer } from './components/Toast.tsx';
import { TopBar } from './components/TopBar.tsx';
import { auth } from './firebase.ts';
import { LandingPage } from './pages/LandingPage.tsx';
import type { ToastKind, ToastMessage, UserProfile } from './types.ts';

const AdminPage = lazy(() => import('./pages/AdminPage.tsx').then((m) => ({ default: m.AdminPage })));
const AuthPage = lazy(() => import('./pages/AuthPage.tsx').then((m) => ({ default: m.AuthPage })));
const GasExportPage = lazy(() =>
  import('./pages/GasExportPage.tsx').then((m) => ({ default: m.GasExportPage }))
);
const GroupCreatePage = lazy(() =>
  import('./pages/GroupCreatePage.tsx').then((m) => ({ default: m.GroupCreatePage }))
);
const GroupDetailPage = lazy(() =>
  import('./pages/GroupDetailPage.tsx').then((m) => ({ default: m.GroupDetailPage }))
);
const GroupListPage = lazy(() =>
  import('./pages/GroupListPage.tsx').then((m) => ({ default: m.GroupListPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage.tsx').then((m) => ({ default: m.ProfilePage }))
);

function readHashPath(): string {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return '/';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-12 sm:px-6 lg:px-8">
      <div className="h-8 w-44 animate-pulse rounded bg-slate-100" />
      <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function App() {
  const [path, setPath] = useState<string>(() => readHashPath());
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);
  const authSeqRef = useRef(0);

  const pushToast = useCallback((kind: ToastKind, text: string) => {
    const id = toastIdRef.current;
    toastIdRef.current += 1;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, kind === 'error' ? 12000 : 4000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((hashPath: string) => {
    const normalized = hashPath.startsWith('/') ? hashPath : `/${hashPath}`;
    if (window.location.hash !== `#${normalized}`) {
      window.location.hash = normalized;
    } else {
      setPath(normalized);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handleHashChange = () => setPath(readHashPath());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Hidden keyboard shortcut (Ctrl+Shift+A / Cmd+Shift+A) for admin console
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigate('/admin-console-gs');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  useEffect(() => {
    return onAuthStateChanged(auth, async (nextUser) => {
      const seq = ++authSeqRef.current;
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      try {
        const [loadedProfile, adminFlag] = await Promise.all([
          nextUser.emailVerified ? api.getUserProfile(nextUser.uid) : Promise.resolve(null),
          api.checkIsAdmin(nextUser),
        ]);
        if (seq !== authSeqRef.current) return;
        setProfile(loadedProfile);
        setIsAdmin(adminFlag);
      } catch {
        if (seq !== authSeqRef.current) return;
        setProfile(null);
        setIsAdmin(false);
      } finally {
        if (seq === authSeqRef.current) setAuthReady(true);
      }
    });
  }, []);

  // Auto-redirect signed-in users without a completed profile to onboarding (except admin route)
  useEffect(() => {
    if (!authReady) return;
    if (
      user &&
      user.emailVerified &&
      !profile &&
      path !== '/auth' &&
      path !== '/admin-console-gs' &&
      path !== '/gas-export'
    ) {
      navigate('/auth');
    }
  }, [authReady, user, profile, path, navigate]);

  const isAdminRoute = path === '/admin-console-gs';
  const isGasExportRoute = path === '/gas-export';
  const groupDetailMatch = path.match(/^\/groups\/([a-zA-Z0-9_-]+)$/);
  const detailGroupId =
    groupDetailMatch && groupDetailMatch[1] !== 'new' ? groupDetailMatch[1] : null;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm font-medium text-slate-500">경산잇다 불러오는 중...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/40 text-slate-900">
      {!isAdminRoute && !isGasExportRoute && (
        <TopBar
          currentPath={path}
          isSignedIn={Boolean(user)}
          profile={profile}
          onNavigate={navigate}
        />
      )}

      {path === '/' ? (
        <LandingPage isSignedIn={Boolean(user)} profile={profile} onNavigate={navigate} />
      ) : (
        <Suspense fallback={<PageFallback />}>
          {isAdminRoute ? (
            <AdminPage
              user={user}
              profile={profile}
              isAdmin={isAdmin}
              onNavigate={navigate}
              onToast={pushToast}
            />
          ) : isGasExportRoute ? (
            <GasExportPage onNavigate={navigate} />
          ) : path === '/auth' || (path === '/profile' && (!user || !profile)) ? (
            <AuthPage
              user={user}
              profile={profile}
              onProfileSaved={setProfile}
              onNavigate={navigate}
              onToast={pushToast}
            />
          ) : path === '/profile' && user && profile ? (
            <ProfilePage
              user={user}
              profile={profile}
              onProfileSaved={setProfile}
              onNavigate={navigate}
              onToast={pushToast}
            />
          ) : path === '/groups' ? (
            <GroupListPage currentUid={user?.uid ?? null} onNavigate={navigate} onToast={pushToast} />
          ) : path === '/groups/new' ? (
            <GroupCreatePage user={user} profile={profile} onNavigate={navigate} onToast={pushToast} />
          ) : detailGroupId ? (
            <GroupDetailPage
              groupId={detailGroupId}
              user={user}
              profile={profile}
              onNavigate={navigate}
              onToast={pushToast}
            />
          ) : (
            <LandingPage isSignedIn={Boolean(user)} profile={profile} onNavigate={navigate} />
          )}
        </Suspense>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
