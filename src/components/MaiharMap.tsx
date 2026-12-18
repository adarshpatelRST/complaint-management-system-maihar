import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react';
import { API_CONFIG } from '../config/appFlavor';
import { MAIHAR_CENTER } from '../constants';
import { Language } from '../types';

export interface MapPinItem {
  id: string;
  label: string;
  lat: number;
  lng: number;
  selected?: boolean;
}

// Keep exported name `MapPin` for compatibility with existing callers
export type { MapPinItem as MapPin };

interface MaiharMapProps {
  lang: Language;
  pins?: MapPinItem[];
  onSelectPin?: (id: string) => void;
  routePoints?: { lat: number; lng: number; label: string }[];
  movingMarker?: { lat: number; lng: number; label: string };
  heightClass?: string;
}

const TILE_SIZE = 256;

function latLngToWorldPixel(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const siny = Math.sin((lat * Math.PI) / 180);
  const clampedSiny = Math.min(Math.max(siny, -0.9999), 0.9999);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + clampedSiny) / (1 - clampedSiny)) / (4 * Math.PI)) * scale;
  return { x, y };
}

/**
 * Interactive OpenStreetMap (Free OSM Tiles) map with zoom, drag-pan,
 * clickable location markers, route polylines, and moving vehicle marker.
 */
