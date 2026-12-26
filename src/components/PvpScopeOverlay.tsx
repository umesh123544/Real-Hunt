import React, { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { ScopeStyle } from '../lib/pvpWeapons';

interface SniperScopeOverlayProps {
  zoom: number;
  maxZoom: number;
  personLocked: boolean;
  headLocked: boolean;
  weaponLabel: string;
  scopeStyle?: ScopeStyle;
  scopeLabel?: string;
  recoil: boolean;
  hitmarker: 'none' | 'normal' | 'crit' | 'blocked';
}

/**
 * Gun-matched tactical optic overlay rendered over the live zoomed camera feed:
 * - 'reddot' (2× M9 Pistol): slim open reflex lens with crisp dot
 * - 'holo'   (2× M870 Shotgun): wide EOTech-style holographic window with buckshot ring
 * - 'acog'   (3× MP5 / 4× AK-47 / 4× M249): mid-range chevron optic with BDC ticks
 * - 'sniper' (6× M24 / 8× AWP): heavy circular mil-dot precision sniper scope
 */
export const SniperScopeOverlay: React.FC<SniperScopeOverlayProps> = ({
  zoom,
  maxZoom,
  personLocked,
  headLocked,
  weaponLabel,
  scopeStyle = 'sniper',
  scopeLabel,
  recoil,
  hitmarker,
}) => {
  const accentColor = headLocked
    ? '#FFD066'
    : personLocked
    ? '#EF4444'
    : scopeStyle === 'acog'
    ? '#F59E0B'
    : scopeStyle === 'holo'
    ? '#FB7185'
    : scopeStyle === 'reddot'
    ? '#4ADE80'
    : '#38BDF8';

  const centerDotColor = headLocked
    ? '#FFD066'
    : personLocked
    ? '#EF4444'
    : scopeStyle === 'reddot'
    ? '#22C55E'
    : scopeStyle === 'holo'
    ? '#F43F5E'
    : scopeStyle === 'acog'
    ? '#FBBF24'
    : '#22C55E';

  const statusText = headLocked
    ? 'HEADSHOT LOCK'
    : personLocked
    ? 'TARGET LOCKED'
    : (scopeLabel ? `${weaponLabel} · ${scopeLabel}` : weaponLabel).toUpperCase();

  const statusFill = headLocked ? '#FFD066' : personLocked ? '#FCA5A5' : '#CBD5E1';

  const maskId = `opticApertureMask-${scopeStyle}`;
  const lensGradId = `opticLensEdge-${scopeStyle}`;

  const hitColor =
    hitmarker === 'crit'
      ? '#FFD066'
      : hitmarker === 'blocked'
      ? '#60A5FA'
      : '#EF4444';

  return (
    <div
      style={{
        transform: recoil ? 'scale(1.032)' : 'scale(1)',
      }}
      className="pointer-events-none absolute inset-0 z-[22] flex items-center justify-center overflow-hidden transition-transform duration-75 ease-out"
    >
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <mask id={maskId}>
            <rect width="1000" height="600" fill="white" />
            {scopeStyle === 'holo' ? (
              <rect x="260" y="112" width="480" height="376" rx="46" ry="46" fill="black" />
            ) : scopeStyle === 'reddot' ? (
              <circle cx="500" cy="300" r="218" fill="black" />
            ) : scopeStyle === 'acog' ? (
              <circle cx="500" cy="300" r="236" fill="black" />
            ) : (
              <circle cx="500" cy="300" r="245" fill="black" />
            )}
          </mask>
          <radialGradient id={lensGradId} cx="50%" cy="50%" r="50%">
            <stop offset="68%" stopColor="rgba(0,0,0,0)" />
            <stop offset="90%" stopColor="rgba(8,14,22,0.34)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.88)" />
          </radialGradient>
        </defs>

        {/* Outer optic housing blind (lighter around pistol red dot for close-range awareness) */}
        <rect
          width="1000"
          height="600"
          fill="#030407"
          fillOpacity={scopeStyle === 'reddot' ? '0.62' : scopeStyle === 'holo' ? '0.72' : scopeStyle === 'acog' ? '0.88' : '0.96'}
          mask={`url(#${maskId})`}
        />

        {/* Subtle anti-reflective glass tint & housing bezel per optic */}
        {scopeStyle === 'holo' && (
          <>
            <rect
              x="260"
              y="112"
              width="480"
              height="376"
              rx="46"
              ry="46"
              fill="rgba(56,189,248,0.04)"
              stroke={personLocked ? accentColor : 'rgba(148,163,184,0.72)'}
              strokeWidth="12"
            />
            <rect
              x="272"
              y="124"
              width="456"
              height="352"
              rx="38"
              ry="38"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.5"
            />
            {/* EOTech 65-MOA buckshot circle + 4 cardinal ticks */}
            <circle
              cx="500"
              cy="300"
              r="58"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.4"
              strokeDasharray="16 5"
              opacity="0.92"
              style={{ filter: `drop-shadow(0 0 6px ${accentColor})` }}
            />
            <line x1="500" y1="228" x2="500" y2="250" stroke={accentColor} strokeWidth="3" />
            <line x1="500" y1="350" x2="500" y2="372" stroke={accentColor} strokeWidth="3" />
            <line x1="428" y1="300" x2="450" y2="300" stroke={accentColor} strokeWidth="3" />
            <line x1="550" y1="300" x2="572" y2="300" stroke={accentColor} strokeWidth="3" />
            <text
              x="500"
              y="456"
              textAnchor="middle"
              fill="#E2E8F0"
              fontSize="13"
              fontFamily="monospace"
              fontWeight="700"
              opacity="0.92"
            >
              {zoom.toFixed(1)}× / {maxZoom}×
            </text>
            <text
              x="500"
              y="156"
              textAnchor="middle"
              fill={statusFill}
              fontSize="11"
              fontFamily="sans-serif"
              fontWeight="700"
              letterSpacing="1.5"
            >
              {statusText}
            </text>
          </>
        )}

        {scopeStyle === 'reddot' && (
          <>
            <circle cx="500" cy="300" r="218" fill={`url(#${lensGradId})`} />
            <circle
              cx="500"
              cy="300"
              r="218"
              fill="none"
              stroke={personLocked ? accentColor : 'rgba(148,163,184,0.75)'}
              strokeWidth="10"
            />
            <circle
              cx="500"
              cy="300"
              r="208"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1"
            />
            {/* Minimal open reflex stadia wings */}
            <line x1="440" y1="300" x2="478" y2="300" stroke={accentColor} strokeWidth="1.6" opacity="0.7" />
            <line x1="522" y1="300" x2="560" y2="300" stroke={accentColor} strokeWidth="1.6" opacity="0.7" />
            <line x1="500" y1="322" x2="500" y2="356" stroke={accentColor} strokeWidth="1.6" opacity="0.7" />
            <text
              x="500"
              y="476"
              textAnchor="middle"
              fill="#E2E8F0"
              fontSize="13"
              fontFamily="monospace"
              fontWeight="700"
              opacity="0.92"
            >
              {zoom.toFixed(1)}× / {maxZoom}×
            </text>
            <text
              x="500"
              y="132"
              textAnchor="middle"
              fill={statusFill}
              fontSize="11"
              fontFamily="sans-serif"
              fontWeight="700"
              letterSpacing="1.5"
            >
              {statusText}
            </text>
          </>
        )}

        {scopeStyle === 'acog' && (
          <>
            <circle cx="500" cy="300" r="236" fill={`url(#${lensGradId})`} />
            <circle
              cx="500"
              cy="300"
              r="236"
              fill="none"
              stroke={personLocked ? accentColor : 'rgba(148,163,184,0.72)'}
              strokeWidth="6"
            />
            <circle
              cx="500"
              cy="300"
              r="227"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1"
            />
            {/* Mid-range tactical horizontal bars */}
            <line x1="274" y1="300" x2="452" y2="300" stroke="#05070B" strokeWidth="3.5" />
            <line x1="548" y1="300" x2="726" y2="300" stroke="#05070B" strokeWidth="3.5" />
            <line x1="276" y1="300" x2="452" y2="300" stroke="rgba(226,232,240,0.65)" strokeWidth="1" />
            <line x1="548" y1="300" x2="724" y2="300" stroke="rgba(226,232,240,0.65)" strokeWidth="1" />
            {/* Vertical bullet-drop stadia spine (BDC) */}
            <line x1="500" y1="316" x2="500" y2="495" stroke="#05070B" strokeWidth="2.8" />
            <line x1="500" y1="316" x2="500" y2="495" stroke="rgba(226,232,240,0.72)" strokeWidth="0.9" />
            {[
              { dy: 34, w: 18, lbl: '2' },
              { dy: 68, w: 14, lbl: '3' },
              { dy: 102, w: 11, lbl: '4' },
              { dy: 136, w: 9, lbl: '5' },
            ].map((tick) => (
              <g key={tick.lbl}>
                <line
                  x1={500 - tick.w}
                  y1={300 + tick.dy}
                  x2={500 + tick.w}
                  y2={300 + tick.dy}
                  stroke="rgba(226,232,240,0.9)"
                  strokeWidth="1.4"
                />
                <text
                  x={500 + tick.w + 6}
                  y={304 + tick.dy}
                  fill="rgba(226,232,240,0.78)"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {tick.lbl}
                </text>
              </g>
            ))}
            {/* Glowing ACOG chevron apex */}
            <path
              d="M486 312 L500 296 L514 312"
              fill="none"
              stroke={centerDotColor}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: `drop-shadow(0 0 6px ${centerDotColor})` }}
            />
            <text
              x="500"
              y="490"
              textAnchor="middle"
              fill="#E2E8F0"
              fontSize="13"
              fontFamily="monospace"
              fontWeight="700"
              opacity="0.92"
            >
              {zoom.toFixed(1)}× / {maxZoom}×
            </text>
            <text
              x="500"
              y="112"
              textAnchor="middle"
              fill={statusFill}
              fontSize="11"
              fontFamily="sans-serif"
              fontWeight="700"
              letterSpacing="1.6"
            >
              {statusText}
            </text>
          </>
        )}

        {scopeStyle === 'sniper' && (
          <>
            <circle cx="500" cy="300" r="245" fill={`url(#${lensGradId})`} />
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
            <line x1="258" y1="300" x2="482" y2="300" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />
            <line x1="518" y1="300" x2="742" y2="300" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />
            <line x1="500" y1="58" x2="500" y2="282" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />
            <line x1="500" y1="318" x2="500" y2="542" stroke="rgba(15,23,42,0.92)" strokeWidth="2.2" />

            <line x1="262" y1="300" x2="486" y2="300" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />
            <line x1="514" y1="300" x2="738" y2="300" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />
            <line x1="500" y1="62" x2="500" y2="286" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />
            <line x1="500" y1="314" x2="500" y2="538" stroke="rgba(226,232,240,0.65)" strokeWidth="0.9" />

            <line x1="255" y1="300" x2="340" y2="300" stroke="#05070B" strokeWidth="6" />
            <line x1="660" y1="300" x2="745" y2="300" stroke="#05070B" strokeWidth="6" />
            <line x1="500" y1="445" x2="500" y2="545" stroke="#05070B" strokeWidth="6" />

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
              fill={statusFill}
              fontSize="11"
              fontFamily="sans-serif"
              fontWeight="700"
              letterSpacing="1.6"
            >
              {statusText}
            </text>
          </>
        )}

        {/* Crisp center aiming dot */}
        <circle
          cx="500"
          cy="300"
          r={headLocked ? 4.4 : scopeStyle === 'reddot' ? 4.2 : 3.2}
          fill={centerDotColor}
          style={{
            filter: `drop-shadow(0 0 6px ${centerDotColor})`,
          }}
        />
        {personLocked && (
          <circle
            cx="500"
            cy="300"
            r="18"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.8"
            strokeDasharray="6 6"
          />
        )}

        {/* Hitmarker X right inside the optic */}
        {hitmarker !== 'none' && (
          <path
            d="M484 284 L494 294 M516 284 L506 294 M484 316 L494 306 M516 316 L506 306"
            stroke={hitColor}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}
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
