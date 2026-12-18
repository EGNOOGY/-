import L from 'leaflet';
import { memo, useEffect, useRef, useState } from 'react';
import { GYEONGSAN_CENTER } from '../data/gyeongsan.ts';
import type { LatLng } from '../data/gyeongsan.ts';
import type { MapMarkerItem } from '../types.ts';

interface GyeongsanMapProps {
  mode: 'picker' | 'viewer';
  center?: LatLng;
  zoom?: number;
  markers?: MapMarkerItem[];
  selectedPoint?: LatLng | null;
  selectedLabel?: string;
  focusMarkerId?: string | null;
  fitToMarkers?: boolean;
  heightClass?: string;
  onPick?: (point: LatLng) => void;
  ariaLabel?: string;
}

const EMPTY_MARKERS: MapMarkerItem[] = [];

const VARIANT_Z_INDEX: Record<MapMarkerItem['variant'], number> = {
  confirmed: 500,
  midpoint: 400,
  host: 300,
  candidate: 250,
  selected: 600,
  me: 150,
  member: 100,
};

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createPinIcon(label: string, variant: MapMarkerItem['variant']): L.DivIcon {
  const truncated = label.length > 12 ? `${label.slice(0, 11)}…` : label;
  return L.divIcon({
    className: 'gs-pin-wrap',
    html: `<span class="gs-pin gs-pin-${variant}">${escapeHtml(truncated)}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -30],
  });
}

function buildPopupNode(title: string, subtitle?: string): HTMLElement {
  const wrapper = document.createElement('div');
  const titleEl = document.createElement('div');
  titleEl.className = 'gs-map-popup-title';
  titleEl.textContent = title;
  wrapper.appendChild(titleEl);
  if (subtitle) {
    const subEl = document.createElement('div');
    subEl.className = 'gs-map-popup-sub';
    subEl.textContent = subtitle;
    wrapper.appendChild(subEl);
  }
  return wrapper;
}

export const GyeongsanMap = memo(function GyeongsanMap({
  mode,
  center = GYEONGSAN_CENTER,
  zoom = 13,
  markers = EMPTY_MARKERS,
  selectedPoint = null,
  selectedLabel = '선택 위치',
  focusMarkerId = null,
  fitToMarkers = false,
  heightClass = 'h-72',
  onPick,
  ariaLabel = '경산 지역 지도',
}: GyeongsanMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const selectedMarkerRef = useRef<L.Marker | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const onPickRef = useRef(onPick);
  const initialCenterRef = useRef(center);
  const initialZoomRef = useRef(zoom);
  const [tileError, setTileError] = useState(false);

  const selectedLat = selectedPoint && Number.isFinite(selectedPoint.lat) ? selectedPoint.lat : null;
  const selectedLng = selectedPoint && Number.isFinite(selectedPoint.lng) ? selectedPoint.lng : null;

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  // Initialize Leaflet map once per mode
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [initialCenterRef.current.lat, initialCenterRef.current.lng],
      zoom: initialZoomRef.current,
      zoomControl: true,
      scrollWheelZoom: mode === 'viewer',
    });

    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    let errorCount = 0;
    tiles.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3) setTileError(true);
    });
    tiles.on('tileload', () => {
      setTileError(false);
    });
    tiles.addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    if (mode === 'picker') {
      map.on('click', (event: L.LeafletMouseEvent) => {
        onPickRef.current?.({
          lat: Number(event.latlng.lat.toFixed(6)),
          lng: Number(event.latlng.lng.toFixed(6)),
        });
      });
    }

    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(el);
    const timer = window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      window.clearTimeout(timer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      selectedMarkerRef.current = null;
      markerMapRef.current.clear();
    };
  }, [mode]);

  // Sync viewer markers only when markers array changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markerMapRef.current.clear();

    const coords: [number, number][] = [];
    for (const item of markers) {
      if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) continue;
      const marker = L.marker([item.lat, item.lng], {
        icon: createPinIcon(item.label, item.variant),
        zIndexOffset: VARIANT_Z_INDEX[item.variant],
      });
      marker.bindPopup(buildPopupNode(item.title, item.subtitle));
      marker.addTo(group);
      markerMapRef.current.set(item.id, marker);
      coords.push([item.lat, item.lng]);
    }

    if (fitToMarkers && coords.length > 1) {
      map.fitBounds(L.latLngBounds(coords), { padding: [46, 46], maxZoom: 15 });
    } else if (fitToMarkers && coords.length === 1) {
      map.setView(coords[0], 14);
    }
  }, [markers, fitToMarkers]);

  // Sync picker selected marker independently (updates in place without rebuilding layer group)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedLat === null || selectedLng === null) {
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
      return;
    }

    const icon = createPinIcon(selectedLabel || '선택 위치', 'selected');
    if (selectedMarkerRef.current) {
      selectedMarkerRef.current.setLatLng([selectedLat, selectedLng]).setIcon(icon);
    } else {
      selectedMarkerRef.current = L.marker([selectedLat, selectedLng], {
        icon,
        zIndexOffset: VARIANT_Z_INDEX.selected,
      }).addTo(map);
    }
  }, [selectedLat, selectedLng, selectedLabel]);

  // Pan picker map only when primitive coordinates change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== 'picker' || selectedLat === null || selectedLng === null) return;
    const current = map.getCenter();
    if (Math.abs(current.lat - selectedLat) > 0.0001 || Math.abs(current.lng - selectedLng) > 0.0001) {
      map.panTo([selectedLat, selectedLng], { animate: true });
    }
  }, [mode, selectedLat, selectedLng]);

  // Focus specific marker in viewer mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusMarkerId) return;
    const target = markerMapRef.current.get(focusMarkerId);
    if (!target) return;
    map.setView(target.getLatLng(), Math.max(map.getZoom(), 15), { animate: true });
    target.openPopup();
  }, [focusMarkerId]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div
        ref={containerRef}
        role="region"
        aria-label={ariaLabel}
        className={`w-full ${heightClass}`}
      />
      {mode === 'picker' && (
        <p className="pointer-events-none absolute top-2.5 right-2.5 z-20 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs">
          지도를 클릭해 위치를 지정하세요
        </p>
      )}
      {tileError && (
        <p className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          지도 타일을 불러오지 못했습니다. 네트워크 상태를 확인하거나 위 지역 버튼을 선택해 주세요.
        </p>
      )}
    </div>
  );
});
