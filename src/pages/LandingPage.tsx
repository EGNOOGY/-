import { ArrowRight, MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.ts';
import { GroupCard } from '../components/GroupCard.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import type { GroupSummary, UserProfile } from '../types.ts';

interface LandingPageProps {
  isSignedIn: boolean;
  profile: UserProfile | null;
  onNavigate: (hashPath: string) => void;
}

export function LandingPage({ isSignedIn, profile, onNavigate }: LandingPageProps) {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const clickTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    let active = true;
    api
      .listPublicGroups()
      .then((list) => {
        if (active) setGroups(list);
      })
      .catch(() => {
        // Keep empty list silently on landing
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const total = groups.length;
    const open = groups.filter((g) => g.status === 'open').length;
    const closed = total - open;
    const participants = groups.reduce((sum, g) => sum + g.currentMembers, 0);
    return { total, open, closed, participants };
  }, [groups]);

  const recentGroups = useMemo(() => groups.slice(0, 3), [groups]);

  const handleFooterWordmarkClick = () => {
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((t) => now - t < 3000);
    recent.push(now);
    clickTimestampsRef.current = recent;
    if (recent.length >= 5) {
      clickTimestampsRef.current = [];
      onNavigate('/admin-console-gs');
    }
  };

  return (
    <div className="bg-white">
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 sm:pb-20 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
              경산시 지역 모임 커뮤니티
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.15]">
              경산에서 모이고,
              <br />
              중간에서 만나세요
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
              스터디·프로젝트·운동·독서까지 역할에 맞게 모임을 꾸려 보세요. 인원이 다 모이면
              모임원들의 자주 있는 위치를 지도에서 한눈에 보고, 시간·장소 투표와 채팅으로 첫 만남을
              바로 정할 수 있습니다.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/groups')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                모임 둘러보기
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate(isSignedIn && profile ? '/groups/new' : '/auth')}
                className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                {isSignedIn && profile ? '새 그룹 만들기' : '시작하기 (Google 로그인)'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <SafeImage
              src="/src/assets/images/hero_gyeongsan_meetup_1797571578225.jpg"
              alt="경산 동네 카페 테이블에서 함께 스터디하고 협업하는 지역 모임 구성원들"
              className="aspect-4/3 w-full rounded-2xl border border-slate-200 object-cover"
            />
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-slate-50/70">
        <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-y divide-slate-200 px-4 sm:px-6 md:grid-cols-4 md:divide-y-0 lg:px-8">
          {[
            { label: '등록된 모임', value: `${stats.total}개` },
            { label: '모집 중', value: `${stats.open}개` },
            { label: '모집 완료', value: `${stats.closed}개` },
            { label: '총 참여 인원', value: `${stats.participants}명` },
          ].map((item) => (
            <div key={item.label} className="px-4 py-6 sm:px-6">
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {loading ? '—' : item.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">이렇게 진행돼요</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            복잡한 절차 없이 가입부터 약속 확정까지 한 곳에서 이어집니다.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
          {[
            {
              step: '01',
              title: '자주 있는 위치 등록',
              desc: 'Google 로그인 후 닉네임과 영남대역·임당역·하양읍 등 경산에서 자주 머무는 위치를 지도에서 선택합니다.',
            },
            {
              step: '02',
              title: '역할별 모임 개설·참가',
              desc: '스터디·프로젝트·운동 등 관심 주제의 모임을 만들고 필요한 역할과 인원을 정해 함께할 이웃을 모읍니다.',
            },
            {
              step: '03',
              title: '지도·투표·채팅으로 확정',
              desc: '정원이 채워지면 지도에서 모임원 위치와 추천 중간 지점을 확인하고, 시간·장소 투표와 채팅으로 약속을 확정합니다.',
            },
          ].map((item) => (
            <div key={item.step} className="border-t border-slate-200 pt-5">
              <p className="font-mono text-xs font-medium text-blue-600 tabular-nums">{item.step}</p>
              <h3 className="mt-2 text-base font-bold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {recentGroups.length > 0 && (
        <section className="border-t border-slate-200 bg-slate-50/50">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">최근 올라온 모임</h2>
                <p className="mt-1 text-sm text-slate-600">지금 경산 이웃들이 만들고 있는 모임입니다.</p>
              </div>
              <a
                href="#/groups"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/groups');
                }}
                className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-blue-600 hover:underline underline-offset-4"
              >
                전체 보기
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
              {recentGroups.map((group) => (
                <GroupCard key={group.id} group={group} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={handleFooterWordmarkClick}
            className="inline-flex cursor-default items-center gap-1.5 font-semibold text-slate-700 select-none"
          >
            <MapPin className="h-3.5 w-3.5 text-blue-600" />
            경산잇다
          </button>
          <p>경산시 지역 모임·스터디·프로젝트 플랫폼 · 지도 데이터 © OpenStreetMap contributors</p>
        </div>
      </footer>
    </div>
  );
}
