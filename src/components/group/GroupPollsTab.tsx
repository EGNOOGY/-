import type { User } from 'firebase/auth';
import {
  CalendarCheck2,
  Check,
  Clock,
  Lock,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../../api.ts';
import { computeMidpoint, GYEONGSAN_CENTER } from '../../data/gyeongsan.ts';
import type {
  GroupMember,
  GroupPoll,
  GroupSummary,
  PollKind,
  PollOption,
  ToastKind,
  UserProfile,
} from '../../types.ts';
import { formatDateTime } from '../../utils/format.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { GyeongsanMap } from '../GyeongsanMap.tsx';

interface GroupPollsTabProps {
  group: GroupSummary;
  members: GroupMember[];
  polls: GroupPoll[];
  user: User;
  profile: UserProfile;
  isHost: boolean;
  isReadyForSchedule: boolean;
  onCloseRecruitment: () => void;
  onScheduleConfirmed: () => void;
  onToast: (kind: ToastKind, text: string) => void;
}

interface OptionDraft {
  key: number;
  label: string;
  hasLocation: boolean;
  lat: number;
  lng: number;
}

function formatKoreanDateTimeLocal(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const wk = weekdays[date.getDay()];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${month}월 ${day}일 (${wk}) ${hh}:${mm}`;
}

export function GroupPollsTab({
  group,
  members,
  polls,
  user,
  profile,
  isHost,
  isReadyForSchedule,
  onCloseRecruitment,
  onScheduleConfirmed,
  onToast,
}: GroupPollsTabProps) {
  const midpoint = useMemo(
    () => computeMidpoint(members.map((m) => ({ lat: m.lat, lng: m.lng }))) ?? GYEONGSAN_CENTER,
    [members]
  );

  const memberNicknames = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) map.set(m.uid, m.nickname);
    return map;
  }, [members]);

  const [showCreator, setShowCreator] = useState(false);
  const [kind, setKind] = useState<PollKind>('time');
  const [title, setTitle] = useState('');
  const [multipleChoice, setMultipleChoice] = useState(true);
  const [options, setOptions] = useState<OptionDraft[]>([
    { key: 1, label: '', hasLocation: false, lat: midpoint.lat, lng: midpoint.lng },
    { key: 2, label: '', hasLocation: false, lat: midpoint.lat, lng: midpoint.lng },
  ]);
  const [nextKey, setNextKey] = useState(3);
  const [pickingOptionKey, setPickingOptionKey] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const [busyPollId, setBusyPollId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const resetCreator = (nextKind: PollKind) => {
    setKind(nextKind);
    setTitle('');
    setMultipleChoice(nextKind === 'time');
    setOptions([
      { key: 1, label: '', hasLocation: false, lat: midpoint.lat, lng: midpoint.lng },
      { key: 2, label: '', hasLocation: false, lat: midpoint.lat, lng: midpoint.lng },
    ]);
    setNextKey(3);
    setPickingOptionKey(null);
  };

  const addOption = () => {
    if (options.length >= 8) return;
    setOptions((prev) => [
      ...prev,
      { key: nextKey, label: '', hasLocation: false, lat: midpoint.lat, lng: midpoint.lng },
    ]);
    setNextKey((k) => k + 1);
  };

  const removeOption = (key: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((o) => o.key !== key));
    if (pickingOptionKey === key) setPickingOptionKey(null);
  };

  const updateOption = (key: number, patch: Partial<OptionDraft>) => {
    setOptions((prev) => prev.map((o) => (o.key === key ? { ...o, ...patch } : o)));
  };

  const handleCreatePoll = async (e: FormEvent) => {
    e.preventDefault();
    const validOptions = options.filter((o) => o.label.trim().length > 0);
    if (!title.trim()) {
      onToast('error', '투표 제목을 입력해 주세요.');
      return;
    }
    if (validOptions.length < 2) {
      onToast('error', '후보 항목을 2개 이상 입력해 주세요.');
      return;
    }

    setCreating(true);
    try {
      await api.createPoll(group.id, user, profile, {
        kind,
        title,
        multipleChoice,
        options: validOptions.map((o) => ({
          label: o.label.trim(),
          hasLocation: kind === 'place' && o.hasLocation,
          lat: o.lat,
          lng: o.lng,
        })),
      });
      onToast('success', `${kind === 'time' ? '시간' : '장소'} 투표를 만들었습니다.`);
      setShowCreator(false);
      resetCreator(kind);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '투표 생성에 실패했습니다.');
    } finally {
      setCreating(false);
    }
  };

  const handleVote = async (poll: GroupPoll, optionId: string) => {
    if (poll.isClosed) return;
    const current = poll.votes[user.uid] ?? [];
    let next: string[];
    if (poll.multipleChoice) {
      next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId];
    } else {
      next = current.includes(optionId) ? [] : [optionId];
    }

    setBusyPollId(poll.id);
    try {
      await api.castVote(group.id, poll.id, user.uid, next);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '투표 저장에 실패했습니다.');
    } finally {
      setBusyPollId(null);
    }
  };

  const handleToggleClosed = async (poll: GroupPoll) => {
    setBusyPollId(poll.id);
    try {
      await api.togglePollClosed(group.id, poll.id, !poll.isClosed);
      onToast('info', poll.isClosed ? '투표를 다시 열었습니다.' : '투표를 마감했습니다.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '상태 변경에 실패했습니다.');
    } finally {
      setBusyPollId(null);
    }
  };

  const handleConfirmOption = async (poll: GroupPoll, option: PollOption) => {
    setBusyPollId(poll.id);
    try {
      if (poll.kind === 'time') {
        await api.confirmGroupSchedule(group.id, {
          confirmedTime: option.label,
          confirmedPlace: group.confirmedPlace,
          hasConfirmedLocation: group.hasConfirmedLocation,
          confirmedLat: group.confirmedLat,
          confirmedLng: group.confirmedLng,
        });
        onToast('success', `모임 시간을 "${option.label}"(으)로 확정했습니다.`);
      } else {
        await api.confirmGroupSchedule(group.id, {
          confirmedTime: group.confirmedTime,
          confirmedPlace: option.label,
          hasConfirmedLocation: option.hasLocation,
          confirmedLat: option.hasLocation ? option.lat : 0,
          confirmedLng: option.hasLocation ? option.lng : 0,
        });
        onToast('success', `모임 장소를 "${option.label}"(으)로 확정했습니다.`);
      }
      onScheduleConfirmed();
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '일정 확정에 실패했습니다.');
    } finally {
      setBusyPollId(null);
    }
  };

  const handleClearSchedule = async () => {
    setBusyPollId('schedule');
    try {
      await api.confirmGroupSchedule(group.id, {
        confirmedTime: '',
        confirmedPlace: '',
        hasConfirmedLocation: false,
        confirmedLat: 0,
        confirmedLng: 0,
      });
      onToast('info', '확정된 일정을 초기화했습니다.');
      onScheduleConfirmed();
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '일정 초기화에 실패했습니다.');
    } finally {
      setBusyPollId(null);
    }
  };

  const handleDeletePoll = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deletePoll(group.id, deleteTarget.id);
      setDeleteTarget(null);
      onToast('success', '투표를 삭제했습니다.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '투표 삭제에 실패했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  const hasConfirmed = Boolean(group.confirmedTime || group.confirmedPlace);

  return (
    <div className="space-y-6">
      {hasConfirmed && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <CalendarCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            <div>
              <p className="text-xs font-semibold text-blue-700">최종 확정된 모임 일정</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {group.confirmedTime || '시간 미정'} · {group.confirmedPlace || '장소 미정'}
              </p>
            </div>
          </div>
          {isHost && (
            <button
              type="button"
              disabled={busyPollId === 'schedule'}
              onClick={() => void handleClearSchedule()}
              className="self-start text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline underline-offset-4 sm:self-auto"
            >
              확정 초기화
            </button>
          )}
        </div>
      )}

      {!isReadyForSchedule ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
          <Lock className="mx-auto h-7 w-7 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            인원이 모두 모이면 투표를 열 수 있어요
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-600 tabular-nums">
            현재 {group.currentMembers}/{group.maxMembers}명이 참여 중입니다. 정원이 채워지거나 방장이
            모집을 마감하면 시간·장소 투표와 일정 확정 기능이 열립니다.
          </p>
          {isHost && (
            <button
              type="button"
              onClick={onCloseRecruitment}
              className="mt-5 inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              지금 인원으로 모집 마감하고 투표 열기
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">시간·장소 투표</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {isHost
                  ? '모임원들의 위치 지도를 참고해 시간과 장소 후보를 올리고, 결과에 따라 최종 일정을 확정하세요.'
                  : '방장이 올린 후보 중 편한 시간과 장소에 투표해 주세요. 마감 전까지 다시 선택할 수 있습니다.'}
              </p>
            </div>
            {isHost && !showCreator && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetCreator('time');
                    setShowCreator(true);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Clock className="h-3.5 w-3.5" />
                  시간 투표 만들기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetCreator('place');
                    setShowCreator(true);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-600 bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  장소 투표 만들기
                </button>
              </div>
            )}
          </div>

          {isHost && showCreator && (
            <form
              onSubmit={(e) => void handleCreatePoll(e)}
              className="space-y-4 rounded-xl border border-blue-200 bg-slate-50/60 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => resetCreator('time')}
                    className={`min-h-8 rounded-md px-3 text-xs font-semibold ${
                      kind === 'time' ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    시간 투표
                  </button>
                  <button
                    type="button"
                    onClick={() => resetCreator('place')}
                    className={`min-h-8 rounded-md px-3 text-xs font-semibold ${
                      kind === 'place' ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    장소 투표
                  </button>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={multipleChoice}
                    onChange={(e) => setMultipleChoice(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  복수 선택 허용
                </label>
              </div>

              <div>
                <label htmlFor="poll-title" className="block text-xs font-semibold text-slate-700">
                  투표 제목
                </label>
                <input
                  id="poll-title"
                  type="text"
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    kind === 'time'
                      ? '예: 첫 모임 언제가 좋을까요?'
                      : '예: 첫 모임 어디서 만날까요?'
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600"
                />
              </div>

              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-slate-700">
                  후보 항목 (2~8개)
                </span>
                {options.map((opt, idx) => (
                  <div key={opt.key} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <input
                        type="text"
                        maxLength={80}
                        value={opt.label}
                        onChange={(e) => updateOption(opt.key, { label: e.target.value })}
                        placeholder={
                          kind === 'time'
                            ? `후보 ${idx + 1} (예: 12월 20일 (토) 14:00)`
                            : `후보 ${idx + 1} (예: 임당역 스타벅스)`
                        }
                        className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600"
                      />
                      {kind === 'time' ? (
                        <input
                          type="datetime-local"
                          aria-label={`후보 ${idx + 1} 날짜와 시간 선택`}
                          onChange={(e) => {
                            if (e.target.value) {
                              updateOption(opt.key, {
                                label: formatKoreanDateTimeLocal(e.target.value),
                              });
                            }
                          }}
                          className="h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setPickingOptionKey(pickingOptionKey === opt.key ? null : opt.key)
                          }
                          className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-semibold ${
                            opt.hasLocation
                              ? 'border-amber-400 bg-amber-50 text-amber-800'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          {opt.hasLocation ? '핀 지정됨' : '지도 핀'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={options.length <= 2}
                        onClick={() => removeOption(opt.key)}
                        aria-label="후보 삭제"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {kind === 'place' && pickingOptionKey === opt.key && (
                      <div className="space-y-1.5 pt-1">
                        <GyeongsanMap
                          mode="picker"
                          center={{ lat: opt.lat, lng: opt.lng }}
                          zoom={14}
                          selectedPoint={{ lat: opt.lat, lng: opt.lng }}
                          selectedLabel={opt.label || `후보 ${idx + 1}`}
                          onPick={(pt) =>
                            updateOption(opt.key, { hasLocation: true, lat: pt.lat, lng: pt.lng })
                          }
                          heightClass="h-52"
                          ariaLabel={`장소 후보 ${idx + 1} 지도 선택`}
                        />
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>지정된 핀은 모임원 위치 지도에 노란색 후보 마커로 함께 표시됩니다.</span>
                          {opt.hasLocation && (
                            <button
                              type="button"
                              onClick={() => {
                                updateOption(opt.key, { hasLocation: false });
                                setPickingOptionKey(null);
                              }}
                              className="font-semibold text-slate-600 hover:text-slate-900"
                            >
                              핀 해제
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  disabled={options.length >= 8}
                  onClick={addOption}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  후보 추가
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreator(false)}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-9 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {creating ? '등록 중...' : '투표 등록'}
                </button>
              </div>
            </form>
          )}

          {polls.length === 0 ? (
            <div className="border-t border-slate-200 py-14 text-center">
              <p className="text-sm font-medium text-slate-700">아직 등록된 투표가 없습니다</p>
              <p className="mt-1 text-xs text-slate-500">
                {isHost
                  ? '위 버튼으로 시간 투표와 장소 투표를 열어 모임원 의견을 모아 보세요.'
                  : '방장이 시간·장소 투표를 올리면 여기에 바로 표시됩니다.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {polls.map((poll) => {
                const voterUids = Object.entries(poll.votes)
                  .filter(([, picks]) => picks.length > 0)
                  .map(([uid]) => uid);
                const myPicks = poll.votes[user.uid] ?? [];
                const counts = new Map<string, string[]>();
                for (const opt of poll.options) counts.set(opt.id, []);
                for (const [uid, picks] of Object.entries(poll.votes)) {
                  for (const optId of picks) {
                    const arr = counts.get(optId);
                    if (arr) arr.push(uid);
                  }
                }
                const maxVotes = Math.max(
                  0,
                  ...Array.from(counts.values()).map((arr) => arr.length)
                );
                const totalDenominator = Math.max(1, voterUids.length);

                return (
                  <article key={poll.id} className="py-6 first:pt-5 last:pb-2">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {poll.kind === 'time' ? '시간 투표' : '장소 투표'} ·{' '}
                          {poll.multipleChoice ? '복수 선택' : '단일 선택'} ·{' '}
                          <span className={poll.isClosed ? 'text-slate-600' : 'text-blue-600 font-semibold'}>
                            {poll.isClosed ? '마감됨' : '진행 중'}
                          </span>{' '}
                          ·{' '}
                          <span className="tabular-nums">{voterUids.length}명 참여</span>
                        </p>
                        <h3 className="mt-1 text-base font-bold text-slate-900">{poll.title}</h3>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {poll.createdByNickname} · {formatDateTime(poll.createdAt)}
                        </p>
                      </div>

                      {isHost && (
                        <div className="flex shrink-0 items-center gap-3 text-xs font-semibold">
                          <button
                            type="button"
                            disabled={busyPollId === poll.id}
                            onClick={() => void handleToggleClosed(poll)}
                            className="text-slate-600 hover:text-slate-900 hover:underline underline-offset-4 disabled:opacity-50"
                          >
                            {poll.isClosed ? '다시 열기' : '투표 마감'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ id: poll.id, title: poll.title })}
                            className="text-red-600 hover:text-red-800 hover:underline underline-offset-4"
                          >
                            삭제
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {poll.options.map((opt) => {
                        const voters = counts.get(opt.id) ?? [];
                        const selected = myPicks.includes(opt.id);
                        const isLeading = maxVotes > 0 && voters.length === maxVotes;
                        const isConfirmedItem =
                          poll.kind === 'time'
                            ? group.confirmedTime === opt.label
                            : group.confirmedPlace === opt.label;
                        const voterNames = voters
                          .map((uid) => memberNicknames.get(uid) ?? '모임원')
                          .join(', ');

                        return (
                          <div
                            key={opt.id}
                            className={`rounded-xl border px-4 py-3 transition-colors ${
                              selected
                                ? 'border-blue-600 bg-blue-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                disabled={poll.isClosed || busyPollId === poll.id}
                                onClick={() => void handleVote(poll, opt.id)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                    selected
                                      ? 'border-blue-600 bg-blue-600 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {selected && <Check className="h-3.5 w-3.5" />}
                                </span>
                                <span className="truncate text-sm font-semibold text-slate-900">
                                  {opt.label}
                                </span>
                                {opt.hasLocation && (
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                )}
                                {isConfirmedItem && (
                                  <span className="shrink-0 text-xs font-semibold text-blue-700">
                                    · 확정됨
                                  </span>
                                )}
                              </button>

                              <div className="flex shrink-0 items-center gap-3">
                                <span className="text-xs font-bold text-slate-800 tabular-nums">
                                  {voters.length}표
                                </span>
                                {isHost && (
                                  <button
                                    type="button"
                                    disabled={busyPollId === poll.id || isConfirmedItem}
                                    onClick={() => void handleConfirmOption(poll, opt)}
                                    className="text-xs font-semibold text-blue-600 hover:underline underline-offset-4 disabled:text-slate-400 disabled:no-underline"
                                  >
                                    {isConfirmedItem ? '확정 완료' : '일정 확정'}
                                  </button>
                                )}
                              </div>
                            </div>

                            <progress
                              max={totalDenominator}
                              value={voters.length}
                              className={`gs-progress gs-progress-poll mt-2 ${
                                isLeading ? 'gs-progress-poll-win' : ''
                              }`}
                            />

                            {voterNames && (
                              <p className="mt-1.5 text-[11px] text-slate-500">{voterNames}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="투표를 삭제할까요?"
        description={
          deleteTarget ? `"${deleteTarget.title}" 투표와 참여 기록이 모두 삭제됩니다.` : ''
        }
        confirmLabel="투표 삭제"
        destructive
        busy={deleting}
        onConfirm={() => void handleDeletePoll()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
