import { MapPin } from 'lucide-react';
import type { PublicReportDTO } from '../types/api';

interface MapPickerProps {
  mode: 'pick' | 'zones';
  lat: number;
  lng: number;
  onPickLocation?: (lat: number, lng: number) => void;
  reports?: PublicReportDTO[];
}

export function MapPicker({
  mode,
  lat,
  lng,
  onPickLocation,
  reports = [],
}: MapPickerProps) {
  const reportsWithZones = reports.filter((r) => r.approximateLocation !== null);
  const mapCenter =
    mode === 'zones' && reportsWithZones.length > 0
      ? {
          lat: reportsWithZones[0].approximateLocation!.lat,
          lng: reportsWithZones[0].approximateLocation!.lng,
        }
      : { lat, lng };

  const centerLat = mode === 'zones' && reportsWithZones.length > 0 ? mapCenter.lat : 37.82;
  const centerLng = mode === 'zones' && reportsWithZones.length > 0 ? mapCenter.lng : -122.34;
  const spanLat = 0.14;
  const spanLng = 0.22;

  const toPercent = (ptLat: number, ptLng: number) => {
    const x = ((ptLng - (centerLng - spanLng / 2)) / spanLng) * 100;
    const y = (1 - (ptLat - (centerLat - spanLat / 2)) / spanLat) * 100;
    return {
      x: Math.max(6, Math.min(94, x)),
      y: Math.max(8, Math.min(92, y)),
    };
  };

  const handlePickClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (mode !== 'pick' || !onPickLocation) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const nextLng = centerLng - spanLng / 2 + relX * spanLng;
    const nextLat = centerLat - spanLat / 2 + (1 - relY) * spanLat;
    onPickLocation(Number(nextLat.toFixed(5)), Number(nextLng.toFixed(5)));
  };

  const handlePickKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (mode !== 'pick' || !onPickLocation) return;
    const step = 0.002;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onPickLocation(Number((lat + step).toFixed(5)), lng);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onPickLocation(Number((lat - step).toFixed(5)), lng);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onPickLocation(lat, Number((lng + step).toFixed(5)));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onPickLocation(lat, Number((lng - step).toFixed(5)));
    }
  };

  const pickedPos = toPercent(lat, lng);

  const gridSvg = (
    <svg
      className="h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect width="100" height="100" fill="#F8FAFC" />
      {[20, 40, 60, 80].map((pos) => (
        <g key={pos}>
          <line x1={pos} y1="0" x2={pos} y2="100" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="0" y1={pos} x2="100" y2={pos} stroke="#CBD5E1" strokeWidth="0.6" />
        </g>
      ))}
      <text x="4" y="9" fontSize="3.8" fill="#0F172A" fontWeight="bold">
        Area &amp; Coordinate Grid
      </text>
    </svg>
  );

  return (
    <div className="space-y-2">
      {mode === 'pick' ? (
        <button
          type="button"
          onClick={handlePickClick}
          onKeyDown={handlePickKeyDown}
          aria-label={`Location coordinate picker. Current pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}. Click on the grid or use arrow keys to adjust coordinates.`}
          className="relative block h-64 w-full cursor-crosshair overflow-hidden rounded-lg border border-[#64748B] bg-[#F8FAFC] text-left"
        >
          {gridSvg}
          <span
            style={{ left: `${pickedPos.x}%`, top: `${pickedPos.y}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
          >
            <span className="flex flex-col items-center">
              <span className="rounded bg-[#0F172A] px-2 py-0.5 font-mono text-xs font-bold text-white">
                {lat.toFixed(4)}, {lng.toFixed(4)}
              </span>
              <MapPin className="h-6 w-6 fill-[#1D4ED8] text-white" aria-hidden="true" />
            </span>
          </span>
        </button>
      ) : (
        <div
          role="region"
          aria-label="Approximate recovery zones map"
          className="relative h-64 w-full overflow-hidden rounded-lg border border-[#CBD5E1] bg-[#F8FAFC]"
        >
          {gridSvg}
          {reportsWithZones.map((r) => {
            const p = toPercent(r.approximateLocation!.lat, r.approximateLocation!.lng);
            const isLost = r.type === 'lost';
            return (
              <div
                key={r.id}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
              >
                <div
                  title={`${r.type.toUpperCase()} (${r.scope}): ${r.title} (~${r.approximateLocation!.radiusMeters}m area)`}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-[0_1px_2px_#0F172A14] ${
                    isLost ? 'bg-[#B91C1C]' : 'bg-[#047857]'
                  }`}
                >
                  {isLost ? 'L' : 'F'}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-sm text-[#334155]">
        {mode === 'pick'
          ? 'Click anywhere on the grid (or use arrow keys) to place your pin. Public listings only show an approximate ~450m area.'
          : 'Shows ~450m approximate areas only (L = Lost, F = Found). Exact pins are kept private.'}
      </p>
    </div>
  );
}
