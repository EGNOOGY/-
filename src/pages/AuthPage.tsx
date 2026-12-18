import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from '../api.ts';
import { InterestSelector } from '../components/InterestSelector.tsx';
import { LocationPicker } from '../components/LocationPicker.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { GYEONGSAN_REGIONS } from '../data/gyeongsan.ts';
import { auth, getAuthErrorMessage, googleProvider, isPopupCancelled } from '../firebase.ts';
import type { LocationValue, ToastKind, UserProfile } from '../types.ts';

interface AuthPageProps {
  user: User | null;
  profile: UserProfile | null;
  onProfileSaved: (profile: UserProfile) => void;
  onNavigate: (hashPath: string) => void;
  onToast: (kind: ToastKind, text: string) => void;
}

const DEFAULT_LOCATION: LocationValue = {
  region: GYEONGSAN_REGIONS[0].name,
  locationLabel: GYEONGSAN_REGIONS[0].hint,
  lat: GYEONGSAN_REGIONS[0].lat,
  lng: GYEONGSAN_REGIONS[0].lng,
};

export function AuthPage({
  user,
  profile,
  onProfileSaved,
  onNavigate,
  onToast,
}: AuthPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nickname, setNickname] = useState(() =>
    (user?.displayName ?? '').trim().replace(/\s+/g, '').slice(0, 20)
  );
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [location, setLocation] = useState<LocationValue>(DEFAULT_LOCATION);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        onToast('error', '이메일 인증이 완료된 Google 계정만 이용할 수 있습니다.');
        await signOut(auth);
        return;
      }
      if (!nickname && cred.user.displayName) {
        setNickname(cred.user.displayName.trim().slice(0, 20));
      }
    } catch (err) {
      if (isPopupCancelled(err)) return;
      onToast('error', getAuthErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSubmitProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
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
      onToast('success', `${saved.nickname}님, 경산잇다 가입을 환영합니다.`);
      onNavigate('/groups');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '회원가입 정보 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    onToast('info', '로그아웃했습니다.');
  };

  if (user && profile) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8">
          <h1 className="text-xl font-bold text-slate-900">이미 로그인되어 있습니다</h1>
          <p className="mt-2 text-sm text-slate-600">
            {profile.nickname}님 ({profile.region} · {profile.locationLabel})으로 접속 중입니다.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/groups')}
              className="min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              모임 목록 보기
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/profile')}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              내 프로필
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Signed in without profile -> onboarding signup
  if (user && !profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-blue-600">처음 오셨네요 · 회원가입</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              프로필과 자주 있는 위치를 등록해 주세요
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              연결된 계정: {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start text-xs font-semibold text-slate-500 hover:text-slate-800 sm:self-auto"
          >
            <LogOut className="h-3.5 w-3.5" />
            다른 계정으로 로그인
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmitProfile(e)}
          className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="onboard-nickname" className="block text-xs font-semibold text-slate-700">
                닉네임 <span className="text-blue-600">*</span>
              </label>
              <input
                id="onboard-nickname"
                type="text"
                required
                minLength={2}
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="2~20자 (예: 경산러너)"
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="onboard-bio" className="block text-xs font-semibold text-slate-700">
                한 줄 소개 (선택)
              </label>
              <input
                id="onboard-bio"
                type="text"
                maxLength={120}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="예: 주말마다 카페에서 코딩 스터디합니다."
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <InterestSelector
              selected={interests}
              onChange={setInterests}
              label="관심 분야 (선택, 최대 10개)"
            />
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h2 className="text-sm font-bold text-slate-900">
              자주 있는 위치 (경산) <span className="text-blue-600">*</span>
            </h2>
            <p className="mt-1 mb-3 text-xs text-slate-600">
              모임 정원이 채워지면 방장이 모임원들의 위치를 지도에서 보고 중간 지점과 장소를 제안할 때 사용됩니다.
            </p>
            <LocationPicker value={location} onChange={setLocation} />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-5">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? '가입 처리 중...' : '가입 완료하고 시작하기'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Signed out -> Google Login split card
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-12">
        <div className="hidden md:col-span-5 md:block">
          <SafeImage
            src="/src/assets/images/login_community_cafe_1797571576280.jpg"
            alt="햇살이 드는 경산의 밝은 동네 카페 공간"
            className="h-full min-h-[420px] w-full object-cover"
            lazy
          />
        </div>
        <div className="flex flex-col justify-center p-8 sm:p-10 md:col-span-7">
          <p className="text-xs font-semibold text-blue-600">경산잇다 시작하기</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            로그인 또는 회원가입
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
            Google 계정으로 간편하게 로그인하세요. 처음 방문하신 분은 로그인 직후 닉네임과 경산에서
            자주 있는 위치를 설정하면 바로 모임을 만들고 참가할 수 있습니다.
          </p>

          <div className="mt-7">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {signingIn ? 'Google 로그인 창 여는 중...' : 'Google 계정으로 계속하기'}
            </button>
          </div>

          <ul className="mt-7 space-y-2 border-t border-slate-100 pt-5 text-xs leading-relaxed text-slate-500">
            <li>· 이메일 주소는 비공개로 보관되며 다른 회원에게 공개되지 않습니다.</li>
            <li>· 등록한 위치는 내가 참가한 모임의 모임원과 관리자에게만 지도에서 표시됩니다.</li>
            <li>· 정확한 집 주소 대신 역·카페·동네 근처로 지정하는 것을 권장합니다.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