export const MaiharMap: React.FC<MaiharMapProps> = ({
  lang,
  pins = [],
  onSelectPin,
  routePoints,
  movingMarker,
  heightClass = 'h-60',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 380, height: 260 });
  const [zoom, setZoom] = useState(14);
  const [center, setCenter] = useState(() => {
    const selected = pins.find((p) => p.selected);
    if (selected) return { lat: selected.lat, lng: selected.lng };
    if (movingMarker) return { lat: movingMarker.lat, lng: movingMarker.lng };
    return { lat: MAIHAR_CENTER.lat, lng: MAIHAR_CENTER.lng };
  });
  const [tileErrors, setTileErrors] = useState<Record<string, boolean>>({});
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startCenterWorld: { x: number; y: number };
  } | null>(null);

  useEffect(() => {
    const selected = pins.find((p) => p.selected);
    if (selected) {
      setCenter({ lat: selected.lat, lng: selected.lng });
    }
  }, [pins]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setSize({
        width: el.clientWidth || 380,
        height: el.clientHeight || 260,
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const centerWorld = latLngToWorldPixel(center.lat, center.lng, zoom);
  const topLeftX = centerWorld.x - size.width / 2;
  const topLeftY = centerWorld.y - size.height / 2;

  const startTileX = Math.floor(topLeftX / TILE_SIZE);
  const endTileX = Math.floor((topLeftX + size.width) / TILE_SIZE);
  const startTileY = Math.floor(topLeftY / TILE_SIZE);
  const endTileY = Math.floor((topLeftY + size.height) / TILE_SIZE);
  const maxTileIdx = Math.pow(2, zoom);

  const tiles: { key: string; url: string; left: number; top: number }[] = [];
  for (let tx = startTileX; tx <= endTileX; tx++) {
    for (let ty = startTileY; ty <= endTileY; ty++) {
      if (ty < 0 || ty >= maxTileIdx) continue;
      const wrappedX = ((tx % maxTileIdx) + maxTileIdx) % maxTileIdx;
      const key = `${zoom}-${wrappedX}-${ty}`;
      const url = API_CONFIG.mapTileUrl
        .replace('{z}', String(zoom))
        .replace('{x}', String(wrappedX))
        .replace('{y}', String(ty));
      tiles.push({
        key,
        url,
        left: tx * TILE_SIZE - topLeftX,
        top: ty * TILE_SIZE - topLeftY,
      });
    }
  }

  const projectScreen = useCallback(
    (lat: number, lng: number) => {
      const w = latLngToWorldPixel(lat, lng, zoom);
      return {
        x: w.x - topLeftX,
        y: w.y - topLeftY,
      };
    },
    [zoom, topLeftX, topLeftY]
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startCenterWorld: centerWorld,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current?.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const nextWorldX = dragRef.current.startCenterWorld.x - dx;
    const nextWorldY = dragRef.current.startCenterWorld.y - dy;

    const lng = (nextWorldX / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * nextWorldY) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    setCenter({ lat, lng });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const routeSvgPath =
    routePoints && routePoints.length > 1
      ? routePoints
          .map((pt, i) => {
            const p = projectScreen(pt.lat, pt.lng);
            return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  const movingPt = movingMarker ? projectScreen(movingMarker.lat, movingMarker.lng) : null;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="region"
      aria-label={lang === 'hi' ? 'मैहर ओपनस्ट्रीट लाइव मानचित्र' : 'Maihar OpenStreetMap Live Map'}
      className={`relative w-full ${heightClass} rounded-[12px] border border-[var(--mnp-border)] shadow-[var(--mnp-shadow-card)] overflow-hidden bg-[#E6EDF5] dark:bg-[#101A26] select-none touch-none cursor-grab active:cursor-grabbing`}
    >
      {/* Free OpenStreetMap Slippy Tile Layer */}
      <div className="absolute inset-0 pointer-events-none">
        {tiles.map((tile) =>
          tileErrors[tile.key] ? (
            <div
              key={tile.key}
              style={{ left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
              className="absolute border border-slate-300/40 dark:border-slate-800/50 bg-[#E6EDF5] dark:bg-[#131F2C]"
            />
          ) : (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              draggable={false}
              onError={() => setTileErrors((prev) => ({ ...prev, [tile.key]: true }))}
              style={{ left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
              className="absolute max-w-none dark:brightness-90 dark:contrast-110"
            />
          )
        )}
      </div>

      {/* Vector Overlay (Route Lines & Stop Nodes) */}
      {(routeSvgPath || (routePoints && routePoints.length > 0)) && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
          {routeSvgPath && (
            <path
              d={routeSvgPath}
              fill="none"
              stroke="#1976D2"
              strokeWidth="3.5"
              strokeDasharray="7 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {routePoints?.map((stop, idx) => {
            const p = projectScreen(stop.lat, stop.lng);
            return (
              <g key={idx} transform={`translate(${p.x}, ${p.y})`}>
                <circle r="5" fill="#FFFFFF" stroke="#1976D2" strokeWidth="2.5" />
                <text
                  y="15"
                  textAnchor="middle"
                  className="fill-slate-900 dark:fill-white text-[10px] font-bold"
                  style={{ paintOrder: 'stroke', stroke: 'rgba(255,255,255,0.85)', strokeWidth: '3px' }}
                >
                  {stop.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* Interactive Place Pins */}
      <div className="absolute inset-0 pointer-events-none z-20">
        {pins.map((pin) => {
          const p = projectScreen(pin.lat, pin.lng);
          if (p.x < -40 || p.x > size.width + 40 || p.y < -40 || p.y > size.height + 40) {
            return null;
          }
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelectPin?.(pin.id)}
              style={{ left: p.x, top: p.y }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-full flex flex-col items-center group focus-visible:outline-none"
              title={pin.label}
            >
              {pin.selected && (
                <span className="mb-1 px-2 py-0.5 rounded-md bg-[var(--mnp-surface)] text-[var(--mnp-text)] border border-[var(--mnp-border)] shadow-md text-[10.5px] font-bold whitespace-nowrap max-w-[180px] truncate">
                  {pin.label}
                </span>
              )}
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center shadow-md border-2 border-white transition-transform ${
                  pin.selected
                    ? 'bg-[#D32F2F] text-white scale-110'
                    : 'bg-[#009688] text-white hover:scale-110'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
              </span>
            </button>
          );
        })}

        {/* Moving Vehicle Marker */}
        {movingPt && movingMarker && (
          <div
            style={{ left: movingPt.x, top: movingPt.y }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
          >
            <span className="mb-1 px-2 py-0.5 rounded-md bg-[#1B5E20] text-white text-[10px] font-bold shadow-md whitespace-nowrap">
              {movingMarker.label}
            </span>
            <span className="w-6 h-6 rounded-full bg-[#2E7D32] border-2 border-white shadow-lg flex items-center justify-center animate-pulse">
              <span className="w-2.5 h-2.5 rounded-full bg-white" />
            </span>
          </div>
        )}
      </div>

      {/* Zoom & Center Controls */}
      <div className="absolute top-2.5 right-2.5 z-30 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(18, z + 1))}
          aria-label="Zoom in"
          className="w-8 h-8 rounded-lg bg-[var(--mnp-surface)]/95 border border-[var(--mnp-border)] text-[var(--mnp-text)] shadow-sm flex items-center justify-center hover:bg-[var(--mnp-surface-muted)]"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(11, z - 1))}
          aria-label="Zoom out"
          className="w-8 h-8 rounded-lg bg-[var(--mnp-surface)]/95 border border-[var(--mnp-border)] text-[var(--mnp-text)] shadow-sm flex items-center justify-center hover:bg-[var(--mnp-surface-muted)]"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(14);
            setCenter({ lat: MAIHAR_CENTER.lat, lng: MAIHAR_CENTER.lng });
          }}
          aria-label="Re-center Maihar"
          className="w-8 h-8 rounded-lg bg-[var(--mnp-surface)]/95 border border-[var(--mnp-border)] text-[var(--mnp-primary)] shadow-sm flex items-center justify-center hover:bg-[var(--mnp-surface-muted)]"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
      </div>

      {/* Attribution */}
      <div className="absolute bottom-1.5 right-2 z-30 bg-[var(--mnp-surface)]/90 backdrop-blur-xs px-2 py-0.5 rounded-[6px] border border-[var(--mnp-border)] text-[10px] font-semibold text-[var(--mnp-text-secondary)]">
        © OpenStreetMap · {lang === 'hi' ? 'मैहर लाइव मानचित्र' : 'Maihar Live Map'}
      </div>
    </div>
  );
};
