import React, { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';

interface SniperScopeOverlayProps {
  zoom: number;
  maxZoom: number;
  personLocked: boolean;
  headLocked: boolean;
  weaponLabel: string;
  recoil: boolean;
  hitmarker: 'none' | 'normal' | 'crit' | 'blocked';
}

/**
 * Realistic circular sniper / tactical optic scope overlay rendered over the live
 * zoomed camera feed with precision mil-dot crosshair, range notches, and lock indicator.
 */
export const SniperScopeOverlay: React.FC<SniperScopeOverlayProps> = ({
  zoom,
  maxZoom,
  personLocked,
  headLocked,
  weaponLabel,
  recoil,
  hitmarker,
}) => {
  const accentColor = headLocked
    ? '#DC2626'
    : personLocked
    ? '#EF4444'
    : '#38BDF8';

  const centerDotColor = headLocked
    ? '#FFD066'
    : personLocked
    ? '#EF4444'
    : '#22C55E';

  return (
    <div
      style={{
        transform: recoil ? 'scale(1.035)' : 'scale(1)',
      }}
      className="pointer-events-none absolute inset-0 z-[22] flex items-center justify-center overflow-hidden transition-transform duration-75 ease-out"
    >
      {/* Heavy matte-black outer blind masked around the circular optic aperture */}
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <mask id="scopeApertureMask">
            <rect width="1000" height="600" fill="white" />
            <circle cx="500" cy="300" r="245" fill="black" />
          </mask>
          <radialGradient id="scopeLensEdge" cx="50%" cy="50%" r="50%">
            <stop offset="70%" stopColor="rgba(0,0,0,0)" />
            <stop offset="92%" stopColor="rgba(8,14,22,0.38)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.92)" />
          </radialGradient>
        </defs>
        {/* Solid black outer housing */}
        <rect
          width="1000"
          height="600"
          fill="#030407"
          fillOpacity="0.96"
          mask="url(#scopeApertureMask)"
        />
        {/* Subtle optical curvature vignette inside lens */}
        <circle cx="500" cy="300" r="245" fill="url(#scopeLensEdge)" />
        {/* Thin machined anodized optic bezel */}
        <circle
          cx="500"
          cy="300"
          r="245"
          fill="none"
          stroke={personLocked ? accentColor : 'rgba(148,163,184,0.65)'}
          strokeWidth="3.5"
        />
        <circle
          cx="500"
          cy="300"
          r="237"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />

        {/* Precision horizontal & vertical crosshairs */}
        <line x1="258" y1="300" x2="482" y2="300" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />
        <line x1="518" y1="300" x2="742" y2="300" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />
        <line x1="500" y1="58" x2="500" y2="282" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />
        <line x1="500" y1="318" x2="500" y2="542" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />

        {/* Subtle bright inner hairline overlay so reticle reads clearly in dark rooms */}
        <line x1="262" y1="300" x2="486" y2="300" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />
        <line x1="514" y1="300" x2="738" y2="300" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />
        <line x1="500" y1="62" x2="500" y2="286" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />
        <line x1="500" y1="314" x2="500" y2="538" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />

        {/* Thick outer sniper post bars */}
        <line x1="255" y1="300" x2="340" y2="300" stroke="#05070B" strokeWidth="6" />
        <line x1="660" y1="300" x2="745" y2="300" stroke="#05070B" strokeWidth="6" />
        <line x1="500" y1="445" x2="500" y2="545" stroke="#05070B" strokeWidth="6" />

        {/* Mil-Dot windage notches */}
        {[-120, -90, -60, -30, 30, 60, 90, 120].map((dx) => (
          <line
            key={`hx-${dx}`}
            x1={500 + dx}
            y1={dx % 60 === 0 ? 291 : 295}
            x2={500 + dx}
            y2={dx % 60 === 0 ? 309 : 305}
            stroke="rgba(226,232,240,0.85)"
            strokeWidth="1.2"
          />
        ))}
        {/* Mil-Dot elevation drop ticks */}
        {[-90, -60, -30, 30, 60, 90, 120].map((dy) => (
          <line
            key={`vy-${dy}`}
            x1={dy % 60 === 0 ? 491 : 495}
            y1={300 + dy}
            x2={dy % 60 === 0 ? 509 : 505}
            y2={300 + dy}
            stroke="rgba(226,232,240,0.85)"
            strokeWidth="1.2"
          />
        ))}

        {/* Illuminated center aiming dot */}
        <circle
          cx="500"
          cy="300"
          r={headLocked ? 4.2 : 3.2}
          fill={centerDotColor}
          style={{
            filter: `drop-shadow(0 0 6px ${centerDotColor})`,
          }}
        />
        {personLocked && (
          <circle
            cx="500"
            cy="300"
            r="16"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.6"
            strokeDasharray="6 6"
          />
        )}

        {/* Hitmarker X right inside the scope */}
        {hitmarker !== 'none' && (
          <path
            d="M484 284 L494 294 M516 284 L506 294 M484 316 L494 306 M516 316 L506 306"
            stroke={
              hitmarker === 'crit'
                ? '#FFD066'
                : hitmarker === 'blocked'
                ? '#60A5FA'
                : '#EF4444'
            }
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}

        {/* Crisp glass telemetry inside lower bezel */}
        <text
          x="500"
          y="418"
          textAnchor="middle"
          fill="#E2E8F0"
          fontSize="14"
          fontFamily="monospace"
          fontWeight="700"
          opacity="0.92"
        >
          {zoom.toFixed(1)}× / {maxZoom}×
        </text>
        <text
          x="500"
          y="186"
          textAnchor="middle"
          fill={headLocked ? '#FFD066' : personLocked ? '#FCA5A5' : '#94A3B8'}
          fontSize="11"
          fontFamily="sans-serif"
          fontWeight="700"
          letterSpacing="1.6"
        >
          {headLocked
            ? 'HEADSHOT LOCK'
            : personLocked
            ? 'TARGET LOCKED'
            : weaponLabel.toUpperCase()}
        </text>
      </svg>
    </div>
  );
};

interface SideZoomSliderProps {
  zoom: number;
  minZoom?: number;
  maxZoom: number;
  scopeActive: boolean;
  onChangeZoom: (next: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
}

/**
 * Compact vertical thumb slider anchored cleanly on the right center edge.
 * Dragging UP zooms IN; dragging DOWN zooms OUT.
 * Stops pointer events so adjusting zoom never fires a weapon or pans aim.
 */
export const SideZoomSlider: React.FC<SideZoomSliderProps> = ({
  zoom,
  minZoom = 1,
  maxZoom,
  scopeActive,
  onChangeZoom,
  onDraggingChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const range = Math.max(0.1, maxZoom - minZoom);
  const ratio = Math.max(0, Math.min(1, (zoom - minZoom) / range));

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    // Top = maxZoom, Bottom = minZoom (smooth 0.05× granularity when dragging!)
    const nextRatio = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const nextZoom = Number((minZoom + nextRatio * range).toFixed(2));
    onChangeZoom(nextZoom);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingRef.current = true;
    onDraggingChange?.(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!draggingRef.current) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!draggingRef.current) return;
    draggingRef.current = false;
    onDraggingChange?.(false);
  };

  const stepZoom = (delta: number) => {
    const next = Math.max(minZoom, Math.min(maxZoom, Number((zoom + delta).toFixed(1))));
    onChangeZoom(next);
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed right-[max(0.55rem,env(safe-area-inset-right))] top-1/2 z-[35] flex w-8 -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-white/15 bg-[#0B0D16]/76 px-0.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.5)] backdrop-blur-sm sm:w-9"
    >
      {/* Compact zoom readout */}
      <span
        className={`font-mono text-[9px] font-extrabold leading-none tabular-nums ${
          zoom > 1.05 ? (scopeActive ? 'text-[#38BDF8]' : 'text-[#FFD066]') : 'text-[#CBD2E6]'
        }`}
      >
        {zoom.toFixed(1)}×
      </span>

      {/* Quick zoom-in button */}
      <button
        type="button"
        onClick={() => stepZoom(0.5)}
        aria-label="Zoom in"
        className="flex h-5 w-5 touch-manipulation items-center justify-center rounded-md bg-white/10 text-white active:scale-90 sm:h-6 sm:w-6"
      >
        <Plus className="h-3 w-3" />
      </button>

      {/* Compact vertical drag rail (slide UP = zoom in, DOWN = zoom out) */}
      <div
        ref={trackRef}
        role="slider"
        aria-label="Camera zoom slider"
        aria-valuemin={minZoom}
        aria-valuemax={maxZoom}
        aria-valuenow={Number(zoom.toFixed(1))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex h-24 w-7 cursor-ns-resize touch-none items-center justify-center sm:h-28"
      >
        {/* Background track */}
        <div className="relative h-full w-1 overflow-hidden rounded-full bg-white/18">
          {/* Active fill rising smoothly from bottom */}
          <div
            style={{ height: `${ratio * 100}%` }}
            className={`absolute inset-x-0 bottom-0 rounded-full ${
              scopeActive ? 'bg-[#38BDF8]' : 'bg-[#F5B942]'
            }`}
          />
        </div>

        {/* Fine calibration ticks */}
        {[0.25, 0.5, 0.75].map((tick) => (
          <span
            key={tick}
            style={{ bottom: `${tick * 100}%` }}
            className="pointer-events-none absolute right-0.5 h-px w-1 bg-white/30"
          />
        ))}

        {/* Slim draggable thumb centered strictly on the fill height */}
        <div
          style={{ bottom: `calc(${ratio * 100}% - 7px)` }}
          className={`pointer-events-none absolute left-1/2 flex h-3.5 w-5 -translate-x-1/2 items-center justify-center rounded-sm border shadow-sm ${
            scopeActive
              ? 'border-[#BAE6FD] bg-[#0EA5E9]'
              : 'border-[#FEF08A] bg-[#F5B942]'
          }`}
        >
          <span className="h-[1.5px] w-2.5 rounded-full bg-[#08090F]" />
        </div>
      </div>

      {/* Quick zoom-out button */}
      <button
        type="button"
        onClick={() => stepZoom(-0.5)}
        aria-label="Zoom out"
        className="flex h-5 w-5 touch-manipulation items-center justify-center rounded-md bg-white/10 text-white active:scale-90 sm:h-6 sm:w-6"
      >
        <Minus className="h-3 w-3" />
      </button>
    </div>
  );
};
