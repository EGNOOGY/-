import { Plus, RotateCcw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api.ts';
import { GroupCard } from '../components/GroupCard.tsx';
import { GROUP_CATEGORIES, REGION_NAMES } from '../data/gyeongsan.ts';
import type { GroupSummary, ToastKind } from '../types.ts';

interface GroupListPageProps {
  currentUid: string | null;
  onNavigate: (hashPath: string) => void;
  onToast: (kind: ToastKind, text: string) => void;
}

type StatusFilter = 'all' | 'open' | 'closed' | 'mine';

export function GroupListPage({ currentUid, onNavigate, onToast }: GroupListPageProps) {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [region, setRegion] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listPublicGroups();
      setGroups(list);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (statusFilter === 'open' && g.status !== 'open') return false;
      if (statusFilter === 'closed' && g.status !== 'closed') return false;
      if (statusFilter === 'mine' && (!currentUid || !g.memberUids.includes(currentUid))) {
        return false;
      }
      if (category !== 'all' && g.category !== category) return false;
      if (region !== 'all' && g.region !== region) return false;
      if (q) {
        const haystack = `${g.groupName} ${g.topic} ${g.category} ${g.region} ${g.hostNickname}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [groups, search, category, region, statusFilter, currentUid]);

  const hasFilter = search.trim() !== '' || category !== 'all' || region !== 'all' || statusFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setRegion('all');
    setStatusFilter('all');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">경산 모임 목록</h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            전체 {groups.length}개 중 {filtered.length}개 표시
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/groups/new')}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          그룹 만들기
        </button>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="모임 이름, 주제, 지역, 방장 닉네임 검색"
              aria-label="모임 검색"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="카테고리 필터"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600"
            >
              <option value="all">모든 카테고리</option>
              {GROUP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              aria-label="경산 지역 필터"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600"
            >
              <option value="all">경산 전체 지역</option>
              {REGION_NAMES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'all' as const, label: '전체' },
              { id: 'open' as const, label: '모집 중' },
              { id: 'closed' as const, label: '모집 완료' },
              ...(currentUid ? [{ id: 'mine' as const, label: '내 모임' }] : []),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-8 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              필터 초기화
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
          <p className="text-base font-semibold text-slate-800">
            {groups.length === 0 ? '아직 등록된 모임이 없습니다' : '조건에 맞는 모임이 없습니다'}
          </p>
          <p className="mt-1.5 text-sm text-slate-500">
            {groups.length === 0
              ? '첫 번째 경산 모임을 직접 만들어 이웃들과 함께 시작해 보세요.'
              : '검색어나 필터를 바꾸거나 새로운 모임을 만들어 보세요.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {hasFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                필터 초기화
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/groups/new')}
              className="min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              그룹 만들기
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              currentUid={currentUid}
              onNavigate={onNavigate}
              detailed
            />
          ))}
        </div>
      )}
    </div>
  );
}
