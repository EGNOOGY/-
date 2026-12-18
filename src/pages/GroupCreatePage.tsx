import type { User } from 'firebase/auth';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../api.ts';
import { GROUP_CATEGORIES, REGION_NAMES } from '../data/gyeongsan.ts';
import type { LocationValue, ToastKind, UserProfile } from '../types.ts';

interface GroupCreatePageProps {
  user: User | null;
  profile: UserProfile | null;
  onNavigate: (hashPath: string) => void;
  onToast: (kind: ToastKind, text: string) => void;
}

const LocationPicker = lazy(() =>
  import('../components/LocationPicker.tsx').then((m) => ({ default: m.LocationPicker }))
);

interface RoleDraft {
  key: number;
  roleName: string;
  capacity: number;
}

export function GroupCreatePage({
  user,
  profile,
  onNavigate,
  onToast,
}: GroupCreatePageProps) {
  const [category, setCategory] = useState<string>(GROUP_CATEGORIES[0]);
  const [topic, setTopic] = useState('');
  const [groupName, setGroupName] = useState('');
  const [region, setRegion] = useState(profile?.region || REGION_NAMES[0]);
  const [maxMembers, setMaxMembers] = useState(4);
  const [activityContent, setActivityContent] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [roles, setRoles] = useState<RoleDraft[]>([
    { key: 1, roleName: '방장/진행', capacity: 1 },
    { key: 2, roleName: '참여 멤버', capacity: 3 },
  ]);
  const [nextKey, setNextKey] = useState(3);
  const [hostRoleIndex, setHostRoleIndex] = useState(0);
  const [overrideLocation, setOverrideLocation] = useState(false);
  const [customLocation, setCustomLocation] = useState<LocationValue>(() => ({
    region: profile?.region || REGION_NAMES[0],
    locationLabel: profile?.locationLabel || '영남대역 인근',
    lat: profile?.lat ?? 35.8364,
    lng: profile?.lng ?? 128.7544,
  }));
  const [submitting, setSubmitting] = useState(false);

  if (!user || !profile) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8">
          <h1 className="text-xl font-bold text-slate-900">로그인이 필요합니다</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            새 모임을 만들려면 Google 로그인 후 닉네임과 경산 자주 있는 위치를 등록해 주세요.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            로그인 / 회원가입하기
          </button>
        </div>
      </div>
    );
  }

  const roleSum = roles.reduce((sum, r) => sum + (Number.isFinite(r.capacity) ? r.capacity : 0), 0);
  const sumMatches = roleSum === maxMembers;

  const addRole = () => {
    if (roles.length >= 20) return;
    setRoles((prev) => [...prev, { key: nextKey, roleName: '', capacity: 1 }]);
    setNextKey((k) => k + 1);
  };

  const removeRole = (idx: number) => {
    if (roles.length <= 1) return;
    setRoles((prev) => prev.filter((_, i) => i !== idx));
    if (hostRoleIndex === idx) setHostRoleIndex(0);
    else if (hostRoleIndex > idx) setHostRoleIndex((i) => i - 1);
  };

  const updateRole = (idx: number, patch: Partial<RoleDraft>) => {
    setRoles((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !groupName.trim() || !activityContent.trim()) {
      onToast('error', '주제, 그룹 이름, 활동 내용을 모두 입력해 주세요.');
      return;
    }
    if (maxMembers < 2 || maxMembers > 20) {
      onToast('error', '최대 인원은 2명 이상 20명 이하로 설정해 주세요.');
      return;
    }
    if (roles.some((r) => !r.roleName.trim() || r.capacity < 1)) {
      onToast('error', '모든 역할의 이름과 1명 이상의 인원을 입력해 주세요.');
      return;
    }
    if (!sumMatches) {
      onToast('error', `역할 인원 합계(${roleSum}명)를 최대 인원(${maxMembers}명)과 맞춰 주세요.`);
      return;
    }

    const hostLocation: LocationValue = overrideLocation
      ? customLocation
      : {
          region: profile.region,
          locationLabel: profile.locationLabel,
          lat: profile.lat,
          lng: profile.lng,
        };

    setSubmitting(true);
    try {
      const created = await api.createGroup(user, profile, {
        category,
        topic,
        groupName,
        region,
        maxMembers,
        activityContent,
        additionalNotes,
        roles: roles.map((r) => ({ roleName: r.roleName, capacity: r.capacity })),
        hostRoleIndex,
        hostLocation,
      });
      onToast('success', `"${created.groupName}" 모임을 만들었습니다.`);
      onNavigate(`/groups/${created.id}`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '모임 생성에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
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

      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">새 그룹 만들기</h1>
      <p className="mt-1 text-sm text-slate-600">
        방장({profile.nickname})으로 자동 참여하며, 정원이 모두 채워지면 모임원들의 위치 지도를 보고
        시간·장소 투표를 열 수 있습니다.
      </p>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="grp-category" className="block text-xs font-semibold text-slate-700">
              카테고리 <span className="text-blue-600">*</span>
            </label>
            <select
              id="grp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600"
            >
              {GROUP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="grp-region" className="block text-xs font-semibold text-slate-700">
              주 활동 지역 (경산) <span className="text-blue-600">*</span>
            </label>
            <select
              id="grp-region"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600"
            >
              {REGION_NAMES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="grp-max" className="block text-xs font-semibold text-slate-700">
              최대 인원 (2~20명) <span className="text-blue-600">*</span>
            </label>
            <input
              id="grp-max"
              type="number"
              min={2}
              max={20}
              required
              value={maxMembers}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setMaxMembers(Number.isNaN(v) ? 2 : Math.max(2, Math.min(20, v)));
              }}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="grp-topic" className="block text-xs font-semibold text-slate-700">
              주제 / 프로그램명 <span className="text-blue-600">*</span>
            </label>
            <input
              id="grp-topic"
              type="text"
              required
              maxLength={80}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="예: 토익 850+ 주말 스터디"
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="grp-name" className="block text-xs font-semibold text-slate-700">
              그룹 이름 <span className="text-blue-600">*</span>
            </label>
            <input
              id="grp-name"
              type="text"
              required
              maxLength={80}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="예: 영대 앞 아침 영어반"
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
            />
          </div>
        </div>

        <div>
          <label htmlFor="grp-content" className="block text-xs font-semibold text-slate-700">
            활동 내용 <span className="text-blue-600">*</span>
          </label>
          <textarea
            id="grp-content"
            required
            rows={4}
            maxLength={1000}
            value={activityContent}
            onChange={(e) => setActivityContent(e.target.value)}
            placeholder="어떤 활동인지, 예상 주기나 진행 방식을 구체적으로 적어 주세요."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
          />
        </div>

        <div className="border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                모집하는 역할 <span className="text-blue-600">*</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                방장이 맡을 역할 1개를 라디오 버튼으로 선택하세요.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`text-xs font-semibold tabular-nums ${
                  sumMatches ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                합계 {roleSum} / {maxMembers}명
              </span>
              {!sumMatches && roleSum >= 2 && roleSum <= 20 && (
                <button
                  type="button"
                  onClick={() => setMaxMembers(roleSum)}
                  className="text-xs font-semibold text-blue-600 hover:underline underline-offset-4"
                >
                  최대 인원을 {roleSum}명으로 맞추기
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 space-y-2.5">
            {roles.map((role, idx) => (
              <div key={role.key} className="flex items-center gap-2.5">
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="radio"
                    name="hostRole"
                    checked={hostRoleIndex === idx}
                    onChange={() => setHostRoleIndex(idx)}
                    className="h-4 w-4 text-blue-600"
                  />
                  <span className="hidden sm:inline">내 역할</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={role.roleName}
                  onChange={(e) => updateRole(idx, { roleName: e.target.value })}
                  placeholder={`역할 ${idx + 1} (예: 자료 조사, 총무, 멤버)`}
                  aria-label={`역할 ${idx + 1} 이름`}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={role.capacity}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    updateRole(idx, { capacity: Number.isNaN(v) ? 1 : Math.max(1, Math.min(20, v)) });
                  }}
                  aria-label={`역할 ${idx + 1} 인원`}
                  className="h-10 w-20 rounded-xl border border-slate-300 bg-white px-2.5 text-center text-sm text-slate-900 tabular-nums focus:border-blue-600"
                />
                <span className="shrink-0 text-xs text-slate-500">명</span>
                <button
                  type="button"
                  disabled={roles.length <= 1}
                  onClick={() => removeRole(idx)}
                  aria-label="역할 삭제"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={roles.length >= 20}
            onClick={addRole}
            className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            역할 추가
          </button>
        </div>

        <div className="border-t border-slate-200 pt-5">
          <label htmlFor="grp-notes" className="block text-xs font-semibold text-slate-700">
            추가 설명 / 참고 사항 (선택)
          </label>
          <textarea
            id="grp-notes"
            rows={3}
            maxLength={1000}
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
            placeholder="준비물, 회비 여부, 선호하는 요일 등 모임원에게 미리 알릴 내용을 적어 주세요."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
          />
        </div>

        <div className="border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">이 모임에서 공유할 내 위치</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                기본 프로필 위치: {profile.region} · {profile.locationLabel}
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={overrideLocation}
                onChange={(e) => setOverrideLocation(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              이 모임만 다른 위치 사용
            </label>
          </div>

          {overrideLocation && (
            <div className="mt-3">
              <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-slate-100" />}>
                <LocationPicker value={customLocation} onChange={setCustomLocation} compact />
              </Suspense>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-5">
          <button
            type="button"
            onClick={() => onNavigate('/groups')}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={submitting || !sumMatches}
            className="min-h-11 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? '생성 중...' : '그룹 만들기'}
          </button>
        </div>
      </form>
    </div>
  );
}
