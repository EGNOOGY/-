import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  ArrowLeft,
  LayoutGrid,
  LogOut,
  ShieldCheck,
  Shuffle,
  UserCog,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { AdminAccountsPanel } from '../components/admin/AdminAccountsPanel.tsx';
import { AdminGroupsPanel } from '../components/admin/AdminGroupsPanel.tsx';
import { AdminUsersPanel } from '../components/admin/AdminUsersPanel.tsx';
import { RandomGroupPanel } from '../components/admin/RandomGroupPanel.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { auth, getAuthErrorMessage, googleProvider, isPopupCancelled } from '../firebase.ts';
import type { ToastKind, UserProfile } from '../types.ts';

interface AdminPageProps {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  onNavigate: (hashPath: string) => void;
  onToast: (kind: ToastKind, text: string) => void;
}

type AdminTab = 'groups' | 'random' | 'users' | 'accounts';

export function AdminPage({ user, profile, isAdmin, onNavigate, onToast }: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('groups');
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (isPopupCancelled(err)) return;
      onToast('error', getAuthErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    onToast('info', '로그아웃했습니다.');
  };

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          경산잇다 홈으로
        </a>

        <div className="mt-4 grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-12">
          <div className="hidden md:col-span-5 md:block">
            <SafeImage
              src="/src/assets/images/staff_login_campus_1797568318404.jpg"
              alt="관리자 전용 인증 화면"
              className="h-full min-h-[380px] w-full object-cover"
              lazy
            />
          </div>
          <div className="flex flex-col justify-center p-8 sm:p-10 md:col-span-7">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
              관리자 전용 콘솔
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              사전에 승인된 관리자 Google 계정으로만 접근할 수 있습니다. 모든 권한은 데이터베이스
              보안 규칙에서도 이중으로 검증됩니다.
            </p>

            {user && !isAdmin && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-700">
                현재 로그인된 계정(<strong>{user.email}</strong>)은 관리자 권한이 없습니다. 승인된
                계정으로 다시 로그인해 주세요.
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleSignIn()}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {signingIn
                  ? '로그인 창 여는 중...'
                  : user
                    ? '다른 Google 계정으로 로그인'
                    : '관리자 Google 로그인'}
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" />
                  로그아웃
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const displayName = profile?.nickname || user.displayName || user.email || '관리자';
  const tabs: { id: AdminTab; label: string; icon: typeof LayoutGrid }[] = [
    { id: 'groups', label: '전체 모임 관리', icon: LayoutGrid },
    { id: 'random', label: '랜덤 모임 구성', icon: Shuffle },
    { id: 'users', label: '회원 현황', icon: Users },
    { id: 'accounts', label: '관리자 계정', icon: UserCog },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">경산잇다 관리자 콘솔</p>
              <p className="hidden truncate text-[11px] text-slate-500 sm:block">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              서비스 홈
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              로그아웃
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <main className="mt-6">
          {tab === 'groups' && <AdminGroupsPanel onToast={onToast} />}
          {tab === 'random' && (
            <RandomGroupPanel user={user} adminDisplayName={displayName} onToast={onToast} />
          )}
          {tab === 'users' && <AdminUsersPanel onToast={onToast} />}
          {tab === 'accounts' && <AdminAccountsPanel user={user} onToast={onToast} />}
        </main>
      </div>
    </div>
  );
}
