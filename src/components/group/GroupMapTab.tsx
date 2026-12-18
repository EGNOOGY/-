import { Compass, MapPin, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { computeMidpoint, findNearestRegion, haversineKm } from '../../data/gyeongsan.ts';
import type { GroupMember, GroupPoll, GroupSummary, MapMarkerItem } from '../../types.ts';
import { formatDistanceKm } from '../../utils/format.ts';
import { GyeongsanMap } from '../GyeongsanMap.tsx';

interface GroupMapTabProps {
  group: GroupSummary;
  members: GroupMember[];
  polls: GroupPoll[];
  currentUid: string;
  isHost: boolean;
  isReadyForSchedule: boolean;
  syncingLocation: boolean;
  onSyncLocation: () => void;
  onGoToPolls: () => void;
}

export function GroupMapTab({
  group,
  members,
  polls,
  currentUid,
  isHost,
  isReadyForSchedule,
  syncingLocation,
  onSyncLocation,
  onGoToPolls,
}: GroupMapTabProps) {
  const [focusId, setFocusId] = useState<string | null>(null);

  const midpoint = useMemo(
    () => computeMidpoint(members.map((m) => ({ lat: m.lat, lng: m.lng }))),
    [members]
  );

  const nearestToMidpoint = useMemo(
    () => (midpoint ? findNearestRegion(midpoint) : null),
    [midpoint]
  );

  const candidatePlaces = useMemo(() => {
    const items: { id: string; label: string; pollTitle: string; lat: number; lng: number }[] = [];
    for (const poll of polls) {
      if (poll.kind !== 'place') continue;
      for (const opt of poll.options) {
        if (opt.hasLocation) {
          items.push({
            id: `cand_${poll.id}_${opt.id}`,
            label: opt.label,
            pollTitle: poll.title,
            lat: opt.lat,
            lng: opt.lng,
          });
        }
      }
    }
    return items;
  }, [polls]);

  const markers = useMemo<MapMarkerItem[]>(() => {
    const list: MapMarkerItem[] = members.map((m) => ({
      id: `member_${m.uid}`,
      lat: m.lat,
      lng: m.lng,
      label: m.isHost ? `방장·${m.nickname}` : m.nickname,
      title: `${m.nickname}${m.isHost ? ' (방장)' : ''} · ${m.roleName}`,
      subtitle: `${m.region} · ${m.locationLabel}`,
      variant: m.isHost ? 'host' : m.uid === currentUid ? 'me' : 'member',
    }));

    if (midpoint && members.length >= 2) {
      list.push({
        id: 'midpoint',
        lat: midpoint.lat,
        lng: midpoint.lng,
        label: '추천 중간지점',
        title: '모임원 추천 중간 지점',
        subtitle: nearestToMidpoint
          ? `${nearestToMidpoint.name} 인근 (${midpoint.lat.toFixed(4)}, ${midpoint.lng.toFixed(4)})`
          : `${midpoint.lat.toFixed(4)}, ${midpoint.lng.toFixed(4)}`,
        variant: 'midpoint',
      });
    }

    for (const cand of candidatePlaces) {
      list.push({
        id: cand.id,
        lat: cand.lat,
        lng: cand.lng,
        label: `후보·${cand.label}`,
        title: `장소 후보: ${cand.label}`,
        subtitle: `투표: ${cand.pollTitle}`,
        variant: 'candidate',
      });
    }

    if (group.hasConfirmedLocation && group.confirmedPlace) {
      list.push({
        id: 'confirmed_place',
        lat: group.confirmedLat,
        lng: group.confirmedLng,
        label: `확정·${group.confirmedPlace}`,
        title: `최종 확정 장소: ${group.confirmedPlace}`,
        subtitle: group.confirmedTime || undefined,
        variant: 'confirmed',
      });
    }

    return list;
  }, [members, currentUid, midpoint, nearestToMidpoint, candidatePlaces, group]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-slate-900">모임원 위치 지도</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            이 지도는 참가한 모임원과 관리자에게만 공개됩니다. 목록의 이름을 클릭하면 해당 위치로 이동합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingLocation}
            onClick={onSyncLocation}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingLocation ? 'animate-spin' : ''}`} />
            내 위치 동기화
          </button>
          {isReadyForSchedule && isHost && (
            <button
              type="button"
              onClick={onGoToPolls}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              시간·장소 투표 열기
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-8">
          <GyeongsanMap
            mode="viewer"
            markers={markers}
            focusMarkerId={focusId}
            fitToMarkers
            heightClass="h-[420px]"
            ariaLabel="모임원 자주 있는 위치 및 중간 지점 지도"
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-700" />
              방장
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-900" />
              모임원
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              추천 중간지점
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
              장소 후보
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              확정 장소
            </span>
          </div>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          {midpoint && members.length >= 2 && (
            <button
              type="button"
              onClick={() => setFocusId('midpoint')}
              className="flex w-full items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-left transition-colors hover:bg-emerald-50"
            >
              <Compass className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-800">추천 중간 지점</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {nearestToMidpoint ? `${nearestToMidpoint.name} 인근` : '계산됨'}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {nearestToMidpoint?.hint} · 참여자 {members.length}명 기준
                </p>
              </div>
            </button>
          )}

          {group.hasConfirmedLocation && group.confirmedPlace && (
            <button
              type="button"
              onClick={() => setFocusId('confirmed_place')}
              className="flex w-full items-start gap-3 rounded-xl border border-red-200 bg-red-50/60 p-4 text-left transition-colors hover:bg-red-50"
            >
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-red-700">최종 확정 장소</p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                  {group.confirmedPlace}
                </p>
                {group.confirmedTime && (
                  <p className="mt-0.5 text-xs text-slate-600">{group.confirmedTime}</p>
                )}
              </div>
            </button>
          )}

          <div>
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
              <h3 className="text-xs font-bold text-slate-900">모임원별 위치</h3>
              {midpoint && members.length >= 2 && (
                <span className="text-[11px] text-slate-500">중간지점까지 직선거리</span>
              )}
            </div>
            <ul className="divide-y divide-slate-100">
              {members.map((member) => {
                const dist =
                  midpoint && members.length >= 2 ? haversineKm(member, midpoint) : null;
                return (
                  <li key={member.uid}>
                    <button
                      type="button"
                      onClick={() => setFocusId(`member_${member.uid}`)}
                      className="flex w-full items-start justify-between gap-3 py-2.5 text-left transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {member.nickname}
                          {member.isHost ? ' (방장)' : ''}
                          {member.uid === currentUid ? ' · 나' : ''}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {member.region} · {member.locationLabel}
                        </p>
                      </div>
                      {dist !== null && (
                        <span className="shrink-0 font-mono text-xs font-medium text-slate-600 tabular-nums">
                          {formatDistanceKm(dist)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
