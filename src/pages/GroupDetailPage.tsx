import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CalendarCheck2,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Trash2,
  Users,
  Vote,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import type {
  GroupMember,
  GroupMessage,
  GroupPoll,
  GroupSummary,
  LocationValue,
  ToastKind,
  UserProfile,
} from '../types.ts';
import { formatDateTime } from '../utils/format.ts';

interface GroupDetailPageProps {
  groupId: string;
  user: User | null;
  profile: UserProfile | null;
  onNavigate: (hashPath: string) => void;
  onToast: (kind: ToastKind, text: string) => void;
}

type DetailTab = 'overview' | 'map' | 'polls' | 'chat';

const LocationPicker = lazy(() =>
  import('../components/LocationPicker.tsx').then((m) => ({ default: m.LocationPicker }))
);
const GroupMapTab = lazy(() =>
  import('../components/group/GroupMapTab.tsx').then((m) => ({ default: m.GroupMapTab }))
);
const GroupPollsTab = lazy(() =>
  import('../components/group/GroupPollsTab.tsx').then((m) => ({ default: m.GroupPollsTab }))
);
const GroupChatTab = lazy(() =>
  import('../components/group/GroupChatTab.tsx').then((m) => ({ default: m.GroupChatTab }))
);

function TabFallback() {
  return <div className="h-72 animate-pulse rounded-xl bg-slate-100" />;
}

