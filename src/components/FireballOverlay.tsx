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
  playerLane: number
) {
  const rawP = Math.max(0, Math.min(1, (nowMs - fb.startedAtMs) / Math.max(1, fb.flightMs)));
  // Perspective acceleration: tiny & slow far away -> huge & fast near face
  const ease = rawP * rawP * 0.72 + rawP * 0.28;
  const startScreenX = fb.startWorldXPct - playerLane * 16;
  const laneDeltaPct = (fb.targetLaneOffset - playerLane) * 32;
  const endX = 50 + laneDeltaPct;
  const xPct = startScreenX + (endX - startScreenX) * ease;
  const yPct = fb.startYPct + (58 - fb.startYPct) * ease;
  const sizePx = 18 + ease * (fb.isBossFire ? 156 : 122);
  return { rawP, ease, xPct, yPct, sizePx, endX };
}

interface ZombieFireballLayerProps {
  fireballs: ZombieFireball[];
  playerLane: number;
  nowMs: number;
}

/**
 * Renders detailed multi-layered approaching fireballs thrown by distant zombies & bosses.
 * Each fireball starts tiny at the horizon and grows huge as it races straight toward you.
 */
export const ZombieFireballLayer: React.FC<ZombieFireballLayerProps> = ({
  fireballs,
  playerLane,
  nowMs,
}) => {
  if (fireballs.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-[24] overflow-hidden">
      {fireballs.map((fb) => {
        const { rawP, xPct, yPct, sizePx } = getFireballScreenState(fb, nowMs, playerLane);
        const dangerous = Math.abs(fb.targetLaneOffset - playerLane) <= 0.42;
        const tailLen = Math.max(18, sizePx * 0.78);

        return (
          <React.Fragment key={fb.id}>
            {/* Approaching fiery warning ring directly on your screen as it gets close */}
            {dangerous && rawP > 0.38 && (
              <div
                style={{
                  left: `${xPct}%`,
                  top: `${yPct}%`,
                  width: `${sizePx * 1.48}px`,
                  height: `${sizePx * 1.48}px`,
                  opacity: Math.min(0.85, (rawP - 0.35) * 1.4),
                  transform: 'translate(-50%, -50%)',
                }}
                className="pointer-events-none absolute rounded-full border-2 border-dashed border-[#FB923C]/90 shadow-[0_0_24px_rgba(249,115,22,0.55)]"
              />
            )}

            {/* Trailing ember haze wake behind the approaching fireball */}
            <div
              style={{
                left: `${xPct}%`,
                top: `${Math.max(8, yPct - (1 - rawP) * 2.5)}%`,
                width: `${sizePx * 0.65}px`,
                height: `${tailLen}px`,
                transform: 'translate(-50%, -72%)',
                opacity: Math.min(0.75, 0.3 + rawP * 0.5),
                background:
                  'radial-gradient(ellipse at 50% 80%, rgba(251,146,60,0.85) 0%, rgba(220,38,38,0.45) 45%, rgba(0,0,0,0) 80%)',
              }}
              className="pointer-events-none absolute rounded-full"
            />

            {/* Main growing blazing fireball */}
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
              {/* Soft outer heat bloom halo */}
              <div
                style={{
                  background: fb.isBossFire
                    ? 'radial-gradient(circle, rgba(254,215,170,0.95) 0%, rgba(249,115,22,0.75) 36%, rgba(185,28,28,0.4) 68%, rgba(0,0,0,0) 86%)'
                    : 'radial-gradient(circle, rgba(254,240,138,0.9) 0%, rgba(249,115,22,0.68) 38%, rgba(153,27,27,0.34) 68%, rgba(0,0,0,0) 86%)',
                }}
                className="animate-fireball-flicker absolute -inset-[26%] rounded-full"
              />

              {/* Swirling jagged outer flame corona */}
              <svg
                viewBox="0 0 100 100"
                className="animate-fireball-spin relative h-full w-full drop-shadow-[0_0_18px_rgba(249,115,22,0.95)]"
              >
                <path
                  d="M50 4 L60 22 L80 14 L74 34 L95 40 L79 56 L92 74 L70 74 L68 95 L50 82 L32 95 L30 74 L8 74 L21 56 L5 40 L26 34 L20 14 L40 22 Z"
                  fill={fb.isBossFire ? '#B91C1C' : '#DC2626'}
                />
                <path
                  d="M50 14 L58 30 L74 26 L68 42 L84 48 L70 60 L76 76 L58 72 L50 86 L42 72 L24 76 L30 60 L16 48 L32 42 L26 26 L42 30 Z"
                  fill="#F97316"
                />
              </svg>

              {/* Bright golden-yellow inner magma core */}
              <div
                style={{
                  background:
                    'radial-gradient(circle at 46% 44%, #FFFFFF 0%, #FEF08A 28%, #FBBF24 58%, #EA580C 88%, rgba(234,88,12,0) 100%)',
                }}
                className="animate-fireball-flicker absolute inset-[22%] rounded-full shadow-[0_0_20px_rgba(254,240,138,0.95)]"
              />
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
 * so the player can step away from incoming zombie fireballs while still aiming & shooting.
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
 * Full-screen blazing scorch flash when hit by a fireball, side edge whoosh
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
        <span>FIRE INCOMING · MOVE!</span>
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
