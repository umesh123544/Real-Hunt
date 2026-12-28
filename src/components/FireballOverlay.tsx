import React from 'react';
import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';

export interface ZombieFireball {
  id: number;
  startWorldXPct: number;
  startYPct: number;
  targetLaneOffset: number; // -1..+1 player lane when zombie launched fire
  startedAtMs: number;
  flightMs: number;
  damage: number;
  isBossFire: boolean;
}

export function getFireballScreenState(
  fb: ZombieFireball,
  nowMs: number,
  playerLane: number,
  digitalScale = 1,
  aimPanXPct = 0,
  aimPanYPct = 0
) {
  const rawP = Math.max(0, Math.min(1, (nowMs - fb.startedAtMs) / Math.max(1, fb.flightMs)));
  // Perspective acceleration: tiny & distant at zombie's mouth -> massive & roaring near face
  const ease = rawP * rawP * 0.72 + rawP * 0.28;
  const rawStartX = fb.startWorldXPct - playerLane * 16;
  const startScreenX = (rawStartX - 50) * digitalScale + 50 + aimPanXPct;
  const startScreenY = (fb.startYPct - 50) * digitalScale + 50 + aimPanYPct;
  const laneDeltaPct = (fb.targetLaneOffset - playerLane) * 32;
  const endX = 50 + laneDeltaPct + aimPanXPct * 0.25;
  const xPct = startScreenX + (endX - startScreenX) * ease;
  const yPct = startScreenY + (58 - startScreenY) * ease;
  const sizePx = (22 + ease * (fb.isBossFire ? 182 : 144)) * Math.min(1.65, 0.85 + digitalScale * 0.15);
  return { rawP, ease, xPct, yPct, startScreenX, startScreenY, sizePx, endX };
}

const EMBER_ANGLES = [0, 32, 68, 98, 134, 162, 194, 226, 255, 290, 322, 346];

interface ZombieFireballLayerProps {
  fireballs: ZombieFireball[];
  playerLane: number;
  nowMs: number;
  digitalScale?: number;
  aimPanXPct?: number;
  aimPanYPct?: number;
}

/**
 * Renders cinematic, ultra-detailed DRAGON-BREATH fire streams hurled by distant zombies & bosses:
 * - Volumetric tapered fire-jet cone roaring straight from the zombie's jaws to the fireball head
 * - Undulating outer crimson smoke sheath, mid orange inferno plume, and white-gold plasma core
 * - Counter-rotating jagged dragon-flame coronas + inner writhing magma swirl
 * - Billowing dark charcoal smoke trail & 12 streaking molten ember sparks
 */
