import { MapPin, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { UserProfile } from '../types.ts';

interface TopBarProps {
  currentPath: string;
  isSignedIn: boolean;
  profile: UserProfile | null;
  onNavigate: (hashPath: string) => void;
}

export function TopBar({ currentPath, isSignedIn, profile, onNavigate }: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { path: '/', label: '홈', active: currentPath === '/' },
    {
      path: '/groups',
      label: '모임 목록',
      active: currentPath === '/groups' || (currentPath.startsWith('/groups/') && currentPath !== '/groups/new'),
    },
    { path: '/groups/new', label: '그룹 만들기', active: currentPath === '/groups/new' },
    ...(isSignedIn && profile
      ? [{ path: '/profile', label: profile.nickname, active: currentPath === '/profile' }]
      : []),
  ];

  const ctaPath = isSignedIn && profile ? '/groups/new' : '/auth';
  const ctaLabel = isSignedIn && profile ? '그룹 만들기' : isSignedIn ? '프로필 설정' : '로그인';

  const handleGo = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            handleGo('/');
          }}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-slate-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <MapPin className="h-4 w-4" />
          </span>
          <span className="text-base font-bold tracking-tight">경산잇다</span>
        </a>

        <nav aria-label="주요 메뉴" className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={`#${item.path}`}
              onClick={(e) => {
                e.preventDefault();
                handleGo(item.path);
              }}
              className={`shrink-0 whitespace-nowrap text-sm font-medium transition-colors ${
                item.active ? 'text-blue-600' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center md:flex">
          <button
            type="button"
            onClick={() => handleGo(ctaPath)}
            className="inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            {ctaLabel}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? '메뉴 닫기' : '메뉴 열기'}
          aria-expanded={mobileOpen}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav aria-label="모바일 메뉴" className="flex flex-col gap-1">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={`#${item.path}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleGo(item.path);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                  item.active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </a>
            ))}
            <div className="mt-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => handleGo(ctaPath)}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                {ctaLabel}
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
