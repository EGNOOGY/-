import { Crosshair, MapPin } from 'lucide-react';
import { useId, useState } from 'react';
import { findNearestRegion, GYEONGSAN_REGIONS } from '../data/gyeongsan.ts';
import type { LocationValue } from '../types.ts';
import { GyeongsanMap } from './GyeongsanMap.tsx';

interface LocationPickerProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  compact?: boolean;
  labelHint?: string;
}

export function LocationPicker({
  value,
  onChange,
  compact = false,
  labelHint = '예: 영남대역 3번 출구 근처, 중산지 부근',
}: LocationPickerProps) {
  const regionSelectId = useId();
  const locationLabelId = useId();
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const handleSelectRegion = (regionName: string) => {
    const found = GYEONGSAN_REGIONS.find((r) => r.name === regionName);
    if (!found) return;
    setGeoMessage(null);
    onChange({
      region: found.name,
      locationLabel: found.hint,
      lat: found.lat,
      lng: found.lng,
    });
  };

  const handleMapPick = (point: { lat: number; lng: number }) => {
    const nearest = findNearestRegion(point);
    setGeoMessage(null);
    onChange({
      region: nearest.name,
      locationLabel:
        value.locationLabel.trim().length > 0 && value.region === nearest.name
          ? value.locationLabel
          : `${nearest.name} 인근`,
      lat: point.lat,
      lng: point.lng,
    });
  };

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) {
      setGeoMessage('이 브라우저에서는 현재 위치 기능을 지원하지 않습니다. 지도에서 직접 찍어 주세요.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const nearest = findNearestRegion({ lat, lng });
        onChange({
          region: nearest.name,
          locationLabel: `${nearest.name} 인근`,
          lat,
          lng,
        });
        setLocating(false);
      },
      () => {
        setGeoMessage('위치 권한이 거부되었거나 가져올 수 없습니다. 지역 버튼이나 지도 클릭으로 지정해 주세요.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor={regionSelectId} className="text-xs font-semibold text-slate-700">
            경산 읍·면·동 빠른 선택
          </label>
          <select
            id={regionSelectId}
            value={value.region}
            onChange={(e) => handleSelectRegion(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-600"
          >
            {GYEONGSAN_REGIONS.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name} — {r.hint}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={locating}
          onClick={handleUseGps}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
        >
          <Crosshair className="h-3.5 w-3.5 text-blue-600" />
          {locating ? '위치 확인 중...' : '현재 위치로 맞추기'}
        </button>
      </div>

      {!compact && (
        <div className="flex flex-wrap gap-1.5">
          {GYEONGSAN_REGIONS.slice(0, 8).map((region) => {
            const active = value.region === region.name;
            return (
              <button
                key={region.name}
                type="button"
                onClick={() => handleSelectRegion(region.name)}
                className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {region.name}
              </button>
            );
          })}
        </div>
      )}

      {geoMessage && <p className="text-xs text-amber-700">{geoMessage}</p>}

      <GyeongsanMap
        mode="picker"
        center={{ lat: value.lat, lng: value.lng }}
        zoom={14}
        selectedPoint={{ lat: value.lat, lng: value.lng }}
        selectedLabel={value.locationLabel || value.region}
        onPick={handleMapPick}
        heightClass={compact ? 'h-56' : 'h-72'}
        ariaLabel="자주 있는 위치 선택 지도"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label htmlFor={locationLabelId} className="block text-xs font-semibold text-slate-700">
            위치 이름 (모임원에게 표시)
          </label>
          <div className="relative mt-1">
            <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id={locationLabelId}
              type="text"
              maxLength={50}
              value={value.locationLabel}
              onChange={(e) => onChange({ ...value, locationLabel: e.target.value })}
              placeholder={labelHint}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
            />
          </div>
        </div>
        <div className="sm:col-span-4">
          <span className="block text-xs font-semibold text-slate-700">선택 좌표</span>
          <p className="mt-1 flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-600 tabular-nums">
            {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
          </p>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        정확한 집 주소 대신 자주 머무는 역·카페·동네 근처를 지정해 주세요. 위치 정보는 내가 참가한 모임의 모임원과 관리자에게만 표시됩니다.
      </p>
    </div>
  );
}