export const ZombieFireballLayer: React.FC<ZombieFireballLayerProps> = ({
  fireballs,
  playerLane,
  nowMs,
  digitalScale = 1,
  aimPanXPct = 0,
  aimPanYPct = 0,
}) => {
  if (fireballs.length === 0) return null;

  const hasCloseDanger = fireballs.some(
    (fb) =>
      Math.abs(fb.targetLaneOffset - playerLane) <= 0.42 &&
      (nowMs - fb.startedAtMs) / Math.max(1, fb.flightMs) > 0.52
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-[24] overflow-hidden">
      {/* Subtle fiery atmospheric heat glare as dragon breath rushes into your face */}
      {hasCloseDanger && (
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(circle at 50% 58%, rgba(251,146,60,0.08) 28%, rgba(234,88,12,0.22) 72%, rgba(127,29,29,0.42) 100%)',
          }}
          className="animate-dragon-plume pointer-events-none fixed inset-0"
        />
      )}

      {fireballs.map((fb) => {
        const { rawP, xPct, yPct, startScreenX, startScreenY, sizePx } = getFireballScreenState(
          fb,
          nowMs,
          playerLane,
          digitalScale,
          aimPanXPct,
          aimPanYPct
        );
        const dangerous = Math.abs(fb.targetLaneOffset - playerLane) <= 0.42;

        // Calculate tapered volumetric dragon-breath plume tail reaching back toward zombie's mouth
        const tailStartX = startScreenX + (xPct - startScreenX) * Math.max(0, rawP - 0.58);
        const tailStartY = startScreenY + (yPct - startScreenY) * Math.max(0, rawP - 0.58);
        const dx = xPct - tailStartX;
        const dy = yPct - tailStartY;
        const distPct = Math.hypot(dx, dy);
        const perpX = distPct > 0.1 ? (-dy / distPct) : 0;
        const perpY = distPct > 0.1 ? (dx / distPct) : 1;
        const tipHalfW = fb.isBossFire ? 1.4 : 1.0;
        const headHalfW = Math.max(3.2, (sizePx / 12) * 0.66);

        const plumeId = `dragonPlumeGrad-${fb.id}`;
        const coreId = `dragonCoreGrad-${fb.id}`;
        const smokeId = `dragonSmokeGrad-${fb.id}`;

        // Outer dark volcanic smoke sheath + mid orange flame cone + incandescent gold core jet
        const smokePath = `M ${tailStartX - perpX * tipHalfW * 1.9} ${tailStartY - perpY * tipHalfW * 1.9} Q ${(tailStartX + xPct) / 2 - perpX * headHalfW * 1.45} ${(tailStartY + yPct) / 2 - perpY * headHalfW * 1.45} ${xPct - perpX * headHalfW * 1.25} ${yPct - perpY * headHalfW * 1.25} L ${xPct + perpX * headHalfW * 1.25} ${yPct + perpY * headHalfW * 1.25} Q ${(tailStartX + xPct) / 2 + perpX * headHalfW * 1.45} ${(tailStartY + yPct) / 2 + perpY * headHalfW * 1.45} ${tailStartX + perpX * tipHalfW * 1.9} ${tailStartY + perpY * tipHalfW * 1.9} Z`;
        const flamePath = `M ${tailStartX - perpX * tipHalfW} ${tailStartY - perpY * tipHalfW} Q ${(tailStartX + xPct) / 2 - perpX * headHalfW * 0.96} ${(tailStartY + yPct) / 2 - perpY * headHalfW * 0.96} ${xPct - perpX * headHalfW * 0.85} ${yPct - perpY * headHalfW * 0.85} L ${xPct + perpX * headHalfW * 0.85} ${yPct + perpY * headHalfW * 0.85} Q ${(tailStartX + xPct) / 2 + perpX * headHalfW * 0.96} ${(tailStartY + yPct) / 2 + perpY * headHalfW * 0.96} ${tailStartX + perpX * tipHalfW} ${tailStartY + perpY * tipHalfW} Z`;
        const corePath = `M ${tailStartX - perpX * tipHalfW * 0.45} ${tailStartY - perpY * tipHalfW * 0.45} L ${xPct - perpX * headHalfW * 0.42} ${yPct - perpY * headHalfW * 0.42} L ${xPct + perpX * headHalfW * 0.42} ${yPct + perpY * headHalfW * 0.42} L ${tailStartX + perpX * tipHalfW * 0.45} ${tailStartY + perpY * tipHalfW * 0.45} Z`;

        return (
          <React.Fragment key={fb.id}>
            {/* Full-screen tapered Dragon-Breath inferno cone & volcanic smoke trail */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="animate-dragon-plume pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <linearGradient
                  id={smokeId}
                  x1={`${tailStartX}%`}
                  y1={`${tailStartY}%`}
                  x2={`${xPct}%`}
                  y2={`${yPct}%`}
                >
                  <stop offset="0%" stopColor="rgba(24,10,8,0)" />
                  <stop offset="35%" stopColor="rgba(45,14,10,0.48)" />
                  <stop offset="78%" stopColor="rgba(127,29,29,0.62)" />
                  <stop offset="100%" stopColor="rgba(220,38,38,0.42)" />
                </linearGradient>
                <linearGradient
                  id={plumeId}
                  x1={`${tailStartX}%`}
                  y1={`${tailStartY}%`}
                  x2={`${xPct}%`}
                  y2={`${yPct}%`}
                >
                  <stop offset="0%" stopColor="rgba(220,38,38,0)" />
                  <stop offset="28%" stopColor="rgba(234,88,12,0.72)" />
                  <stop offset="72%" stopColor={fb.isBossFire ? 'rgba(249,115,22,0.92)' : 'rgba(251,146,60,0.9)'} />
                  <stop offset="100%" stopColor="rgba(253,224,71,0.94)" />
                </linearGradient>
                <linearGradient
                  id={coreId}
                  x1={`${tailStartX}%`}
                  y1={`${tailStartY}%`}
                  x2={`${xPct}%`}
                  y2={`${yPct}%`}
                >
                  <stop offset="0%" stopColor="rgba(254,240,138,0)" />
                  <stop offset="45%" stopColor="rgba(254,240,138,0.75)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.95)" />
                </linearGradient>
              </defs>
              <path d={smokePath} fill={`url(#${smokeId})`} />
              <path d={flamePath} fill={`url(#${plumeId})`} />
              <path d={corePath} fill={`url(#${coreId})`} />
            </svg>

            {/* Billowing dark volcanic smoke puffs peeling off the dragon-breath trail */}
            {[0.25, 0.55, 0.8].map((t, idx) => {
              const sx = tailStartX + (xPct - tailStartX) * t;
              const sy = tailStartY + (yPct - tailStartY) * t;
              const pSize = sizePx * (0.28 + t * 0.42);
              return (
                <div
                  key={`sm-${idx}`}
                  style={{
                    left: `${sx}%`,
                    top: `${sy}%`,
                    width: `${pSize}px`,
                    height: `${pSize}px`,
                    transform: 'translate(-50%, -50%)',
                    background:
                      'radial-gradient(circle, rgba(30,12,10,0.62) 0%, rgba(127,29,29,0.28) 52%, rgba(0,0,0,0) 78%)',
                  }}
                  className="pointer-events-none absolute rounded-full"
                />
              );
            })}

            {/* Fiery danger lock ring right on screen as dragon fire closes in on your lane */}
            {dangerous && rawP > 0.34 && (
              <div
                style={{
                  left: `${xPct}%`,
                  top: `${yPct}%`,
                  width: `${sizePx * 1.55}px`,
                  height: `${sizePx * 1.55}px`,
                  opacity: Math.min(0.88, (rawP - 0.32) * 1.4),
                  transform: 'translate(-50%, -50%)',
                }}
                className="pointer-events-none absolute rounded-full border-2 border-dashed border-[#FB923C]/90 shadow-[0_0_28px_rgba(249,115,22,0.62)]"
              />
            )}

            {/* Main hyper-detailed dragon-fire head hurtling toward player */}
            <div
              style={{
                left: `${xPct}%`,
                top: `${yPct}%`,
                width: `${sizePx}px`,
                height: `${sizePx}px`,
                transform: 'translate(-50%, -50%)',
              }}
              className="pointer-events-none absolute flex items-center justify-center"
            >
              {/* Massive glowing heat bloom illuminating the air */}
              <div
                style={{
                  background: fb.isBossFire
                    ? 'radial-gradient(circle, rgba(255,237,213,0.96) 0%, rgba(249,115,22,0.82) 34%, rgba(153,27,27,0.48) 64%, rgba(0,0,0,0) 88%)'
                    : 'radial-gradient(circle, rgba(254,240,138,0.92) 0%, rgba(249,115,22,0.72) 38%, rgba(153,27,27,0.38) 68%, rgba(0,0,0,0) 88%)',
                }}
                className="animate-fireball-flicker absolute -inset-[38%] rounded-full"
              />

              {/* Outer dark crimson volcanic ring & curling dragon-flame licks */}
              <svg
                viewBox="0 0 120 120"
                className="animate-fireball-spin absolute -inset-[10%] h-[120%] w-[120%] drop-shadow-[0_0_20px_rgba(220,38,38,0.95)]"
              >
                <path
                  d="M60 2 C66 20 79 14 82 28 C96 22 92 40 108 42 C100 56 116 62 104 74 C112 88 92 86 92 102 C76 96 72 114 60 104 C48 114 44 96 28 102 C28 86 8 88 16 74 C4 62 20 56 12 42 C28 40 24 22 38 28 C41 14 54 20 60 2 Z"
                  fill={fb.isBossFire ? '#7F1D1D' : '#991B1B'}
                />
                <path
                  d="M60 12 C66 28 78 24 80 38 C94 34 88 50 102 52 C92 64 104 72 90 80 C94 92 78 90 74 102 C64 94 56 94 46 102 C42 90 26 92 30 80 C16 72 28 64 18 52 C32 50 26 34 40 38 C42 24 54 28 60 12 Z"
                  fill="#DC2626"
                />
              </svg>

              {/* Secondary counter-rotating blazing orange flame tongues */}
              <svg
                viewBox="0 0 120 120"
                className="animate-fireball-spin-reverse relative h-full w-full drop-shadow-[0_0_18px_rgba(249,115,22,0.95)]"
              >
                <path
                  d="M60 8 L69 30 L92 20 L84 44 L110 52 L88 68 L98 92 L74 86 L68 112 L52 94 L32 108 L36 82 L12 82 L28 62 L10 44 L36 42 L34 18 L54 30 Z"
                  fill="#F97316"
                />
                <path
                  d="M60 22 C72 30 88 42 86 60 C84 78 72 92 60 96 C48 92 36 78 34 60 C32 42 48 30 60 22 Z"
                  fill="#FBBF24"
                />
                {/* Writhing inner plasma ribbons */}
                <path
                  d="M60 28 C74 36 78 58 64 72 C52 84 44 66 50 50 C54 40 58 34 60 28 Z"
                  fill="#FEF08A"
                  opacity="0.88"
                />
              </svg>

              {/* Bright incandescent white-gold dragon magma nucleus */}
              <div
                style={{
                  background:
                    'radial-gradient(circle at 46% 44%, #FFFFFF 0%, #FFFFFF 18%, #FEF08A 42%, #F97316 74%, rgba(234,88,12,0) 100%)',
                }}
                className="animate-fireball-flicker absolute inset-[26%] rounded-full shadow-[0_0_24px_rgba(255,255,255,0.9)]"
              />

              {/* 12 streaking molten sparks & cinders peeling off the dragon fireball */}
              {EMBER_ANGLES.map((ang, i) => (
                <span
                  key={ang}
                  style={
                    {
                      '--ang': `${ang}deg`,
                      '--dist': `${-Math.round(sizePx * (0.58 + (i % 3) * 0.18))}px`,
                      animationDelay: `${(i * 42) % 420}ms`,
                      width: `${Math.max(2.5, sizePx * 0.032)}px`,
                      height: `${Math.max(7, sizePx * 0.11)}px`,
                    } as React.CSSProperties
                  }
                  className="animate-ember-streak pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-t from-[#EA580C] via-[#FBBF24] to-[#FFFFFF] shadow-[0_0_6px_rgba(251,146,60,0.95)]"
                />
              ))}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

interface DodgeControlsProps {
  playerLane: number; // -1..+1
  movingDir: -1 | 0 | 1;
  dangerSide: 'left' | 'right' | 'center' | null;
  onMoveStart: (dir: -1 | 1, pointerId: number) => void;
  onMoveEnd: (pointerId: number) => void;
}

/**
 * Compact PUBG-style Left/Right tactical dodge buttons with a live position indicator
 * so the player can step away from incoming zombie dragon fire while still aiming & shooting.
 */
export const DodgeControls: React.FC<DodgeControlsProps> = ({
  playerLane,
  movingDir,
  dangerSide,
  onMoveStart,
  onMoveEnd,
}) => {
  const dotPct = ((playerLane + 1) / 2) * 100;
  const urgeLeft = dangerSide === 'right' || dangerSide === 'center';
  const urgeRight = dangerSide === 'left' || dangerSide === 'center';

  return (
    <div
      className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/15 bg-[#0B0D16]/78 p-1 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Dodge left"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onMoveStart(-1, e.pointerId);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onMoveEnd(e.pointerId);
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          onMoveEnd(e.pointerId);
        }}
        className={`flex h-9 w-9 touch-manipulation items-center justify-center rounded-xl border transition-all active:scale-90 sm:h-10 sm:w-10 ${
          movingDir === -1
            ? 'border-[#38BDF8] bg-[#0284C7] text-white shadow-[0_0_14px_rgba(56,189,248,0.65)]'
            : urgeLeft
            ? 'animate-pulse border-[#FB923C] bg-[#7C2D12]/80 text-[#FED7AA]'
            : 'border-white/15 bg-[#161B2D] text-[#E2E8F0]'
        }`}
      >
        <ChevronLeft className="h-5 w-5 stroke-[2.8]" />
      </button>

      {/* Tiny 3-zone lane track showing where you're standing */}
      <div className="flex w-10 flex-col items-center gap-1 px-0.5 sm:w-12">
        <span className="text-[7px] font-extrabold uppercase tracking-wider text-[#9CA6C2]">
          {dangerSide ? 'DODGE' : 'MOVE'}
        </span>
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <span
            style={{ left: `${dotPct}%` }}
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/90 shadow-sm transition-all duration-75 ${
              dangerSide ? 'bg-[#FB923C]' : 'bg-[#38BDF8]'
            }`}
          />
        </div>
      </div>

      <button
        type="button"
        aria-label="Dodge right"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onMoveStart(1, e.pointerId);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onMoveEnd(e.pointerId);
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          onMoveEnd(e.pointerId);
        }}
        className={`flex h-9 w-9 touch-manipulation items-center justify-center rounded-xl border transition-all active:scale-90 sm:h-10 sm:w-10 ${
          movingDir === 1
            ? 'border-[#38BDF8] bg-[#0284C7] text-white shadow-[0_0_14px_rgba(56,189,248,0.65)]'
            : urgeRight
            ? 'animate-pulse border-[#FB923C] bg-[#7C2D12]/80 text-[#FED7AA]'
            : 'border-white/15 bg-[#161B2D] text-[#E2E8F0]'
        }`}
      >
        <ChevronRight className="h-5 w-5 stroke-[2.8]" />
      </button>
    </div>
  );
};

interface BurnAndDodgeOverlaysProps {
  burnFlashKey: number;
  dodgeFlash: { key: number; side: 'left' | 'right' } | null;
  dangerFireball: boolean;
}

/**
 * Full-screen blazing scorch flash when hit by dragon fire, side edge whoosh
 * when successfully dodging, and a crisp top warning badge while fire approaches.
 */
export const BurnAndDodgeOverlays: React.FC<BurnAndDodgeOverlaysProps> = ({
  burnFlashKey,
  dodgeFlash,
  dangerFireball,
}) => (
  <>
    {dangerFireball && (
      <div className="pointer-events-none fixed left-1/2 top-14 z-[38] flex -translate-x-1/2 animate-pulse items-center gap-1.5 rounded-xl border border-[#FB923C]/85 bg-[#7C2D12]/90 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#FFEDD5] shadow-[0_0_24px_rgba(249,115,22,0.75)] sm:top-16 sm:text-[11px]">
        <Flame className="h-3.5 w-3.5 fill-[#FDE047] text-[#FDE047]" />
        <span>DRAGON FIRE · MOVE!</span>
      </div>
    )}

    {burnFlashKey > 0 && (
      <div
        key={burnFlashKey}
        style={{
          background:
            'radial-gradient(circle at 50% 55%, rgba(251,146,60,0.42) 0%, rgba(234,88,12,0.68) 46%, rgba(127,29,29,0.92) 100%)',
        }}
        className="animate-burn-flash pointer-events-none fixed inset-0 z-[29]"
      />
    )}

    {dodgeFlash && (
      <div
        key={dodgeFlash.key}
        style={{
          background:
            dodgeFlash.side === 'left'
              ? 'linear-gradient(90deg, rgba(251,146,60,0.68) 0%, rgba(251,146,60,0) 38%)'
              : 'linear-gradient(270deg, rgba(251,146,60,0.68) 0%, rgba(251,146,60,0) 38%)',
        }}
        className="animate-dodge-whoosh pointer-events-none fixed inset-0 z-[28]"
      />
    )}
  </>
);
