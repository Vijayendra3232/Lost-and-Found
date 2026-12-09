import { APIProvider, Map as GoogleMap, Marker } from '@vis.gl/react-google-maps';
import { MapPin } from 'lucide-react';
import type { PublicReportDTO } from '../types/api';

const GOOGLE_MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';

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

  if (GOOGLE_MAPS_KEY) {
    return (
      <div className="space-y-1.5">
        <div className="h-64 w-full overflow-hidden rounded-md border-2 border-[#0F172A] bg-slate-100">
          <APIProvider apiKey={GOOGLE_MAPS_KEY}>
            <GoogleMap
              defaultCenter={mapCenter}
              center={mode === 'pick' ? { lat, lng } : undefined}
              defaultZoom={13}
              gestureHandling="greedy"
              onClick={(ev) => {
                if (mode === 'pick' && ev.detail.latLng && onPickLocation) {
                  onPickLocation(
                    Number(ev.detail.latLng.lat.toFixed(5)),
                    Number(ev.detail.latLng.lng.toFixed(5)),
                  );
                }
              }}
            >
              {mode === 'pick' && <Marker position={{ lat, lng }} title="Selected pin location" />}
              {mode === 'zones' &&
                reportsWithZones.map((r) => (
                  <Marker
                    key={r.id}
                    position={{
                      lat: r.approximateLocation!.lat,
                      lng: r.approximateLocation!.lng,
                    }}
                    title={`${r.type.toUpperCase()} (${r.scope}): ${r.title} (~${r.approximateLocation!.radiusMeters}m zone)`}
                  />
                ))}
            </GoogleMap>
          </APIProvider>
        </div>
        <p className="text-xs font-medium text-slate-700">
          Google Maps active. Public listings always round coordinates to a ~450m approximate zone.
        </p>
      </div>
    );
  }

  // Offline / keyless fallback coordinate grid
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

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (mode !== 'pick' || !onPickLocation) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const nextLng = centerLng - spanLng / 2 + relX * spanLng;
    const nextLat = centerLat - spanLat / 2 + (1 - relY) * spanLat;
    onPickLocation(Number(nextLat.toFixed(5)), Number(nextLng.toFixed(5)));
  };

  const pickedPos = toPercent(lat, lng);

  return (
    <div className="space-y-1.5">
      <div
        role={mode === 'pick' ? 'button' : 'region'}
        tabIndex={mode === 'pick' ? 0 : undefined}
        aria-label={
          mode === 'pick'
            ? 'Interactive coordinate map picker. Click anywhere on the map grid to place a location pin.'
            : 'Approximate recovery zones map'
        }
        onClick={handleCanvasClick}
        onKeyDown={(e) => {
          if (mode === 'pick' && onPickLocation && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onPickLocation(lat, lng);
          }
        }}
        className={`relative h-64 w-full overflow-hidden rounded-md border-2 border-[#0F172A] bg-slate-100 ${
          mode === 'pick' ? 'cursor-crosshair' : ''
        }`}
      >
        <svg
          className="h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <rect width="100" height="100" fill="#F1F5F9" />
          {[20, 40, 60, 80].map((pos) => (
            <g key={pos}>
              <line x1={pos} y1="0" x2={pos} y2="100" stroke="#CBD5E1" strokeWidth="0.6" />
              <line x1="0" y1={pos} x2="100" y2={pos} stroke="#CBD5E1" strokeWidth="0.6" />
            </g>
          ))}
          <text x="4" y="9" fontSize="3.8" fill="#0F172A" fontWeight="bold">
            Bay Area / Campus Grid (Set VITE_GOOGLE_MAPS_API_KEY for live Google Maps)
          </text>
        </svg>

        {mode === 'pick' && (
          <div
            style={{ left: `${pickedPos.x}%`, top: `${pickedPos.y}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
          >
            <div className="flex flex-col items-center">
              <span className="rounded border border-white bg-[#0F172A] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {lat.toFixed(4)}, {lng.toFixed(4)}
              </span>
              <MapPin className="h-6 w-6 fill-[#0F172A] text-white" aria-hidden="true" />
            </div>
          </div>
        )}

        {mode === 'zones' &&
          reportsWithZones.map((r) => {
            const p = toPercent(r.approximateLocation!.lat, r.approximateLocation!.lng);
            const isLost = r.type === 'lost';
            return (
              <div
                key={r.id}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
              >
                <div
                  title={`${r.type.toUpperCase()} (${r.scope}): ${r.title} (~${r.approximateLocation!.radiusMeters}m zone)`}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0F172A] text-xs font-bold text-white ${
                    isLost ? 'bg-red-800' : 'bg-emerald-800'
                  }`}
                >
                  {isLost ? 'L' : 'F'}
                </div>
              </div>
            );
          })}
      </div>
      <p className="text-xs font-medium text-slate-700">
        {mode === 'pick'
          ? 'Click on the grid or enter coordinates below. Public listings round coordinates to a ~450m privacy zone.'
          : 'Privacy grid displays ~450m approximate zones only (L = Lost, F = Found). Exact pins remain confidential.'}
      </p>
    </div>
  );
}
