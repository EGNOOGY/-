import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { ArrowRight, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../api.ts';
import { InterestSelector } from '../components/InterestSelector.tsx';
import { LocationPicker } from '../components/LocationPicker.tsx';
import { auth } from '../firebase.ts';
import type { GroupSummary, LocationValue, ToastKind, UserProfile } from '../types.ts';

interface ProfilePageProps {
  user: User;
  profile: UserProfile;
  onProfileSaved: (next: UserProfile) => void;
  onNavigate: (hashPath: string) => void;
  onToast: (kind: ToastKind, text: string) => void;
}

export function ProfilePage({
  user,
  profile,
  onProfileSaved,
  onNavigate,
  onToast,
}: ProfilePageProps) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [bio, setBio] = useState(profile.bio);
  const [interests, setInterests] = useState<string[]>(profile.interests);
  const [location, setLocation] = useState<LocationValue>({
    region: profile.region,
    locationLabel: profile.locationLabel,
    lat: profile.lat,
    lng: profile.lng,
  });
  const [saving, setSaving] = useState(false);

  const [myGroups, setMyGroups] = useState<GroupSummary[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);

  useEffect(() => {
    setNickname(profile.nickname);
    setBio(profile.bio);
    setInterests(profile.interests);
    setLocation({
      region: profile.region,
      locationLabel: profile.locationLabel,
      lat: profile.lat,
      lng: profile.lng,
    });
  }, [profile]);

  useEffect(() => {
    let active = true;
    setLoadingGroups(true);
    api
      .listMyGroups(user.uid)
      .then((list) => {
        if (active) setMyGroups(list);
      })
      .catch(() => {
        if (active) onToast('error', '참여 중인 모임을 불러오지 못했습니다.');
      })
      .finally(() => {
        if (active) setLoadingGroups(false);
      });
    return () => {
      active = false;
    };
  }, [user.uid, onToast]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 20) {
      onToast('error', '닉네임은 2자 이상 20자 이하로 입력해 주세요.');
      return;
    }
    if (!location.locationLabel.trim()) {
      onToast('error', '자주 있는 위치 이름을 입력해 주세요.');
      return;
    }

    setSaving(true);
    try {
      const saved = await api.saveUserProfile(user, {
        nickname: trimmed,
        bio,
        interests,
        region: location.region,
        locationLabel: location.locationLabel.trim(),
        lat: location.lat,
        lng: location.lng,
      });
      onProfileSaved(saved);
      onToast('success', '프로필과 자주 있는 위치를 저장했습니다.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    onToast('info', '로그아웃했습니다.');
    onNavigate('/');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">내 프로필</h1>
          <p className="mt-1 text-sm text-slate-600">
            {user.email} · 위치 변경 후 기존 모임 지도에는 각 모임의 &lsquo;내 위치 동기화&rsquo; 버튼으로 반영할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-4 w-4" />
          로그아웃
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSave(e)}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-nickname" className="block text-xs font-semibold text-slate-700">
                닉네임
              </label>
              <input
                id="profile-nickname"
                type="text"
                required
                minLength={2}
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="profile-bio" className="block text-xs font-semibold text-slate-700">
                한 줄 소개
              </label>
              <input
                id="profile-bio"
                type="text"
                maxLength={120}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <InterestSelector selected={interests} onChange={setInterests} />
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h2 className="mb-3 text-sm font-bold text-slate-900">자주 있는 위치 (경산)</h2>
            <LocationPicker value={location} onChange={setLocation} compact />
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-5">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? '저장 중...' : '변경 사항 저장'}
            </button>
          </div>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-bold text-slate-900">내가 참여 중인 모임</h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums">{myGroups.length}개</span>
          </div>

          {loadingGroups ? (
            <div className="mt-4 space-y-3">
              <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
            </div>
          ) : myGroups.length === 0 ? (
            <div className="mt-6 border-t border-slate-100 py-8 text-center">
              <p className="text-sm text-slate-600">아직 참여 중인 모임이 없습니다.</p>
              <button
                type="button"
                onClick={() => onNavigate('/groups')}
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline underline-offset-4"
              >
                모임 둘러보기
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-200">
              {myGroups.map((group) => {
                const isHost = group.hostUid === user.uid;
                return (
                  <li key={group.id} className="py-3.5 first:pt-2 last:pb-0">
                    <a
                      href={`#/groups/${group.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/groups/${group.id}`);
                      }}
                      className="block rounded-lg transition-colors hover:text-blue-700"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500">
                          {group.category} · {group.region}
                          {isHost ? ' · 방장' : ''}
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            group.status === 'open' ? 'text-blue-600' : 'text-slate-500'
                          }`}
                        >
                          {group.currentMembers}/{group.maxMembers}명
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                        {group.groupName}
                      </p>
                      {(group.confirmedTime || group.confirmedPlace) && (
                        <p className="mt-1 truncate text-xs text-blue-700">
                          확정 일정: {[group.confirmedTime, group.confirmedPlace].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
