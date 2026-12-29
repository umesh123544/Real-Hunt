import React, { useEffect, useRef } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import { PVP_WEAPONS, PvpWeaponId } from '../lib/pvpWeapons';
import { WeaponIconSvg } from './PvpWeaponGraphics';

export type ThrowableKind = 'frag' | 'smoke';

export interface ActiveThrowableFlight {
  id: number;
  kind: ThrowableKind;
  fromXPct: number;
  fromYPct: number;
  toXPct: number;
  toYPct: number;
  startedAtMs: number;
  durationMs: number;
  fuseEndMs?: number;
  worldAnchored?: boolean;
  bounceXPct?: number;
  bounceYPct?: number;
  bounceFrac?: number;
  fromScale?: number;
  toScale?: number;
  arcPeakPct?: number;
}

export interface ActiveFragExplosion {
  id: number;
  xPct: number;
  yPct: number;
  startedAtMs: number;
  worldAnchored?: boolean;
  depthScale?: number;
}

export interface ActiveSmokeCloud {
  id: number;
  xPct: number;
  yPct: number;
  radiusPct: number;
  startedAtMs: number;
  endsAtMs: number;
  worldAnchored?: boolean;
  depthScale?: number;
}

export function projectWorldPctToScreenPct(
  worldXPct: number,
  worldYPct: number,
  vw: number,
  vh: number,
  digitalScale: number,
  panX: number,
  panY: number
): { xPct: number; yPct: number } {
  const safeVw = Math.max(1, vw);
  const safeVh = Math.max(1, vh);
  const wx = (worldXPct / 100) * safeVw;
  const wy = (worldYPct / 100) * safeVh;
  const sx = (wx - safeVw / 2) * digitalScale + safeVw / 2 + panX;
  const sy = (wy - safeVh / 2) * digitalScale + safeVh / 2 + panY;
  return { xPct: (sx / safeVw) * 100, yPct: (sy / safeVh) * 100 };
}

export interface ThrowAimPreview {
  id: number;
  kind: ThrowableKind;
  fromXPct: number;
  fromYPct: number;
  toXPct: number;
  toYPct: number;
  worldAnchored?: boolean;
  arcPeakPct?: number;
  depthScale?: number;
}

export const SMOKE_CLOUD_DURATION_MS = 8600;
export const FRAG_FLIGHT_MS = 640;
export const FRAG_FUSE_MS = 480;
export const SMOKE_FLIGHT_MS = 760;
export const THROW_RELEASE_MS = 620;
export const THROW_TOTAL_MS = 1280;
export const THROW_COOLDOWN_MS = 1800;

const EMBER_SPECS: Array<{ deg: number; dist: number; len: number; color: string; delay: number }> = Array.from(
  { length: 20 },
  (_, i) => ({
    deg: (i * 360) / 20 + ((i % 3) - 1) * 5,
    dist: 88 + (i % 4) * 32,
    len: 14 + (i % 3) * 8,
    color: i % 4 === 0 ? '#FEF9C3' : i % 3 === 0 ? '#FDBA74' : i % 2 === 0 ? '#F97316' : '#EF4444',
    delay: (i % 4) * 24,
  })
);

const DEBRIS_SPECS: Array<{ x: number; y: number; size: number; rot: number; color: string; delay: number }> = [
  { x: -115, y: -96, size: 10, rot: 22, color: '#292524', delay: 0 },
  { x: 108, y: -112, size: 11, rot: -18, color: '#1c1917', delay: 20 },
  { x: -64, y: -138, size: 8, rot: 45, color: '#44403c', delay: 10 },
  { x: 58, y: -146, size: 9, rot: -36, color: '#292524', delay: 30 },
  { x: -138, y: -48, size: 9, rot: 62, color: '#3f3f46', delay: 15 },
  { x: 132, y: -56, size: 8, rot: -52, color: '#1f2937', delay: 25 },
  { x: -24, y: -162, size: 7, rot: 14, color: '#57534e', delay: 5 },
  { x: 28, y: -124, size: 10, rot: -68, color: '#292524', delay: 35 },
  { x: -88, y: -72, size: 7, rot: 30, color: '#52525b', delay: 40 },
  { x: 84, y: -82, size: 8, rot: -25, color: '#3f3f46', delay: 18 },
];

const FUSE_SPARK_SPECS = [
  { x: 16, y: -26, delay: 0 },
  { x: -18, y: -22, delay: 80 },
  { x: 8, y: -32, delay: 160 },
  { x: -10, y: -28, delay: 240 },
];

const FIREBALL_LOBES = [
  { dx: 0, dy: 0, w: 186, h: 196, delay: 0 },
  { dx: -46, dy: -16, w: 138, h: 148, delay: 45 },
  { dx: 48, dy: -12, w: 144, h: 152, delay: 65 },
  { dx: -18, dy: -56, w: 128, h: 140, delay: 95 },
  { dx: 24, dy: -48, w: 124, h: 136, delay: 120 },
];

// Three volumetric lighting strata for PUBG-style tactical smoke: shadow base, dense mid-body, sunlit crests
const SMOKE_PUFFS: Array<{
  dx: number;
  dy: number;
  size: number;
  driftX: number;
  driftY: number;
  rot: number;
  tone: string;
  edge: string;
  delayMs: number;
}> = [
  // Deep grounded underside shadow clouds
  { dx: -56, dy: 44, size: 195, driftX: -20, driftY: -6, rot: -14, tone: 'rgba(100,116,139,0.86)', edge: 'rgba(51,65,85,0)', delayMs: 60 },
  { dx: 58, dy: 46, size: 198, driftX: 22, driftY: -8, rot: 16, tone: 'rgba(100,116,139,0.84)', edge: 'rgba(51,65,85,0)', delayMs: 90 },
  { dx: 0, dy: 52, size: 225, driftX: 2, driftY: -5, rot: 8, tone: 'rgba(82,96,115,0.88)', edge: 'rgba(30,41,59,0)', delayMs: 40 },
  { dx: -102, dy: 28, size: 168, driftX: -34, driftY: -10, rot: -20, tone: 'rgba(116,129,148,0.8)', edge: 'rgba(71,85,105,0)', delayMs: 240 },
  { dx: 102, dy: 24, size: 170, driftX: 36, driftY: -10, rot: 22, tone: 'rgba(116,129,148,0.8)', edge: 'rgba(71,85,105,0)', delayMs: 270 },
  // Thick opaque mid-body vapor wall
  { dx: 0, dy: 2, size: 242, driftX: 0, driftY: -12, rot: 12, tone: 'rgba(216,223,234,0.96)', edge: 'rgba(148,163,184,0)', delayMs: 0 },
  { dx: -74, dy: 10, size: 205, driftX: -26, driftY: -16, rot: -18, tone: 'rgba(196,207,221,0.92)', edge: 'rgba(130,145,166,0)', delayMs: 110 },
  { dx: 74, dy: 8, size: 205, driftX: 28, driftY: -15, rot: 18, tone: 'rgba(206,216,228,0.92)', edge: 'rgba(130,145,166,0)', delayMs: 150 },
  { dx: -116, dy: -16, size: 166, driftX: -38, driftY: -14, rot: -24, tone: 'rgba(182,193,208,0.86)', edge: 'rgba(120,134,154,0)', delayMs: 320 },
  { dx: 116, dy: -18, size: 168, driftX: 40, driftY: -14, rot: 24, tone: 'rgba(188,199,214,0.86)', edge: 'rgba(120,134,154,0)', delayMs: 360 },
  { dx: -38, dy: -22, size: 196, driftX: -18, driftY: -22, rot: -12, tone: 'rgba(226,232,240,0.92)', edge: 'rgba(160,174,192,0)', delayMs: 180 },
  { dx: 42, dy: -20, size: 192, driftX: 20, driftY: -24, rot: 14, tone: 'rgba(220,228,238,0.9)', edge: 'rgba(160,174,192,0)', delayMs: 210 },
  // Sunlit bright rolling upper crests
  { dx: -44, dy: -58, size: 184, driftX: -16, driftY: -28, rot: -16, tone: 'rgba(241,245,249,0.9)', edge: 'rgba(203,213,225,0)', delayMs: 230 },
  { dx: 44, dy: -54, size: 178, driftX: 18, driftY: -28, rot: 16, tone: 'rgba(248,250,252,0.88)', edge: 'rgba(203,213,225,0)', delayMs: 290 },
  { dx: 0, dy: -74, size: 172, driftX: -4, driftY: -34, rot: 10, tone: 'rgba(255,255,255,0.86)', edge: 'rgba(203,213,225,0)', delayMs: 340 },
];

