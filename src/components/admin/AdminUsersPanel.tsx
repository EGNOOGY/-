import { Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../../api.ts';
import type { ToastKind, UserProfile } from '../../types.ts';
import { formatShortDate } from '../../utils/format.ts';

interface AdminUsersPanelProps {
  onToast: (kind: ToastKind, text: string) => void;
}

export function AdminUsersPanel({ onToast }: AdminUsersPanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.adminListUsers();
      setUsers(list);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '회원 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const hay = `${u.nickname} ${u.region} ${u.locationLabel} ${u.interests.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [users, search]);

  return (
    <div>
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">회원 현황</h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            총 {users.length}명의 회원이 프로필과 자주 있는 위치를 등록했습니다.
          </p>
        </div>
      </div>

      <div className="relative mt-5 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="닉네임, 지역, 관심 분야 검색"
          aria-label="회원 검색"
          className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 focus:border-blue-600"
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-10 animate-pulse rounded bg-slate-100" />
            <div className="h-10 animate-pulse rounded bg-slate-100" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            표시할 회원이 없습니다.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">닉네임</th>
                  <th className="px-4 py-3">활동 지역 · 자주 있는 위치</th>
                  <th className="px-4 py-3">관심 분야</th>
                  <th className="px-4 py-3">가입일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.nickname}</p>
                      {u.bio && <p className="max-w-xs truncate text-xs text-slate-500">{u.bio}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {u.region} · {u.locationLabel}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600">
                      {u.interests.length > 0 ? u.interests.join(', ') : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatShortDate(u.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
