import React, { useEffect, useRef } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import { PVP_WEAPONS, PvpWeaponId } from '../lib/pvpWeapons';
import { WeaponIconSvg } from './PvpWeaponGraphics';
import { FRAG_EXPLOSION_VISUAL_MS, RealFireSmokeEngine } from '../lib/realFireSmokeFx';

export { FRAG_EXPLOSION_VISUAL_MS };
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
  ownerIsMe?: boolean;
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

const FUSE_SPARK_SPECS = [
  { x: 16, y: -26, delay: 0 },
  { x: -18, y: -22, delay: 80 },
  { x: 8, y: -32, delay: 160 },
  { x: -10, y: -28, delay: 240 },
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
    <circle cx="14.5" cy="6" r="1.2" fill={activeGlow ? '#a3e635' : '#0f172a'} />
    <circle cx="21.5" cy="6" r="1.2" fill={activeGlow ? '#a3e635' : '#0f172a'} />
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
    {/* Thick white tactical poison band */}
    <rect x="9.1" y="16" width="17.8" height="9" fill="url(#m18Band)" />
    {/* Biohazard stencil bars on band */}
    <rect x="11.5" y="18.2" width="8.5" height="1.4" rx="0.6" fill="#14532d" opacity="0.88" />
    <rect x="11.5" y="21" width="12.5" height="1.2" rx="0.5" fill="#166534" opacity="0.78" />
    {/* Toxic green poison identifier stripe */}
    <rect x="9.1" y="28.4" width="17.8" height="3.4" fill="#22c55e" opacity="0.96" />
    {/* Brushed vertical highlight */}
    <rect x="12" y="9.5" width="2.2" height="26.5" rx="1" fill="rgba(255,255,255,0.28)" />
    {/* Toxic chemical vent glow when releasing green poison gas */}
    {activeGlow && (
      <ellipse cx="18" cy="8.5" rx="6.8" ry="2.4" fill="rgba(134,239,172,0.9)" />
    )}
  </svg>
);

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
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxEngineRef = useRef<RealFireSmokeEngine | null>(null);
  const lastTrailMsRef = useRef(0);
  const flightWrapRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const shadowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const fuseRingRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const flightSpinRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const flightFuseRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const smokeCanRefs = useRef<Map<number, HTMLDivElement>>(new Map());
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
    if (!hasAny) {
      const cv = fxCanvasRef.current;
      if (cv) {
        const ctx = cv.getContext('2d');
        ctx?.clearRect(0, 0, cv.width, cv.height);
      }
      fxEngineRef.current?.reset();
      return;
    }
    if (!fxEngineRef.current) {
      fxEngineRef.current = new RealFireSmokeEngine();
    }
    const engine = fxEngineRef.current;
    let raf = 0;

    const updateFrame = () => {
      const now = Date.now();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const dt =
        lastTrailMsRef.current > 0
          ? Math.min(0.05, Math.max(0.008, (now - lastTrailMsRef.current) / 1000))
          : 1 / 60;
      lastTrailMsRef.current = now;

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

      // Project active smoke canisters & prepare volumetric canvas descriptors
      const smokeDrawList: Array<{
        id: number;
        x: number;
        y: number;
        scale: number;
        startedAtMs: number;
        endsAtMs: number;
      }> = [];
      for (const s of smokes) {
        const p = getProj(s.xPct, s.yPct, s.worldAnchored, vw, vh);
        const sc = (s.depthScale ?? 1) * (s.worldAnchored ? p.zoom : 1);
        const canEl = smokeCanRefs.current.get(s.id);
        if (canEl) {
          canEl.style.left = `${p.xPct}%`;
          canEl.style.top = `${p.yPct}%`;
          canEl.style.transform = `scale(${sc.toFixed(3)})`;
        }
        smokeDrawList.push({
          id: s.id,
          x: (p.xPct / 100) * vw,
          y: (p.yPct / 100) * vh,
          scale: sc,
          startedAtMs: s.startedAtMs,
          endsAtMs: s.endsAtMs,
        });
      }

      // Project active frag explosions for volumetric fire/soot/shockwave canvas
      const expDrawList: Array<{
        id: number;
        x: number;
        y: number;
        scale: number;
        startedAtMs: number;
      }> = [];
      for (const ex of explosions) {
        const p = getProj(ex.xPct, ex.yPct, ex.worldAnchored, vw, vh);
        const sc = (ex.depthScale ?? 1) * (ex.worldAnchored ? p.zoom : 1);
        expDrawList.push({
          id: ex.id,
          x: (p.xPct / 100) * vw,
          y: (p.yPct / 100) * vh,
          scale: sc,
          startedAtMs: ex.startedAtMs,
        });
      }

      const activeFlightIds = new Set<number>();
      for (const f of flights) {
        activeFlightIds.add(f.id);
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

        const waitingFuse = rawT >= 1 && f.kind === 'frag';
        engine.emitFlightTrail(
          f.id,
          f.kind,
          (curX / 100) * vw,
          (curY / 100) * vh,
          waitingFuse,
          Math.max(0.45, curScale),
          dt
        );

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
      engine.pruneTrails(activeFlightIds);

      // Draw volumetric 60fps fire, soot, embers, debris, and tactical gas smoke onto canvas
      const cv = fxCanvasRef.current;
      if (cv) {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const tw = Math.max(1, Math.round(vw * dpr));
        const th = Math.max(1, Math.round(vh * dpr));
        if (cv.width !== tw || cv.height !== th) {
          cv.width = tw;
          cv.height = th;
        }
        const ctx = cv.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, vw, vh);
          engine.render(ctx, now, expDrawList, smokeDrawList);
        }
      }

      raf = window.requestAnimationFrame(updateFrame);
    };

    updateFrame();
    return () => window.cancelAnimationFrame(raf);
  }, [flights, explosions, smokes, throwPreview, throwPreviewRef, panRef, digitalScaleRef]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[29] overflow-hidden">
      {/* Curved throw aim trajectory arc & ground landing ring shown while throwing hand aims */}
      {throwPreview && (
        <>
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <path
              ref={previewPathRef}
              fill="none"
              stroke={throwPreview.kind === 'frag' ? 'rgba(251,146,60,0.88)' : 'rgba(74,222,128,0.88)'}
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
              width: throwPreview.kind === 'frag' ? '68px' : '92px',
              height: throwPreview.kind === 'frag' ? '26px' : '34px',
              transform: `translate(-50%, -50%) scale(${throwPreview.depthScale ?? 0.8})`,
              borderColor: throwPreview.kind === 'frag' ? 'rgba(249,115,22,0.92)' : 'rgba(74,222,128,0.92)',
              backgroundColor:
                throwPreview.kind === 'frag' ? 'rgba(249,115,22,0.18)' : 'rgba(34,197,94,0.2)',
              boxShadow:
                throwPreview.kind === 'frag'
                  ? '0 0 18px rgba(249,115,22,0.58)'
                  : '0 0 20px rgba(74,222,128,0.55)',
            }}
            className="pointer-events-none absolute rounded-full border-2"
          />
        </>
      )}

      {/* Active venting M18 canister lying precisely at landing ground spot (enveloped by real volumetric smoke canvas) */}
      {smokes.map((s) => (
        <div
          key={`smk_${s.id}`}
          ref={(el) => {
            if (el) smokeCanRefs.current.set(s.id, el);
            else smokeCanRefs.current.delete(s.id);
          }}
          style={{
            left: `${s.xPct}%`,
            top: `${s.yPct}%`,
            transformOrigin: '0 0',
            transform: `scale(${s.depthScale ?? 1})`,
          }}
          className="pointer-events-none absolute z-0"
        >
          <div
            style={{ left: '0px', top: '-4px', transform: 'translate(-50%, -50%) rotate(-74deg)' }}
            className="absolute"
          >
            <M18SmokeSvg className="h-9 w-8 drop-shadow-[0_3px_8px_rgba(0,0,0,0.85)]" activeGlow />
          </div>
        </div>
      ))}

      {/* 60fps procedural fBM Canvas renderer: volumetric explosions, real burning ground fire (aago), soot columns & dense billowing gas smoke (dhuwa) */}
      <canvas
        ref={fxCanvasRef}
        className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
      />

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
            className="pointer-events-none absolute z-[2] will-change-transform"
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
          className="h-6 w-6 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] sm:h-7 sm:w-7"
          spoonAttached
        />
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
        aria-label={smokeHeld ? 'Cancel poison gas aim' : 'Aim poison gas grenade'}
        className={`relative flex h-11 w-11 touch-manipulation flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-90 sm:h-12 sm:w-12 ${
          smokeHeld
            ? 'scale-105 border-[#BEF264] bg-[#15803D] text-white shadow-[0_0_22px_rgba(74,222,128,0.88)]'
            : smokeCount > 0 && !cooldownActive && !disabled
            ? 'border-[#4ADE80] bg-[#052E16]/90 text-[#BBF7D0] shadow-[0_0_16px_rgba(34,197,94,0.45)]'
            : 'border-white/15 bg-[#0B0D16]/75 text-[#6B7280] opacity-55'
        }`}
      >
        <M18SmokeSvg
          className="h-6 w-6 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] sm:h-7 sm:w-7"
          ringAttached
        />
        <span
          className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-black tabular-nums ${
            smokeCount > 0 ? 'bg-[#4ADE80] text-[#052E16]' : 'bg-[#374151] text-[#9CA3AF]'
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
            <span className="text-base font-black leading-none">✕</span>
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
          aria-label={throwMode === 'frag' ? 'Throw frag bomb' : 'Throw poison gas'}
          className={`relative flex h-[68px] w-[68px] touch-manipulation select-none flex-col items-center justify-center rounded-full border-[3px] shadow-[0_8px_28px_rgba(0,0,0,0.65)] transition-transform active:scale-90 sm:h-[76px] sm:w-[76px] ${
            throwMode === 'frag'
              ? 'border-[#FEF08A] bg-gradient-to-br from-[#F97316] to-[#B45309] text-white shadow-[0_0_26px_rgba(249,115,22,0.82)]'
              : 'border-[#BEF264] bg-gradient-to-br from-[#22C55E] to-[#14532D] text-[#F0FDF4] shadow-[0_0_26px_rgba(74,222,128,0.82)]'
          }`}
        >
          {throwMode === 'frag' ? (
            <M67FragSvg className="h-9 w-9 sm:h-10 sm:w-10" spoonAttached />
          ) : (
            <M18SmokeSvg className="h-9 w-9 sm:h-10 sm:w-10" ringAttached />
          )}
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
          <svg viewBox="0 0 36 36" className="h-9 w-9 sm:h-10 sm:w-10" fill="none">
            <circle cx="18" cy="18" r="9.5" stroke="currentColor" strokeWidth="2.4" />
            <line x1="18" y1="3.5" x2="18" y2="10.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="18" y1="25.5" x2="18" y2="32.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="3.5" y1="18" x2="10.5" y2="18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="25.5" y1="18" x2="32.5" y2="18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="18" cy="18" r="2.8" fill="#FEF08A" />
          </svg>
        </button>
      )}
    </div>
  );
};