const M67FragSvg: React.FC<{ className?: string; spoonAttached?: boolean; blinkHot?: boolean }> = ({
  className = 'h-7 w-7',
  spoonAttached = false,
  blinkHot = false,
}) => (
  <svg viewBox="0 0 36 40" className={className} fill="none">
    <defs>
      <radialGradient id="m67Body" cx="36%" cy="32%" r="68%">
        <stop offset="0%" stopColor="#8fa06b" />
        <stop offset="45%" stopColor="#4f613b" />
        <stop offset="82%" stopColor="#2c3621" />
        <stop offset="100%" stopColor="#161c10" />
      </radialGradient>
      <linearGradient id="m67Steel" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#64748b" />
        <stop offset="45%" stopColor="#e2e8f0" />
        <stop offset="100%" stopColor="#334155" />
      </linearGradient>
    </defs>
    {/* Ground shadow when landed */}
    {!spoonAttached && <ellipse cx="18" cy="36.5" rx="9" ry="2.2" fill="rgba(0,0,0,0.45)" />}
    {/* M213 metallic striker head & collar */}
    <rect x="13" y="4" width="10" height="5.5" rx="1.4" fill="url(#m67Steel)" stroke="#1e293b" strokeWidth="1" />
    <rect x="14.5" y="9" width="7" height="3.2" fill="#475569" stroke="#1e293b" strokeWidth="0.9" />
    {/* Safety lever spoon (curved side handle) */}
    <path
      d={spoonAttached ? 'M22 6.5 L27 9 L28.5 22 L26.5 26' : 'M22 7 L26.5 9.5 L28 15'}
      stroke="url(#m67Steel)"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Pull-ring cotter pin on unused grenade */}
    {spoonAttached && (
      <>
        <circle cx="10.5" cy="7.5" r="3.4" stroke="#e2e8f0" strokeWidth="1.5" fill="none" />
        <line x1="13" y1="7.5" x2="14.8" y2="7.5" stroke="#cbd5e1" strokeWidth="1.2" />
      </>
    )}
    {/* Cast-iron olive body */}
    <ellipse cx="18" cy="23.5" rx="11.5" ry="12.2" fill="url(#m67Body)" stroke="#141a0e" strokeWidth="1.4" />
    {/* Molded horizontal equator seam & HE warning stripe */}
    <path d="M6.8 23.2 Q18 26.2 29.2 23.2" stroke="#1a2212" strokeWidth="1.8" fill="none" />
    <path d="M7.2 20.6 Q18 23.6 28.8 20.6" stroke="#eab308" strokeWidth="2.2" fill="none" />
    {/* Subtle fragmentation dimple grid */}
    <path d="M9.5 16.8 Q18 19.2 26.5 16.8" stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" fill="none" />
    <path d="M9.5 29.4 Q18 32 26.5 29.4" stroke="rgba(0,0,0,0.34)" strokeWidth="1" fill="none" />
    {/* Specular metal highlight arc */}
    <path d="M11.5 16.2 Q13.8 13.8 16.8 13.4" stroke="rgba(255,255,255,0.45)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    {/* Armed fuse LED glow when live on ground */}
    {!spoonAttached && (
      <circle
        cx="18"
        cy="12.4"
        r={blinkHot ? 3.2 : 2.3}
        fill={blinkHot ? '#ef4444' : '#f59e0b'}
        opacity="0.95"
      />
    )}
  </svg>
);

const M18SmokeSvg: React.FC<{ className?: string; ringAttached?: boolean; activeGlow?: boolean }> = ({
  className = 'h-7 w-7',
  ringAttached = false,
  activeGlow = false,
}) => (
  <svg viewBox="0 0 36 42" className={className} fill="none">
    <defs>
      <linearGradient id="m18Can" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="28%" stopColor="#94a3b8" />
        <stop offset="56%" stopColor="#64748b" />
        <stop offset="100%" stopColor="#1e293b" />
      </linearGradient>
      <linearGradient id="m18Band" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#cbd5e1" />
        <stop offset="40%" stopColor="#f8fafc" />
        <stop offset="100%" stopColor="#64748b" />
      </linearGradient>
    </defs>
    {/* Ground shadow */}
    {activeGlow && <ellipse cx="18" cy="39" rx="11" ry="2.4" fill="rgba(0,0,0,0.48)" />}
    {/* Top cap + gas emission nozzle vents */}
    <rect x="11" y="3.5" width="14" height="5" rx="1.4" fill="url(#m18Can)" stroke="#0f172a" strokeWidth="1" />
    <circle cx="14.5" cy="6" r="1.2" fill={activeGlow ? '#fb923c' : '#0f172a'} />
    <circle cx="21.5" cy="6" r="1.2" fill={activeGlow ? '#fb923c' : '#0f172a'} />
    {/* Safety lever spoon */}
    <path
      d={ringAttached ? 'M25 6 L29 8.5 L29.5 23' : 'M25 6.5 L28 9 L28.5 14'}
      stroke="#cbd5e1"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    {/* Pull ring */}
    {ringAttached && (
      <circle cx="8.2" cy="6.6" r="3" stroke="#e2e8f0" strokeWidth="1.4" fill="none" />
    )}
    {/* Pressurized steel canister body */}
    <rect x="8.5" y="8.5" width="19" height="29" rx="3.2" fill="url(#m18Can)" stroke="#0f172a" strokeWidth="1.3" />
    {/* Stamped crimp rings */}
    <line x1="8.5" y1="12.2" x2="27.5" y2="12.2" stroke="rgba(15,23,42,0.75)" strokeWidth="1.4" />
    <line x1="8.5" y1="33.8" x2="27.5" y2="33.8" stroke="rgba(15,23,42,0.75)" strokeWidth="1.4" />
    {/* Thick white tactical smoke identification band */}
    <rect x="9.1" y="16" width="17.8" height="9" fill="url(#m18Band)" />
    {/* Stencil bars on band */}
    <rect x="11.5" y="18.2" width="8.5" height="1.4" rx="0.6" fill="#334155" opacity="0.82" />
    <rect x="11.5" y="21" width="12.5" height="1.2" rx="0.5" fill="#475569" opacity="0.72" />
    {/* Cyan lower identifier stripe */}
    <rect x="9.1" y="28.4" width="17.8" height="3.2" fill="#38bdf8" opacity="0.92" />
    {/* Brushed vertical highlight */}
    <rect x="12" y="9.5" width="2.2" height="26.5" rx="1" fill="rgba(255,255,255,0.28)" />
    {/* Hot chemical ignition glow when venting */}
    {activeGlow && (
      <ellipse cx="18" cy="8.5" rx="6.5" ry="2.2" fill="rgba(251,146,60,0.85)" />
    )}
  </svg>
);