export function GroupDetailPage({
  groupId,
  user,
  profile,
  onNavigate,
  onToast,
}: GroupDetailPageProps) {
  const [group, setGroup] = useState<GroupSummary | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [polls, setPolls] = useState<GroupPoll[]>([]);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [tab, setTab] = useState<DetailTab>('overview');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [overrideLocation, setOverrideLocation] = useState(false);
  const [joinLocation, setJoinLocation] = useState<LocationValue | null>(null);
  const [joining, setJoining] = useState(false);
  const [syncingLocation, setSyncingLocation] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'leave' | 'delete' | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const currentUid = user?.uid ?? null;
  const isMember = Boolean(currentUid && group && group.memberUids.includes(currentUid));
  const isHost = Boolean(currentUid && group && group.hostUid === currentUid);
  const isReadyForSchedule = Boolean(
    group && (group.status === 'closed' || group.currentMembers >= group.maxMembers)
  );

  const loadGroup = useCallback(async () => {
    try {
      const fetched = await api.getGroup(groupId);
      if (!fetched) {
        setNotFound(true);
        setGroup(null);
        return;
      }
      setNotFound(false);
      setGroup(fetched);
      const firstOpenRole = fetched.roles.find((r) => r.filled < r.capacity);
      setSelectedRoleId((prev) => {
        if (prev && fetched.roles.some((r) => r.id === prev && r.filled < r.capacity)) {
          return prev;
        }
        return firstOpenRole?.id ?? '';
      });
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임 정보를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [groupId, onToast]);

  const loadMembers = useCallback(async () => {
    if (!isMember) {
      setMembers([]);
      return;
    }
    try {
      const list = await api.listGroupMembers(groupId);
      setMembers(list);
    } catch {
      // handled silently
    }
  }, [groupId, isMember]);

  useEffect(() => {
    setLoading(true);
    setTab('overview');
    setPolls([]);
    setMessages([]);
    void loadGroup();
  }, [loadGroup]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers, group?.currentMembers]);

  // Subscribe to polls only when the map or polls tab is open on a full/closed group
  useEffect(() => {
    if (!isMember || !currentUid || !isReadyForSchedule || (tab !== 'polls' && tab !== 'map')) {
      return;
    }
    return api.subscribeToPolls(groupId, setPolls, (msg) => onToast('error', msg));
  }, [groupId, isMember, currentUid, isReadyForSchedule, tab, onToast]);

  // Subscribe to real-time chat only while the chat tab is active
  useEffect(() => {
    if (!isMember || !currentUid || tab !== 'chat') return;
    return api.subscribeToMessages(groupId, setMessages, (msg) => onToast('error', msg));
  }, [groupId, isMember, currentUid, tab, onToast]);

  const handleJoin = async () => {
    if (!user || !profile) {
      onNavigate('/auth');
      return;
    }
    if (!selectedRoleId) {
      onToast('error', '참가할 역할을 선택해 주세요.');
      return;
    }
    setJoining(true);
    try {
      await api.joinGroup(
        groupId,
        user,
        profile,
        selectedRoleId,
        overrideLocation && joinLocation ? joinLocation : undefined
      );
      onToast('success', '모임에 참가했습니다. 이제 위치 지도와 채팅을 이용할 수 있습니다.');
      await loadGroup();
      setOverrideLocation(false);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '참가에 실패했습니다.');
    } finally {
      setJoining(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!group || !isHost) return;
    const nextStatus = group.status === 'open' ? 'closed' : 'open';
    if (nextStatus === 'open' && group.currentMembers >= group.maxMembers) {
      onToast('error', '정원이 가득 차서 모집 중으로 되돌릴 수 없습니다.');
      return;
    }
    setBusyAction(true);
    try {
      await api.updateGroupStatus(group.id, nextStatus);
      onToast(
        'info',
        nextStatus === 'closed'
          ? '모집을 마감했습니다. 이제 시간·장소 투표를 열 수 있습니다.'
          : '모집을 다시 시작했습니다.'
      );
      await loadGroup();
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '상태 변경에 실패했습니다.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSyncLocation = async () => {
    if (!user || !profile || !isMember) return;
    setSyncingLocation(true);
    try {
      await api.syncMyMemberLocation(groupId, user, profile, isHost);
      await loadMembers();
      if (isHost) await loadGroup();
      onToast('success', '프로필의 최신 위치와 닉네임을 이 모임에 반영했습니다.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '위치 동기화에 실패했습니다.');
    } finally {
      setSyncingLocation(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!group || !user || !confirmAction) return;
    setBusyAction(true);
    try {
      if (confirmAction === 'leave') {
        await api.leaveGroup(group.id, user);
        setConfirmAction(null);
        setTab('overview');
        onToast('info', '모임에서 나갔습니다.');
        await loadGroup();
      } else {
        await api.deleteGroupCascade(group.id);
        setConfirmAction(null);
        onToast('success', `"${group.groupName}" 모임을 삭제했습니다.`);
        onNavigate('/groups');
      }
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '처리에 실패했습니다.');
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
      </div>
    );
  }

  if (notFound || !group) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8">
          <h1 className="text-xl font-bold text-slate-900">모임을 찾을 수 없습니다</h1>
          <p className="mt-2 text-sm text-slate-600">삭제되었거나 잘못된 모임 주소입니다.</p>
          <button
            type="button"
            onClick={() => onNavigate('/groups')}
            className="mt-6 min-h-10 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            모임 목록으로
          </button>
        </div>
      </div>
    );
  }

  const remaining = Math.max(0, group.maxMembers - group.currentMembers);
  const tabs: { id: DetailTab; label: string; icon: typeof Users; locked?: boolean }[] = [
    { id: 'overview', label: '모임 정보', icon: Users },
    { id: 'map', label: '위치 지도', icon: MapPin, locked: !isMember },
    { id: 'polls', label: '시간·장소 투표', icon: Vote, locked: !isMember },
    { id: 'chat', label: '그룹 채팅', icon: MessageSquare, locked: !isMember },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <a
        href="#/groups"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('/groups');
        }}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        모임 목록으로
      </a>

      <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">
            {group.category} · {group.region} · 방장 {group.hostNickname} ·{' '}
            {formatDateTime(group.createdAt)}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {group.groupName}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">{group.topic}</p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
          <p
            className={`text-sm font-bold tabular-nums ${
              group.status === 'open' ? 'text-blue-600' : 'text-slate-700'
            }`}
          >
            {group.status === 'open' ? `모집 중 · ${remaining}자리 남음` : '모집 완료'} (
            {group.currentMembers}/{group.maxMembers}명)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {isHost && (
              <>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleToggleStatus()}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {group.status === 'open' ? '모집 마감' : '모집 재개'}
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setConfirmAction('delete')}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  모임 삭제
                </button>
              </>
            )}
            {isMember && !isHost && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmAction('leave')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                모임 나가기
              </button>
            )}
          </div>
        </div>
      </div>

      {isMember && isReadyForSchedule && !group.confirmedTime && !group.confirmedPlace && (
        <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3.5 sm:flex-row sm:items-center">
          <p className="text-sm font-medium text-blue-950">
            모집이 완료되었습니다!{' '}
            {isHost
              ? '위치 지도에서 모임원 위치를 확인하고 시간·장소 투표를 열어 보세요.'
              : '위치 지도와 시간·장소 투표, 채팅에서 첫 만남 일정을 정해 보세요.'}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('map')}
              className="min-h-8 rounded-lg border border-blue-300 bg-white px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              지도 보기
            </button>
            <button
              type="button"
              onClick={() => setTab('polls')}
              className="min-h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
            >
              투표로 이동
            </button>
          </div>
        </div>
      )}

      {(group.confirmedTime || group.confirmedPlace) && (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3.5">
          <CalendarCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <div className="text-sm">
            <span className="font-semibold text-emerald-800">확정 일정: </span>
            <span className="font-bold text-slate-900">
              {[group.confirmedTime, group.confirmedPlace].filter(Boolean).join(' · ')}
            </span>
          </div>
        </div>
      )}

      <div
        role="tablist"
        aria-label="모임 상세 탭"
        className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200"
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {item.locked && <Lock className="h-3 w-3 text-slate-400" />}
            </button>
          );
        })}
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div>
                <h2 className="text-sm font-bold text-slate-900">활동 내용</h2>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                  {group.activityContent}
                </p>
              </div>

              {group.additionalNotes && (
                <div className="border-t border-slate-200 pt-5">
                  <h2 className="text-sm font-bold text-slate-900">추가 설명</h2>
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                    {group.additionalNotes}
                  </p>
                </div>
              )}

              <div className="border-t border-slate-200 pt-5">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-bold text-slate-900">현재 참여자</h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {group.currentMembers}/{group.maxMembers}명
                  </span>
                </div>
                {!isMember ? (
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    참여자의 닉네임과 경산 위치 정보는 개인정보 보호를 위해 모임에 참가한 후 확인할
                    수 있습니다. (방장: {group.hostNickname})
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100">
                    {members.map((m) => (
                      <li
                        key={m.uid}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900">
                            {m.nickname}
                            {m.isHost ? ' (방장)' : ''}
                            {m.uid === currentUid ? ' · 나' : ''}
                          </span>
                          <p className="truncate text-xs text-slate-500">
                            {m.region} · {m.locationLabel}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-slate-700">
                          {m.roleName}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <aside className="space-y-5 border-t border-slate-200 pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
              <div>
                <h2 className="text-sm font-bold text-slate-900">모집 역할 현황</h2>
                <ul className="mt-3 space-y-2">
                  {group.roles.map((role) => {
                    const left = Math.max(0, role.capacity - role.filled);
                    const full = left === 0;
                    const selectable = !isMember && group.status === 'open' && !full;
                    const checked = selectedRoleId === role.id;

                    return (
                      <li key={role.id}>
                        <label
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                            selectable ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            selectable && checked
                              ? 'border-blue-600 bg-blue-50/50'
                              : full
                                ? 'border-slate-100 bg-slate-50 text-slate-400'
                                : 'border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            {selectable && (
                              <input
                                type="radio"
                                name="joinRole"
                                checked={checked}
                                onChange={() => setSelectedRoleId(role.id)}
                                className="h-4 w-4 shrink-0 text-blue-600"
                              />
                            )}
                            <span className="truncate font-medium">{role.roleName}</span>
                          </span>
                          <span className="shrink-0 text-xs font-semibold tabular-nums">
                            {role.filled}/{role.capacity}명 {full ? '(마감)' : ''}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {isMember ? (
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold text-blue-700">이 모임에 참여 중입니다</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    상단의 위치 지도, 시간·장소 투표, 그룹 채팅 탭을 이용할 수 있습니다.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTab('map')}
                      className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      위치 지도
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('chat')}
                      className="min-h-9 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      채팅 열기
                    </button>
                  </div>
                </div>
              ) : group.status !== 'open' || remaining === 0 ? (
                <button
                  type="button"
                  disabled
                  className="min-h-11 w-full rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
                >
                  모집이 완료된 모임입니다
                </button>
              ) : !user || !profile ? (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <p className="text-xs leading-relaxed text-slate-600">
                    참가하려면 Google 로그인 후 닉네임과 경산 자주 있는 위치를 등록해 주세요.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/auth')}
                    className="min-h-11 w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    로그인하고 참가하기
                  </button>
                </div>
              ) : (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">공유할 내 위치: </span>
                    {profile.region} · {profile.locationLabel}
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={overrideLocation}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setOverrideLocation(checked);
                        if (checked && !joinLocation) {
                          setJoinLocation({
                            region: profile.region,
                            locationLabel: profile.locationLabel,
                            lat: profile.lat,
                            lng: profile.lng,
                          });
                        }
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    이 모임만 다른 위치로 참가
                  </label>
                  {overrideLocation && joinLocation && (
                    <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-slate-100" />}>
                      <LocationPicker value={joinLocation} onChange={setJoinLocation} compact />
                    </Suspense>
                  )}
                  <button
                    type="button"
                    disabled={joining || !selectedRoleId}
                    onClick={() => void handleJoin()}
                    className="min-h-11 w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                  >
                    {joining ? '참가 처리 중...' : '선택한 역할로 참가하기'}
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}

        {tab !== 'overview' && !isMember && (
          <div className="py-16 text-center">
            <Lock className="mx-auto h-7 w-7 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">모임원 전용 공간입니다</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              위치 지도, 시간·장소 투표, 그룹 채팅은 모임에 참가한 구성원만 이용할 수 있습니다.
            </p>
            <button
              type="button"
              onClick={() => setTab('overview')}
              className="mt-5 min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              모임 정보로 돌아가기
            </button>
          </div>
        )}

        {tab !== 'overview' && isMember && (
          <Suspense fallback={<TabFallback />}>
            {tab === 'map' && currentUid && (
              <GroupMapTab
                group={group}
                members={members}
                polls={polls}
                currentUid={currentUid}
                isHost={isHost}
                isReadyForSchedule={isReadyForSchedule}
                syncingLocation={syncingLocation}
                onSyncLocation={() => void handleSyncLocation()}
                onGoToPolls={() => setTab('polls')}
              />
            )}

            {tab === 'polls' && user && profile && (
              <GroupPollsTab
                group={group}
                members={members}
                polls={polls}
                user={user}
                profile={profile}
                isHost={isHost}
                isReadyForSchedule={isReadyForSchedule}
                onCloseRecruitment={() => void handleToggleStatus()}
                onScheduleConfirmed={() => void loadGroup()}
                onToast={onToast}
              />
            )}

            {tab === 'chat' && user && profile && (
              <GroupChatTab
                groupId={group.id}
                messages={messages}
                user={user}
                profile={profile}
                isHost={isHost}
                onToast={onToast}
              />
            )}
          </Suspense>
        )}
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === 'delete' ? '모임을 삭제할까요?' : '모임에서 나갈까요?'}
        description={
          confirmAction === 'delete'
            ? `"${group.groupName}" 모임과 참여자·투표·채팅 기록이 모두 영구 삭제됩니다.`
            : `"${group.groupName}"에서 나가면 위치 지도와 채팅에 더 이상 접근할 수 없습니다.`
        }
        confirmLabel={confirmAction === 'delete' ? '모임 삭제' : '나가기'}
        destructive={confirmAction === 'delete'}
        busy={busyAction}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
