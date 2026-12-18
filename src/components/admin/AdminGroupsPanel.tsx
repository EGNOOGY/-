import { Eye, Search, Trash2, UserMinus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../../api.ts';
import { GROUP_CATEGORIES } from '../../data/gyeongsan.ts';
import type { GroupMember, GroupSummary, MapMarkerItem, ToastKind } from '../../types.ts';
import { formatDateTime, formatShortDate } from '../../utils/format.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { GyeongsanMap } from '../GyeongsanMap.tsx';

interface AdminGroupsPanelProps {
  onToast: (kind: ToastKind, text: string) => void;
}

export function AdminGroupsPanel({ onToast }: AdminGroupsPanelProps) {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [selectedGroup, setSelectedGroup] = useState<GroupSummary | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<GroupSummary | null>(null);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<GroupMember | null>(null);
  const [busy, setBusy] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.adminListGroups();
      setGroups(list);
      setSelectedGroup((prev) => (prev ? list.find((g) => g.id === prev.id) ?? null : null));
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const openDetail = async (group: GroupSummary) => {
    setSelectedGroup(group);
    setLoadingMembers(true);
    try {
      const list = await api.listGroupMembers(group.id);
      setMembers(list);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임원을 불러오지 못했습니다.');
    } finally {
      setLoadingMembers(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (q) {
        const hay = `${g.groupName} ${g.topic} ${g.region} ${g.hostNickname} ${g.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [groups, search, statusFilter, categoryFilter]);

  const stats = useMemo(() => {
    const open = groups.filter((g) => g.status === 'open').length;
    const closed = groups.length - open;
    const participants = groups.reduce((sum, g) => sum + g.currentMembers, 0);
    return { total: groups.length, open, closed, participants };
  }, [groups]);

  const handleToggleStatus = async (group: GroupSummary) => {
    const next = group.status === 'open' ? 'closed' : 'open';
    if (next === 'open' && group.currentMembers >= group.maxMembers) {
      onToast('error', '정원이 가득 찬 모임은 모집 중으로 변경할 수 없습니다.');
      return;
    }
    setBusy(true);
    try {
      await api.updateGroupStatus(group.id, next);
      onToast('info', `"${group.groupName}" 상태를 ${next === 'open' ? '모집 중' : '모집 완료'}으로 변경했습니다.`);
      await loadGroups();
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '상태 변경에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.deleteGroupCascade(deleteTarget.id);
      if (selectedGroup?.id === deleteTarget.id) setSelectedGroup(null);
      setDeleteTarget(null);
      onToast('success', `"${deleteTarget.groupName}" 모임을 삭제했습니다.`);
      await loadGroups();
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임 삭제에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!selectedGroup || !removeMemberTarget) return;
    setBusy(true);
    try {
      await api.adminRemoveMember(selectedGroup.id, removeMemberTarget.uid);
      onToast('success', `"${removeMemberTarget.nickname}"님을 모임에서 제외했습니다.`);
      setRemoveMemberTarget(null);
      await loadGroups();
      const updatedMembers = await api.listGroupMembers(selectedGroup.id);
      setMembers(updatedMembers);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임원 제외에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const modalMarkers = useMemo<MapMarkerItem[]>(() => {
    return members.map((m) => ({
      id: m.uid,
      lat: m.lat,
      lng: m.lng,
      label: m.isHost ? `방장·${m.nickname}` : m.nickname,
      title: `${m.nickname} · ${m.roleName}`,
      subtitle: `${m.region} · ${m.locationLabel}`,
      variant: m.isHost ? 'host' : 'member',
    }));
  }, [members]);

  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">전체 모임 관리</h1>
      <p className="mt-1 text-sm text-slate-600">
        경산잇다에 등록된 모든 모임과 모임원 위치를 확인하고 모집 상태 변경, 모임원 제외, 강제 삭제를 수행합니다.
      </p>

      <div className="mt-6 grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0">
        {[
          { label: '전체 모임', value: `${stats.total}개` },
          { label: '모집 중', value: `${stats.open}개` },
          { label: '모집 완료', value: `${stats.closed}개` },
          { label: '총 참여 인원', value: `${stats.participants}명` },
        ].map((item) => (
          <div key={item.label} className="px-5 py-4">
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="모임명, 주제, 지역, 방장 닉네임 검색"
            aria-label="전체 모임 검색"
            className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 focus:border-blue-600"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="카테고리 필터"
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600"
        >
          <option value="all">전체 카테고리</option>
          {GROUP_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'closed')}
          aria-label="상태 필터"
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600"
        >
          <option value="all">전체 상태</option>
          <option value="open">모집 중</option>
          <option value="closed">모집 완료</option>
        </select>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-10 animate-pulse rounded bg-slate-100" />
            <div className="h-10 animate-pulse rounded bg-slate-100" />
            <div className="h-10 animate-pulse rounded bg-slate-100" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            표시할 모임이 없습니다.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">모임 / 주제</th>
                  <th className="px-4 py-3">분류 · 지역</th>
                  <th className="px-4 py-3">방장</th>
                  <th className="px-4 py-3">인원</th>
                  <th className="px-4 py-3">상태</th>
                  <th className="px-4 py-3">개설일</th>
                  <th className="px-4 py-3 text-right">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((group) => (
                  <tr key={group.id} className="hover:bg-slate-50/70">
                    <td className="max-w-xs px-4 py-3">
                      <p className="truncate font-semibold text-slate-900">{group.groupName}</p>
                      <p className="truncate text-xs text-slate-500">{group.topic}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {group.category} · {group.region}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {group.hostNickname}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {group.currentMembers}/{group.maxMembers}명
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleStatus(group)}
                        className={`font-semibold hover:underline underline-offset-4 disabled:opacity-50 ${
                          group.status === 'open' ? 'text-blue-600' : 'text-slate-500'
                        }`}
                      >
                        {group.status === 'open' ? '모집 중' : '모집 완료'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatShortDate(group.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => void openDetail(group)}
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline underline-offset-4"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          상세
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(group)}
                          className="inline-flex items-center gap-1 text-red-600 hover:underline underline-offset-4"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-group-detail-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {selectedGroup.category} · {selectedGroup.region} ·{' '}
                  {formatDateTime(selectedGroup.createdAt)}
                </p>
                <h2
                  id="admin-group-detail-title"
                  className="mt-1 text-lg font-bold text-slate-900"
                >
                  {selectedGroup.groupName}
                </h2>
                <p className="text-xs text-slate-600">{selectedGroup.topic}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGroup(null)}
                aria-label="상세 창 닫기"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-5">
              <div>
                <h3 className="text-xs font-bold text-slate-700">활동 내용</h3>
                <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                  {selectedGroup.activityContent}
                </p>
              </div>

              {(selectedGroup.confirmedTime || selectedGroup.confirmedPlace) && (
                <div className="border-t border-slate-100 pt-4 text-sm text-blue-800">
                  <span className="font-semibold">확정 일정: </span>
                  {[selectedGroup.confirmedTime, selectedGroup.confirmedPlace]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}

              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-2 text-xs font-bold text-slate-700">
                  참여자 목록 ({selectedGroup.currentMembers}/{selectedGroup.maxMembers}명)
                </h3>
                {loadingMembers ? (
                  <div className="h-16 animate-pulse rounded bg-slate-100" />
                ) : (
                  <>
                    <ul className="divide-y divide-slate-100">
                      {members.map((m) => (
                        <li
                          key={m.uid}
                          className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {m.nickname}
                              {m.isHost ? ' (방장)' : ''} ·{' '}
                              <span className="font-normal text-slate-600">{m.roleName}</span>
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {m.region} · {m.locationLabel} ({m.lat.toFixed(4)}, {m.lng.toFixed(4)})
                            </p>
                          </div>
                          {!m.isHost && (
                            <button
                              type="button"
                              onClick={() => setRemoveMemberTarget(m)}
                              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-red-600 hover:underline underline-offset-4"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              제외
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    {modalMarkers.length > 0 && (
                      <div className="mt-3">
                        <GyeongsanMap
                          mode="viewer"
                          markers={modalMarkers}
                          fitToMarkers
                          heightClass="h-56"
                          ariaLabel="관리자 모임원 위치 확인 지도"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setDeleteTarget(selectedGroup)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                모임 강제 삭제
              </button>
              <button
                type="button"
                onClick={() => setSelectedGroup(null)}
                className="min-h-9 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="모임을 강제 삭제할까요?"
        description={
          deleteTarget
            ? `"${deleteTarget.groupName}" 모임과 참여자·투표·채팅 기록을 모두 영구 삭제합니다.`
            : ''
        }
        confirmLabel="강제 삭제"
        destructive
        busy={busy}
        onConfirm={() => void handleConfirmDeleteGroup()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        title="참여자를 제외할까요?"
        description={
          removeMemberTarget
            ? `"${removeMemberTarget.nickname}"님을 이 모임에서 제외하고 역할을 비웁니다.`
            : ''
        }
        confirmLabel="참여자 제외"
        destructive
        busy={busy}
        onConfirm={() => void handleConfirmRemoveMember()}
        onCancel={() => setRemoveMemberTarget(null)}
      />
    </div>
  );
}