const RealFireFlamesSvg: React.FC<{ id: string; className?: string; style?: React.CSSProperties }> = ({
  id,
  className = '',
  style,
}) => (
  <svg viewBox="0 0 220 200" style={style} className={className} fill="none">
    <defs>
      <linearGradient id={`flOuter_${id}`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor="#991b1b" stopOpacity="0.96" />
        <stop offset="48%" stopColor="#ea580c" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`flMid_${id}`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor="#f97316" stopOpacity="0.98" />
        <stop offset="56%" stopColor="#facc15" stopOpacity="0.94" />
        <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`flCore_${id}`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
        <stop offset="65%" stopColor="#fef08a" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
      </linearGradient>
    </defs>
    {/* Outer jagged roaring crimson/orange flame tongues */}
    <path
      d="M28 188 C18 148 44 128 38 92 C58 106 60 128 66 94 C78 60 88 42 84 18 C104 42 110 74 118 46 C126 24 134 10 144 42 C152 68 158 84 166 56 C178 86 168 118 186 98 C196 128 188 158 194 188 Z"
      fill={`url(#flOuter_${id})`}
    />
    {/* Mid-layer fierce orange-yellow licking flames */}
    <path
      d="M46 188 C42 152 64 134 62 104 C76 116 82 132 88 86 C96 58 104 38 112 68 C118 88 124 94 130 62 C142 86 140 124 156 106 C168 134 164 162 174 188 Z"
      fill={`url(#flMid_${id})`}
    />
    {/* Incandescent white-hot inner fire core */}
    <path
      d="M72 188 C72 162 86 146 88 120 C98 134 106 102 112 88 C118 110 122 134 132 118 C142 142 142 164 148 188 Z"
      fill={`url(#flCore_${id})`}
    />
  </svg>
);

const CRACKLE_SPARKS = [
  { x: -34, y: -112, d: 0 },
  { x: 28, y: -134, d: 180 },
  { x: -12, y: -148, d: 340 },
  { x: 42, y: -96, d: 510 },
  { x: -46, y: -88, d: 680 },
  { x: 8, y: -122, d: 840 },
];

export const ThrowablesVfxLayer: React.FC<{
  flights: ActiveThrowableFlight[];
  explosions: ActiveFragExplosion[];
  smokes: ActiveSmokeCloud[];
  throwPreview?: ThrowAimPreview | null;
  throwPreviewRef?: React.MutableRefObject<ThrowAimPreview | null>;
  panRef?: React.MutableRefObject<{ x: number; y: number }>;
  digitalScaleRef?: React.MutableRefObject<number>;
}> = ({
  flights,
  explosions,
  smokes,
  throwPreview = null,
  throwPreviewRef,
  panRef,
  digitalScaleRef,
}) => {
  const flightWrapRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const shadowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const fuseRingRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const flightSpinRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const flightFuseRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const expRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const smokeRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const previewPathRef = useRef<SVGPathElement | null>(null);
  const previewRingRef = useRef<HTMLDivElement | null>(null);

  const getProj = (
    worldXPct: number,
    worldYPct: number,
    anchored: boolean | undefined,
    vw: number,
    vh: number
  ) => {
    if (!anchored || !panRef || !digitalScaleRef) {
      return { xPct: worldXPct, yPct: worldYPct, zoom: 1 };
    }
    const p = projectWorldPctToScreenPct(
      worldXPct,
      worldYPct,
      vw,
      vh,
      digitalScaleRef.current,
      panRef.current.x,
      panRef.current.y
    );
    return { xPct: p.xPct, yPct: p.yPct, zoom: digitalScaleRef.current };
  };

  useEffect(() => {
    const hasAny =
      flights.length > 0 || explosions.length > 0 || smokes.length > 0 || Boolean(throwPreview);
    if (!hasAny) return;
    let raf = 0;

    const updateFrame = () => {
      const now = Date.now();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);

      const curPreview = throwPreviewRef?.current ?? throwPreview;
      if (curPreview) {
        const endP = getProj(curPreview.toXPct, curPreview.toYPct, curPreview.worldAnchored, vw, vh);
        const sx = (curPreview.fromXPct / 100) * vw;
        const sy = (curPreview.fromYPct / 100) * vh;
        const ex = (endP.xPct / 100) * vw;
        const ey = (endP.yPct / 100) * vh;
        const peakPx = ((curPreview.arcPeakPct ?? 24) / 100) * vh;
        const cx = (sx + ex) * 0.5;
        const cy = Math.min(sy, ey) - peakPx * 1.45;
        if (previewPathRef.current) {
          previewPathRef.current.setAttribute(
            'd',
            `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
          );
        }
        if (previewRingRef.current) {
          const sc = (curPreview.depthScale ?? 0.8) * (curPreview.worldAnchored ? endP.zoom : 1);
          previewRingRef.current.style.left = `${endP.xPct}%`;
          previewRingRef.current.style.top = `${endP.yPct}%`;
          previewRingRef.current.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
        }
      }

      for (const s of smokes) {
        const el = smokeRefs.current.get(s.id);
        if (!el) continue;
        const p = getProj(s.xPct, s.yPct, s.worldAnchored, vw, vh);
        const sc = (s.depthScale ?? 1) * (s.worldAnchored ? p.zoom : 1);
        el.style.left = `${p.xPct}%`;
        el.style.top = `${p.yPct}%`;
        el.style.transform = `scale(${sc.toFixed(3)})`;
      }

      for (const ex of explosions) {
        const el = expRefs.current.get(ex.id);
        if (!el) continue;
        const p = getProj(ex.xPct, ex.yPct, ex.worldAnchored, vw, vh);
        const sc = (ex.depthScale ?? 1) * (ex.worldAnchored ? p.zoom : 1);
        el.style.left = `${p.xPct}%`;
        el.style.top = `${p.yPct}%`;
        el.style.transform = `scale(${sc.toFixed(3)})`;
      }

      for (const f of flights) {
        const wrap = flightWrapRefs.current.get(f.id);
        const shd = shadowRefs.current.get(f.id);
        const spinEl = flightSpinRefs.current.get(f.id);
        const fuseEl = flightFuseRefs.current.get(f.id);
        const rawT = Math.max(0, Math.min(1, (now - f.startedAtMs) / Math.max(1, f.durationMs)));
        const bFrac = f.bounceFrac ?? (f.worldAnchored ? 0.74 : 1);
        const bX = f.bounceXPct ?? f.toXPct;
        const bY = f.bounceYPct ?? f.toYPct;
        const startS = f.fromScale ?? 1;
        const endS = f.toScale ?? 1;
        const peak = f.arcPeakPct ?? (f.kind === 'smoke' ? 25 : 21);

        const endProj = getProj(f.toXPct, f.toYPct, f.worldAnchored, vw, vh);
        const bounceProj = getProj(bX, bY, f.worldAnchored, vw, vh);
        const startProj = { xPct: f.fromXPct, yPct: f.fromYPct };

        let curX = endProj.xPct;
        let curY = endProj.yPct;
        let groundX = endProj.xPct;
        let groundY = endProj.yPct;
        let liftPct = 0;
        let curScale = endS * (f.worldAnchored ? endProj.zoom : 1);

        if (rawT < bFrac) {
          const u = rawT / Math.max(0.01, bFrac);
          groundX = startProj.xPct + (bounceProj.xPct - startProj.xPct) * u;
          groundY = startProj.yPct + (bounceProj.yPct - startProj.yPct) * u;
          liftPct = Math.sin(u * Math.PI) * peak;
          curX = groundX;
          curY = groundY - liftPct;
          const easeS = startS + (endS - startS) * (u * 0.7 + u * u * 0.3);
          curScale = easeS * (f.worldAnchored ? 1 + (bounceProj.zoom - 1) * u : 1);
        } else if (rawT < 1 && bFrac < 1) {
          const v = (rawT - bFrac) / Math.max(0.01, 1 - bFrac);
          groundX = bounceProj.xPct + (endProj.xPct - bounceProj.xPct) * v;
          groundY = bounceProj.yPct + (endProj.yPct - bounceProj.yPct) * v;
          // Crisp secondary ground bounce + tiny roll to final resting spot
          liftPct = Math.sin(v * Math.PI) * Math.max(2.2, peak * 0.17);
          curX = groundX;
          curY = groundY - liftPct;
          curScale = endS * (f.worldAnchored ? endProj.zoom : 1);
        }

        if (wrap) {
          wrap.style.left = `${curX}%`;
          wrap.style.top = `${curY}%`;
          wrap.style.transform = `translate(-50%, -50%) scale(${curScale.toFixed(3)})`;
        }

        if (shd) {
          const heightFactor = Math.max(0, Math.min(1, liftPct / Math.max(1, peak)));
          const shdScale = (0.45 + (1 - heightFactor) * 0.55) * endS * (f.worldAnchored ? endProj.zoom : 1);
          const shdOpacity = rawT >= 1 ? 0.55 : 0.16 + (1 - heightFactor) * 0.42;
          shd.style.left = `${groundX}%`;
          shd.style.top = `${groundY + 1.2}%`;
          shd.style.opacity = shdOpacity.toFixed(2);
          shd.style.transform = `translate(-50%, -50%) scale(${shdScale.toFixed(3)})`;
        }

        const waitingFuse = rawT >= 1 && f.kind === 'frag';
        if (spinEl) spinEl.style.display = waitingFuse ? 'none' : 'block';
        if (fuseEl) fuseEl.style.display = waitingFuse ? 'flex' : 'none';
        if (waitingFuse && f.fuseEndMs) {
          const ring = fuseRingRefs.current.get(f.id);
          if (ring) {
            const hot = f.fuseEndMs - now < 230;
            ring.style.borderColor = hot ? '#EF4444' : '#F59E0B';
            ring.style.backgroundColor = hot ? 'rgba(239,68,68,0.4)' : 'rgba(245,158,11,0.22)';
          }
        }
      }

      raf = window.requestAnimationFrame(updateFrame);
    };

    updateFrame();
    return () => window.cancelAnimationFrame(raf);
  }, [flights, explosions, smokes, throwPreview, panRef, digitalScaleRef]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[29] overflow-hidden">
      {/* Curved throw aim trajectory arc & ground landing ring shown while throwing hand aims */}
      {throwPreview && (
        <>
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <path
              ref={previewPathRef}
              fill="none"
              stroke={throwPreview.kind === 'frag' ? 'rgba(251,146,60,0.85)' : 'rgba(226,232,240,0.82)'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="6 8"
            />
          </svg>
          <div
            ref={previewRingRef}
            style={{
              left: `${throwPreview.toXPct}%`,
              top: `${throwPreview.toYPct}%`,
              width: throwPreview.kind === 'frag' ? '68px' : '84px',
              height: throwPreview.kind === 'frag' ? '26px' : '32px',
              transform: `translate(-50%, -50%) scale(${throwPreview.depthScale ?? 0.8})`,
              borderColor: throwPreview.kind === 'frag' ? 'rgba(249,115,22,0.9)' : 'rgba(226,232,240,0.88)',
              backgroundColor:
                throwPreview.kind === 'frag' ? 'rgba(249,115,22,0.18)' : 'rgba(226,232,240,0.14)',
              boxShadow:
                throwPreview.kind === 'frag'
                  ? '0 0 18px rgba(249,115,22,0.55)'
                  : '0 0 18px rgba(226,232,240,0.45)',
            }}
            className="pointer-events-none absolute rounded-full border-2"
          />
        </>
      )}

      {/* Dense volumetric PUBG-style billowing tactical smoke clouds anchored directly to canister landing spot */}
      {smokes.map((s) => (
        <div
          key={`smk_${s.id}`}
          ref={(el) => {
            if (el) smokeRefs.current.set(s.id, el);
            else smokeRefs.current.delete(s.id);
          }}
          style={{
            left: `${s.xPct}%`,
            top: `${s.yPct}%`,
            transformOrigin: '0 0',
            transform: `scale(${s.depthScale ?? 1})`,
          }}
          className="pointer-events-none absolute"
        >
          {/* Ground shadow under canister + lower haze sitting flat on zombie lane */}
          <div
            style={{
              left: '0px',
              top: '2px',
              width: '188px',
              height: '44px',
              transform: 'translate(-50%, -50%)',
              background:
                'radial-gradient(ellipse at center, rgba(15,23,42,0.5) 0%, rgba(15,23,42,0.22) 56%, rgba(15,23,42,0) 100%)',
            }}
            className="absolute rounded-full"
          />

          {/* Wide soft atmospheric occlusion base centered above ground contact (0, 0) */}
          <div
            style={{
              left: '0px',
              top: '-58px',
              width: '340px',
              height: '248px',
              background:
                'radial-gradient(ellipse at 50% 56%, rgba(203,213,225,0.96) 0%, rgba(160,174,192,0.84) 40%, rgba(100,116,139,0.48) 70%, rgba(71,85,105,0) 100%)',
            }}
            className="animate-smoke-billow absolute rounded-full will-change-transform"
          />

          {/* Three-strata volumetric cloud puffs billowing up & outward from canister */}
          {SMOKE_PUFFS.map((p, idx) => (
            <div
              key={idx}
              style={
                {
                  left: `${p.dx}px`,
                  top: `${p.dy - 58}px`,
                  width: `${p.size}px`,
                  height: `${p.size * 0.84}px`,
                  background: `radial-gradient(circle at 46% 38%, ${p.tone} 0%, ${p.tone.replace(/0\.\d+\)$/, '0.58)')} 48%, ${p.edge} 78%)`,
                  animationDelay: `${p.delayMs}ms`,
                  '--drift-x': `${p.driftX}px`,
                  '--drift-y': `${p.driftY}px`,
                  '--drift-rot': `${p.rot}deg`,
                } as React.CSSProperties
              }
              className="animate-smoke-drift absolute rounded-full will-change-transform"
            />
          ))}

          {/* Counter-rotating dual organic turbulent SVG gas vapor vortices */}
          <svg
            viewBox="0 0 260 220"
            style={{ width: '295px', height: '250px', left: '0px', top: '-68px' }}
            className="animate-smoke-swirl absolute will-change-transform"
          >
            <defs>
              <radialGradient id={`smkWispA_${s.id}`} cx="50%" cy="46%" r="54%">
                <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.68" />
                <stop offset="55%" stopColor="#cbd5e1" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#64748b" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M62 128 C34 94 74 52 118 64 C138 30 198 38 198 82 C236 96 226 154 184 156 C166 190 106 190 88 158 C56 164 46 144 62 128 Z"
              fill={`url(#smkWispA_${s.id})`}
            />
          </svg>
          <svg
            viewBox="0 0 260 220"
            style={{ width: '260px', height: '220px', left: '6px', top: '-48px' }}
            className="animate-smoke-swirl-rev absolute will-change-transform"
          >
            <defs>
              <radialGradient id={`smkWispB_${s.id}`} cx="48%" cy="48%" r="52%">
                <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.64" />
                <stop offset="52%" stopColor="#94a3b8" stopOpacity="0.36" />
                <stop offset="100%" stopColor="#475569" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M52 118 C28 80 78 44 128 54 C156 26 208 48 206 94 C232 124 202 172 162 168 C132 194 78 184 64 150 C36 146 34 130 52 118 Z"
              fill={`url(#smkWispB_${s.id})`}
            />
          </svg>

          {/* Rhythmic surging pressurized chemical mist cloud above venting canister */}
          <div
            style={{
              left: '0px',
              top: '-30px',
              width: '180px',
              height: '125px',
              background:
                'radial-gradient(ellipse at 50% 68%, rgba(255,255,255,0.88) 0%, rgba(226,232,240,0.62) 44%, rgba(148,163,184,0) 78%)',
            }}
            className="animate-smoke-surge absolute rounded-full will-change-transform"
          />

          {/* Active venting M18 canister lying precisely at landing ground spot (0, 0) */}
          <div
            style={{ left: '0px', top: '-4px', transform: 'translate(-50%, -50%) rotate(-74deg)' }}
            className="absolute"
          >
            <M18SmokeSvg className="h-9 w-8 drop-shadow-[0_3px_8px_rgba(0,0,0,0.85)]" activeGlow />
          </div>

          {/* Left & right pressurized chemical nozzle plumes blasting out from canister */}
          {[-1, 1].map((dir) => (
            <React.Fragment key={dir}>
              {[0, 320, 640].map((dly) => (
                <div
                  key={`${dir}_${dly}`}
                  style={
                    {
                      left: `${dir * 12}px`,
                      top: '-10px',
                      width: '44px',
                      height: '32px',
                      background:
                        'radial-gradient(circle, rgba(248,250,252,0.92) 0%, rgba(203,213,225,0.68) 46%, rgba(148,163,184,0) 78%)',
                      animationDelay: `${dly}ms`,
                      '--jet-ox': `${dir * 2}px`,
                      '--jet-tx': `${dir * (76 + dly * 0.04)}px`,
                      '--jet-ty': `${-26 - (dly % 3) * 14}px`,
                    } as React.CSSProperties
                  }
                  className="animate-smoke-jet absolute rounded-full will-change-transform"
                />
              ))}
            </React.Fragment>
          ))}

          {/* Rising hot chemical embers / vapor motes near canister */}
          {[-26, -10, 8, 24, 0].map((mx, i) => (
            <span
              key={i}
              style={
                {
                  left: `${mx * 0.4}px`,
                  top: '-10px',
                  width: i % 2 === 0 ? '5px' : '4px',
                  height: i % 2 === 0 ? '5px' : '4px',
                  backgroundColor: i === 2 ? '#fdba74' : '#f1f5f9',
                  animationDelay: `${i * 420}ms`,
                  '--mote-x': `${mx}px`,
                  '--mote-y': `${-78 - i * 16}px`,
                } as React.CSSProperties
              }
              className="animate-smoke-mote absolute rounded-full opacity-80"
            />
          ))}
        </div>
      ))}

      {/* M67 Frag Grenade fiery detonation & lingering ground fire anchored EXACTLY on bomb landing spot (0, 0) */}
      {explosions.map((ex) => (
        <div
          key={`exp_${ex.id}`}
          ref={(el) => {
            if (el) expRefs.current.set(ex.id, el);
            else expRefs.current.delete(ex.id);
          }}
          style={{
            left: `${ex.xPct}%`,
            top: `${ex.yPct}%`,
            transformOrigin: '0 0',
            transform: `scale(${ex.depthScale ?? 1})`,
          }}
          className="pointer-events-none absolute"
        >
          {/* 0) Warm ambient firelight glow centered directly on impact point */}
          <div
            style={{
              left: '0px',
              top: '-18px',
              width: '320px',
              height: '220px',
              background:
                'radial-gradient(ellipse at center, rgba(251,146,60,0.62) 0%, rgba(234,88,12,0.34) 44%, rgba(185,28,28,0) 78%)',
            }}
            className="animate-frag-light-wash absolute rounded-full will-change-transform"
          />

          {/* 1) Ground scorched charred crater decal dead-center on bomb landing spot (0, 0) */}
          <div
            style={{
              left: '0px',
              top: '0px',
              width: '225px',
              height: '86px',
              background:
                'radial-gradient(ellipse at center, rgba(12,10,9,0.95) 0%, rgba(28,25,23,0.78) 42%, rgba(68,64,60,0.38) 68%, rgba(0,0,0,0) 100%)',
            }}
            className="animate-frag-crater absolute rounded-full will-change-transform"
          />

          {/* 2) Rolling dark charcoal soot mushroom plume rising straight from (0, 0) */}
          <svg
            viewBox="0 0 240 240"
            style={{ width: '256px', height: '256px', left: '0px', top: '-26px' }}
            className="animate-frag-soot-plume absolute will-change-transform"
          >
            <defs>
              <radialGradient id={`sootGrad_${ex.id}`} cx="50%" cy="60%" r="54%">
                <stop offset="0%" stopColor="#44403c" stopOpacity="0.94" />
                <stop offset="48%" stopColor="#1c1917" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#0c0a09" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M52 146 C20 112 52 62 96 70 C114 28 174 34 180 78 C222 86 226 144 186 156 C172 192 92 196 70 162 C56 164 48 156 52 146 Z"
              fill={`url(#sootGrad_${ex.id})`}
            />
          </svg>

          {/* 3) Multi-lobe turbulent fiery explosion core erupting upward from (0, 0) */}
          {FIREBALL_LOBES.map((fb, idx) => (
            <div
              key={idx}
              style={{
                left: `${fb.dx}px`,
                top: `${fb.dy - 14}px`,
                width: `${fb.w}px`,
                height: `${fb.h}px`,
                animationDelay: `${fb.delay}ms`,
                background:
                  idx === 0
                    ? 'radial-gradient(circle at 50% 62%, rgba(255,254,235,1) 0%, rgba(253,224,71,0.98) 22%, rgba(249,115,22,0.94) 46%, rgba(185,28,28,0.8) 68%, rgba(28,25,23,0) 92%)'
                    : 'radial-gradient(circle at 50% 56%, rgba(254,240,138,0.92) 0%, rgba(249,115,22,0.88) 38%, rgba(153,27,27,0.72) 66%, rgba(28,25,23,0) 92%)',
              }}
              className="animate-frag-fireball absolute rounded-full will-change-transform"
            />
          ))}

          {/* 3b) Erupting real jagged licking flame tongues growing directly up from bomb spot (0, 0) */}
          <RealFireFlamesSvg
            id={`erupt_${ex.id}`}
            style={{ width: '210px', height: '195px', left: '0px', top: '8px' }}
            className="animate-frag-flame-erupt absolute will-change-transform"
          />

          {/* 3c) Lingering burning ground fire clusters rooted directly inside scorched crater at (0, 0) */}
          <RealFireFlamesSvg
            id={`gndC_${ex.id}`}
            style={{ width: '132px', height: '112px', left: '0px', top: '6px' }}
            className="animate-frag-ground-fire absolute will-change-transform"
          />
          <RealFireFlamesSvg
            id={`gndL_${ex.id}`}
            style={{ width: '82px', height: '72px', left: '-46px', top: '8px', animationDelay: '90ms' }}
            className="animate-frag-ground-fire absolute will-change-transform"
          />
          <RealFireFlamesSvg
            id={`gndR_${ex.id}`}
            style={{ width: '86px', height: '74px', left: '44px', top: '6px', animationDelay: '140ms' }}
            className="animate-frag-ground-fire absolute will-change-transform"
          />

          {/* 3d) Rising bright crackling sparks drifting up from ground flames */}
          {CRACKLE_SPARKS.map((sp, i) => (
            <span
              key={`cs_${i}`}
              style={
                {
                  left: `${sp.x * 0.45}px`,
                  top: '0px',
                  width: i % 2 === 0 ? '4px' : '3px',
                  height: i % 2 === 0 ? '4px' : '3px',
                  backgroundColor: i % 2 === 0 ? '#fef08a' : '#fb923c',
                  boxShadow: '0 0 8px #f97316',
                  animationDelay: `${sp.d}ms`,
                  '--cspark-x': `${sp.x}px`,
                  '--cspark-y': `${sp.y}px`,
                } as React.CSSProperties
              }
              className="animate-frag-crackle-spark absolute rounded-full will-change-transform"
            />
          ))}

          {/* 4) Blinding white-hot star detonation core flash centered on (0, 0) */}
          <div
            style={{
              left: '0px',
              top: '-10px',
              width: '215px',
              height: '215px',
              background:
                'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(254,240,138,0.96) 22%, rgba(249,115,22,0.68) 54%, rgba(239,68,68,0) 80%)',
            }}
            className="animate-frag-flash absolute rounded-full will-change-transform"
          />

          {/* 5) Dual supersonic overpressure shockwave rings */}
          <div
            style={{
              left: '0px',
              top: '-4px',
              width: '112px',
              height: '112px',
              borderColor: 'rgba(255,247,237,0.94)',
              boxShadow: '0 0 32px rgba(249,115,22,0.9), inset 0 0 22px rgba(253,224,71,0.65)',
            }}
            className="animate-frag-shockwave absolute rounded-full border-[4px] will-change-transform"
          />
          <div
            style={{
              left: '0px',
              top: '-4px',
              width: '118px',
              height: '118px',
              borderColor: 'rgba(226,232,240,0.62)',
            }}
            className="animate-frag-shockwave-outer absolute rounded-full border-2 will-change-transform"
          />

          {/* 6) High-velocity elongated shrapnel sparks & ballistic embers */}
          {EMBER_SPECS.map((em, idx) => {
            const rad = (em.deg * Math.PI) / 180;
            const tx = Math.round(Math.cos(rad) * em.dist);
            const ty = Math.round(Math.sin(rad) * em.dist - 24);
            return (
              <span
                key={idx}
                style={
                  {
                    left: '0px',
                    top: '-6px',
                    width: `${em.len}px`,
                    height: idx % 3 === 0 ? '4px' : '2.8px',
                    background: `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${em.color} 55%, #fffbeb 100%)`,
                    boxShadow: `0 0 10px ${em.color}`,
                    animationDelay: `${em.delay}ms`,
                    '--ember-x': `${tx}px`,
                    '--ember-y': `${ty}px`,
                    '--ember-rot': `${em.deg}deg`,
                  } as React.CSSProperties
                }
                className="animate-frag-ember absolute rounded-full will-change-transform"
              />
            );
          })}

          {/* 7) Tumbling dark concrete / dirt / metal shrapnel debris */}
          {DEBRIS_SPECS.map((db, idx) => (
            <span
              key={`db_${idx}`}
              style={
                {
                  left: '0px',
                  top: '-6px',
                  width: `${db.size}px`,
                  height: `${Math.round(db.size * 0.72)}px`,
                  backgroundColor: db.color,
                  borderRadius: '2px 4px 2px 5px',
                  boxShadow: 'inset 1px 1px 0 rgba(251,146,60,0.35)',
                  animationDelay: `${db.delay}ms`,
                  '--debris-x': `${db.x}px`,
                  '--debris-y': `${db.y}px`,
                } as React.CSSProperties
              }
              className="animate-frag-debris absolute will-change-transform"
            />
          ))}
        </div>
      ))}

      {/* Arcing flying M67 frag grenade / M18 smoke canister with dynamic ground shadow & bounce */}
      {flights.map((f) => (
        <React.Fragment key={`flt_${f.id}`}>
          {/* Soft ground-plane contact shadow tracking directly beneath flying projectile */}
          <div
            ref={(el) => {
              if (el) shadowRefs.current.set(f.id, el);
              else shadowRefs.current.delete(f.id);
            }}
            style={{
              left: `${f.fromXPct}%`,
              top: `${f.fromYPct}%`,
              width: f.kind === 'smoke' ? '34px' : '30px',
              height: '10px',
              background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 76%)',
              transform: 'translate(-50%, -50%)',
              opacity: 0.25,
            }}
            className="pointer-events-none absolute rounded-full will-change-transform"
          />

          <div
            ref={(el) => {
              if (el) flightWrapRefs.current.set(f.id, el);
              else flightWrapRefs.current.delete(f.id);
            }}
            style={{
              left: `${f.fromXPct}%`,
              top: `${f.fromYPct}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-none absolute will-change-transform"
          >
            {/* Waiting live fuse state right on landing spot */}
            <div
              ref={(el) => {
                if (el) flightFuseRefs.current.set(f.id, el);
                else flightFuseRefs.current.delete(f.id);
              }}
              style={{ display: 'none' }}
              className="relative flex-col items-center"
            >
              <div
                ref={(el) => {
                  if (el) fuseRingRefs.current.set(f.id, el);
                  else fuseRingRefs.current.delete(f.id);
                }}
                className="h-11 w-11 animate-pulse rounded-full border-2 border-[#F59E0B] bg-[#F59E0B]/25"
              />
              {/* Live spitting fuse sparks */}
              {FUSE_SPARK_SPECS.map((sp, i) => (
                <span
                  key={i}
                  style={
                    {
                      left: '50%',
                      top: '28%',
                      width: '3.5px',
                      height: '3.5px',
                      backgroundColor: i % 2 === 0 ? '#FEF08A' : '#FB923C',
                      boxShadow: '0 0 8px #F97316',
                      animationDelay: `${sp.delay}ms`,
                      '--spark-x': `${sp.x}px`,
                      '--spark-y': `${sp.y}px`,
                    } as React.CSSProperties
                  }
                  className="animate-frag-fuse-spark absolute rounded-full"
                />
              ))}
              <div className="absolute inset-0 flex items-center justify-center">
                <M67FragSvg
                  className="h-7 w-7 drop-shadow-[0_3px_8px_rgba(0,0,0,0.92)]"
                  blinkHot
                />
              </div>
            </div>

            {/* Spinning airborne projectile */}
            <div
              ref={(el) => {
                if (el) flightSpinRefs.current.set(f.id, el);
                else flightSpinRefs.current.delete(f.id);
              }}
              className="animate-throw-spin relative"
            >
              {f.kind === 'frag' ? (
                <M67FragSvg className="h-8 w-8 drop-shadow-[0_5px_12px_rgba(0,0,0,0.9)]" />
              ) : (
                <M18SmokeSvg className="h-8 w-8 drop-shadow-[0_5px_12px_rgba(0,0,0,0.9)]" />
              )}
            </div>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
};

export const DualWeaponBar: React.FC<{
  loadout: [PvpWeaponId, PvpWeaponId];
  activeSlot: 0 | 1;
  ammoBySlot: [number, number];
  reloading: boolean;
  onSelectSlot: (slot: 0 | 1) => void;
}> = ({ loadout, activeSlot, ammoBySlot, reloading, onSelectSlot }) => {
  return (
    <div
      className="pointer-events-auto flex items-center gap-1.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {([0, 1] as const).map((slot) => {
        const wId = loadout[slot];
        const w = PVP_WEAPONS[wId];
        const isActive = activeSlot === slot;
        const magAmmo = ammoBySlot[slot];
        return (
          <button
            key={`${slot}_${wId}`}
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelectSlot(slot);
            }}
            aria-label={`Switch to slot ${slot + 1} ${w.shortName}`}
            className={`relative flex h-11 w-[88px] touch-manipulation flex-col items-center justify-between overflow-hidden rounded-xl border px-1.5 py-1 transition-all active:scale-95 sm:h-12 sm:w-[104px] ${
              isActive
                ? 'border-[#FFD066] bg-[#1D243A]/92 shadow-[0_0_14px_rgba(245,185,66,0.35)]'
                : 'border-white/18 bg-[#0B0D16]/82 opacity-82 hover:opacity-100'
            }`}
          >
            <div className="flex w-full items-center justify-between text-[7.5px] font-black uppercase leading-none">
              <span
                className={`rounded px-1 py-[0.5px] ${
                  isActive ? 'bg-[#FFD066] text-[#08090F]' : 'bg-white/15 text-[#CBD2E6]'
                }`}
              >
                {slot + 1}
              </span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {isActive && reloading ? 'RLD' : `${magAmmo}/${w.magSize}`}
              </span>
            </div>
            <WeaponIconSvg
              weaponId={wId}
              showScope={w.builtInScope}
              className="h-4 w-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] sm:h-5"
            />
            <span className="w-full truncate text-center font-display text-[8px] font-bold leading-none text-white sm:text-[9px]">
              {w.shortName}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export const ThrowableButtons: React.FC<{
  fragCount: number;
  smokeCount: number;
  cooldownActive: boolean;
  disabled?: boolean;
  activeHold?: ThrowableKind | null;
  onThrowFrag: () => void;
  onThrowSmoke: () => void;
}> = ({
  fragCount,
  smokeCount,
  cooldownActive,
  disabled,
  activeHold = null,
  onThrowFrag,
  onThrowSmoke,
}) => {
  const fragHeld = activeHold === 'frag';
  const smokeHeld = activeHold === 'smoke';
  const fragDisabled = disabled || (!fragHeld && (cooldownActive || fragCount <= 0));
  const smokeDisabled = disabled || (!smokeHeld && (cooldownActive || smokeCount <= 0));

  return (
    <div
      className="pointer-events-auto flex items-center gap-1.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Frag Grenade ("BOM") button */}
      <button
        type="button"
        disabled={fragDisabled}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!fragDisabled) onThrowFrag();
        }}
        aria-label={fragHeld ? 'Cancel frag aim' : 'Aim frag bomb'}
        className={`relative flex h-11 w-11 touch-manipulation flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-90 sm:h-12 sm:w-12 ${
          fragHeld
            ? 'scale-105 border-[#FEF08A] bg-[#EA580C] text-white shadow-[0_0_22px_rgba(249,115,22,0.85)]'
            : fragCount > 0 && !cooldownActive && !disabled
            ? 'border-[#F97316] bg-[#3B1508]/88 text-[#FDBA74] shadow-[0_0_16px_rgba(249,115,22,0.42)]'
            : 'border-white/15 bg-[#0B0D16]/75 text-[#6B7280] opacity-55'
        }`}
      >
        <M67FragSvg
          className="h-5 w-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] sm:h-[22px] sm:w-[22px]"
          spoonAttached
        />
        <span className="mt-0.5 text-[6.5px] font-black uppercase leading-none tracking-wider">
          {fragHeld ? 'AIM' : 'BOM'}
        </span>
        <span
          className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-black tabular-nums ${
            fragCount > 0 ? 'bg-[#F97316] text-[#08090F]' : 'bg-[#374151] text-[#9CA3AF]'
          }`}
        >
          {fragCount}
        </span>
      </button>

      {/* Smoke Gas ("GAS") button (PUBG-style) */}
      <button
        type="button"
        disabled={smokeDisabled}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!smokeDisabled) onThrowSmoke();
        }}
        aria-label={smokeHeld ? 'Cancel smoke aim' : 'Aim smoke gas grenade'}
        className={`relative flex h-11 w-11 touch-manipulation flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-90 sm:h-12 sm:w-12 ${
          smokeHeld
            ? 'scale-105 border-[#38BDF8] bg-[#334155] text-white shadow-[0_0_22px_rgba(203,213,225,0.8)]'
            : smokeCount > 0 && !cooldownActive && !disabled
            ? 'border-[#CBD5E1] bg-[#1E293B]/90 text-[#F1F5F9] shadow-[0_0_16px_rgba(203,213,225,0.36)]'
            : 'border-white/15 bg-[#0B0D16]/75 text-[#6B7280] opacity-55'
        }`}
      >
        <M18SmokeSvg
          className="h-5 w-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] sm:h-[22px] sm:w-[22px]"
          ringAttached
        />
        <span className="mt-0.5 text-[6.5px] font-black uppercase leading-none tracking-wider">
          {smokeHeld ? 'AIM' : 'GAS'}
        </span>
        <span
          className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-black tabular-nums ${
            smokeCount > 0 ? 'bg-[#E2E8F0] text-[#08090F]' : 'bg-[#374151] text-[#9CA3AF]'
          }`}
        >
          {smokeCount}
        </span>
      </button>
    </div>
  );
};

export const PubgFireCluster: React.FC<{
  firing: boolean;
  reloading: boolean;
  auto: boolean;
  scopeActive: boolean;
  scopeLabel: string;
  weaponHasScope: boolean;
  disabled?: boolean;
  throwMode?: ThrowableKind | null;
  onConfirmThrow?: () => void;
  onCancelThrow?: () => void;
  onFireStart: (pointerId: number) => void;
  onFireEnd: (pointerId: number) => void;
  onReload: () => void;
  onToggleScope: () => void;
}> = ({
  firing,
  reloading,
  auto,
  scopeActive,
  scopeLabel,
  weaponHasScope,
  disabled,
  throwMode = null,
  onConfirmThrow,
  onCancelThrow,
  onFireStart,
  onFireEnd,
  onReload,
  onToggleScope,
}) => {
  return (
    <div
      className="pointer-events-auto flex flex-col items-end gap-2"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* While aiming BOM/GAS: show compact CANCEL button right above THROW button */}
      {throwMode ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCancelThrow?.();
            }}
            aria-label="Cancel throw and equip gun"
            className="flex h-10 w-10 touch-manipulation flex-col items-center justify-center rounded-full border-2 border-white/40 bg-[#0B0D16]/90 text-white shadow-lg transition-transform active:scale-90 sm:h-11 sm:w-11"
          >
            <span className="text-sm font-black leading-none">✕</span>
            <span className="mt-0.5 text-[5.5px] font-black uppercase leading-none text-[#CBD5E1]">
              GUN
            </span>
          </button>
        </div>
      ) : (
        /* Normal top row: Scope + Reload buttons clustered right above FIRE thumb zone */
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleScope();
            }}
            aria-label={scopeActive ? 'Exit scope' : 'Toggle scope'}
            className={`flex h-10 w-10 touch-manipulation flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-90 sm:h-11 sm:w-11 ${
              scopeActive
                ? 'border-[#38BDF8] bg-[#0284C7]/90 text-white shadow-[0_0_16px_rgba(56,189,248,0.55)]'
                : weaponHasScope
                ? 'border-[#38BDF8]/65 bg-[#0B0D16]/86 text-[#7DD3FC]'
                : 'border-white/20 bg-[#0B0D16]/80 text-[#9CA6C2]'
            }`}
          >
            <Crosshair className="h-4 w-4" />
            <span className="mt-0.5 text-[6px] font-black uppercase leading-none">
              {scopeActive ? 'ADS' : scopeLabel}
            </span>
          </button>

          <button
            type="button"
            disabled={reloading}
            onPointerDown={(e) => {
              e.stopPropagation();
              onReload();
            }}
            aria-label="Reload weapon"
            className="flex h-10 w-10 touch-manipulation flex-col items-center justify-center rounded-full border-2 border-[#F5B942]/55 bg-[#0B0D16]/86 text-[#FFD066] shadow-lg transition-transform active:scale-90 disabled:opacity-65 sm:h-11 sm:w-11"
          >
            <RotateCcw className={`h-4 w-4 ${reloading ? 'animate-spin text-[#38BDF8]' : ''}`} />
            <span className="mt-0.5 text-[6px] font-black uppercase leading-none">
              {reloading ? '···' : 'RLD'}
            </span>
          </button>
        </div>
      )}

      {/* Main thumb button: THROW when aiming BOM/GAS, otherwise FIRE */}
      {throwMode ? (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onConfirmThrow?.();
          }}
          aria-label={throwMode === 'frag' ? 'Throw frag bomb' : 'Throw smoke gas'}
          className={`relative flex h-[68px] w-[68px] touch-manipulation select-none flex-col items-center justify-center rounded-full border-[3px] shadow-[0_8px_28px_rgba(0,0,0,0.65)] transition-transform active:scale-90 sm:h-[76px] sm:w-[76px] ${
            throwMode === 'frag'
              ? 'border-[#FEF08A] bg-gradient-to-br from-[#F97316] to-[#B45309] text-white shadow-[0_0_26px_rgba(249,115,22,0.82)]'
              : 'border-[#7DD3FC] bg-gradient-to-br from-[#475569] to-[#0F172A] text-[#F8FAFC] shadow-[0_0_26px_rgba(148,163,184,0.7)]'
          }`}
        >
          {throwMode === 'frag' ? (
            <M67FragSvg className="h-7 w-7 sm:h-8 sm:w-8" spoonAttached />
          ) : (
            <M18SmokeSvg className="h-7 w-7 sm:h-8 sm:w-8" ringAttached />
          )}
          <span className="mt-0.5 font-display text-[8.5px] font-black uppercase leading-none tracking-[0.1em]">
            THROW
          </span>
        </button>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            if (!disabled) onFireStart(e.pointerId);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onFireEnd(e.pointerId);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            onFireEnd(e.pointerId);
          }}
          aria-label={auto ? 'Hold to fire automatic weapon' : 'Tap to fire weapon'}
          className={`relative flex h-[68px] w-[68px] touch-manipulation select-none flex-col items-center justify-center rounded-full border-[3px] shadow-[0_8px_28px_rgba(0,0,0,0.65)] transition-transform sm:h-[76px] sm:w-[76px] ${
            disabled
              ? 'border-white/15 bg-[#1F2937]/70 text-[#6B7280] opacity-55'
              : firing
              ? 'scale-90 border-[#FEF08A] bg-gradient-to-br from-[#F97316] to-[#B91C1C] text-white shadow-[0_0_28px_rgba(249,115,22,0.85)]'
              : 'border-[#FFD066]/90 bg-gradient-to-br from-[#EF4444]/92 to-[#991B1B]/95 text-[#FFFBEB] shadow-[0_0_22px_rgba(239,68,68,0.52)] active:scale-90'
          }`}
        >
          <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" fill="none">
            <circle cx="18" cy="18" r="9.5" stroke="currentColor" strokeWidth="2.4" />
            <line x1="18" y1="3.5" x2="18" y2="10.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="18" y1="25.5" x2="18" y2="32.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="3.5" y1="18" x2="10.5" y2="18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="25.5" y1="18" x2="32.5" y2="18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="18" cy="18" r="2.8" fill="#FEF08A" />
          </svg>
          <span className="mt-0.5 font-display text-[9px] font-black uppercase leading-none tracking-[0.12em]">
            FIRE
          </span>
        </button>
      )}
    </div>
  );
};
