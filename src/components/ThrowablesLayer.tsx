import React, { useEffect, useState } from 'react';
import { Bomb, CloudFog, Crosshair, RotateCcw } from 'lucide-react';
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
}

export interface ActiveFragExplosion {
  id: number;
  xPct: number;
  yPct: number;
  startedAtMs: number;
}

export interface ActiveSmokeCloud {
  id: number;
  xPct: number;
  yPct: number;
  radiusPct: number;
  startedAtMs: number;
  endsAtMs: number;
}

export const SMOKE_CLOUD_DURATION_MS = 8600;
export const FRAG_FLIGHT_MS = 560;
export const FRAG_FUSE_MS = 460;
export const SMOKE_FLIGHT_MS = 520;
export const THROW_COOLDOWN_MS = 1800;

const EMBER_ANGLES = [0, 28, 56, 84, 118, 148, 178, 210, 240, 272, 304, 334];

const SMOKE_PUFFS: Array<{
  dx: number;
  dy: number;
  size: number;
  driftX: number;
  driftY: number;
  tone: string;
  delayMs: number;
}> = [
  { dx: 0, dy: 0, size: 220, driftX: 0, driftY: -10, tone: 'rgba(226,232,240,0.92)', delayMs: 0 },
  { dx: -68, dy: 12, size: 195, driftX: -24, driftY: -16, tone: 'rgba(203,213,225,0.88)', delayMs: 90 },
  { dx: 66, dy: 10, size: 190, driftX: 26, driftY: -14, tone: 'rgba(218,224,234,0.88)', delayMs: 140 },
  { dx: -34, dy: -46, size: 185, driftX: -14, driftY: -22, tone: 'rgba(241,245,249,0.9)', delayMs: 190 },
  { dx: 38, dy: -42, size: 175, driftX: 16, driftY: -24, tone: 'rgba(226,232,240,0.86)', delayMs: 250 },
  { dx: -92, dy: -22, size: 160, driftX: -30, driftY: -12, tone: 'rgba(186,196,210,0.82)', delayMs: 310 },
  { dx: 92, dy: -20, size: 165, driftX: 32, driftY: -12, tone: 'rgba(198,208,220,0.84)', delayMs: 360 },
  { dx: 0, dy: 34, size: 210, driftX: 4, driftY: -6, tone: 'rgba(176,186,202,0.85)', delayMs: 220 },
  { dx: -48, dy: 42, size: 170, driftX: -18, driftY: -4, tone: 'rgba(164,174,190,0.8)', delayMs: 420 },
  { dx: 52, dy: 40, size: 172, driftX: 20, driftY: -6, tone: 'rgba(172,182,198,0.82)', delayMs: 460 },
];

export const ThrowablesVfxLayer: React.FC<{
  flights: ActiveThrowableFlight[];
  explosions: ActiveFragExplosion[];
  smokes: ActiveSmokeCloud[];
}> = ({ flights, explosions, smokes }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (flights.length === 0) return;
    let raf = 0;
    const step = () => {
      setTick((n) => (n + 1) % 100000);
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [flights.length]);

  const now = Date.now();

  return (
    <div className="pointer-events-none fixed inset-0 z-[29] overflow-hidden">
      {/* Dense PUBG-style billowing tactical smoke clouds */}
      {smokes.map((s) => (
        <div
          key={`smk_${s.id}`}
          style={{ left: `${s.xPct}%`, top: `${s.yPct}%` }}
          className="pointer-events-none absolute"
        >
          {/* Thick opaque base core fog */}
          <div
            style={{
              width: '300px',
              height: '220px',
              background:
                'radial-gradient(ellipse at center, rgba(226,232,240,0.95) 0%, rgba(196,206,220,0.86) 36%, rgba(148,163,184,0.52) 66%, rgba(100,116,139,0) 100%)',
            }}
            className="animate-smoke-billow absolute left-0 top-0 rounded-full will-change-transform"
          />
          {SMOKE_PUFFS.map((p, idx) => (
            <div
              key={idx}
              style={
                {
                  left: `${p.dx}px`,
                  top: `${p.dy}px`,
                  width: `${p.size}px`,
                  height: `${p.size * 0.86}px`,
                  background: `radial-gradient(circle at 46% 42%, ${p.tone} 0%, rgba(180,192,208,0.68) 44%, rgba(120,134,154,0) 76%)`,
                  animationDelay: `${p.delayMs}ms`,
                  '--drift-x': `${p.driftX}px`,
                  '--drift-y': `${p.driftY}px`,
                } as React.CSSProperties
              }
              className="animate-smoke-drift absolute rounded-full will-change-transform"
            />
          ))}
          {/* Subtle smoke canister ember at ground center */}
          <div
            style={{
              width: '38px',
              height: '12px',
              background:
                'radial-gradient(ellipse at center, rgba(251,146,60,0.65) 0%, rgba(120,134,154,0) 75%)',
              transform: 'translate(-50%, 34px)',
            }}
            className="absolute animate-pulse rounded-full"
          />
        </div>
      ))}

      {/* M67 Frag Grenade fiery detonation, shockwave & flying embers */}
      {explosions.map((ex) => (
        <div
          key={`exp_${ex.id}`}
          style={{ left: `${ex.xPct}%`, top: `${ex.yPct}%` }}
          className="pointer-events-none absolute"
        >
          {/* Blinding core flash */}
          <div
            style={{
              width: '180px',
              height: '180px',
              background:
                'radial-gradient(circle, rgba(255,253,230,1) 0%, rgba(254,215,102,0.95) 26%, rgba(249,115,22,0.65) 56%, rgba(239,68,68,0) 80%)',
            }}
            className="animate-frag-flash absolute rounded-full will-change-transform"
          />
          {/* Expanding pressure shockwave ring */}
          <div
            style={{
              width: '110px',
              height: '110px',
              borderColor: 'rgba(255,237,213,0.9)',
              boxShadow: '0 0 28px rgba(249,115,22,0.85), inset 0 0 18px rgba(251,191,36,0.6)',
            }}
            className="animate-frag-shockwave absolute rounded-full border-4 will-change-transform"
          />
          {/* Rising fireball + soot mushroom plume */}
          <div
            style={{
              width: '165px',
              height: '175px',
              background:
                'radial-gradient(circle at 50% 62%, rgba(255,244,196,0.98) 0%, rgba(249,115,22,0.95) 28%, rgba(185,28,28,0.82) 52%, rgba(30,27,26,0.85) 72%, rgba(15,12,12,0) 92%)',
            }}
            className="animate-frag-fireball absolute rounded-full will-change-transform"
          />
          {/* Flying hot shrapnel embers */}
          {EMBER_ANGLES.map((deg, idx) => {
            const rad = (deg * Math.PI) / 180;
            const dist = 78 + (idx % 3) * 34;
            const tx = Math.round(Math.cos(rad) * dist);
            const ty = Math.round(Math.sin(rad) * dist - 22);
            return (
              <span
                key={idx}
                style={
                  {
                    width: idx % 2 === 0 ? '8px' : '5px',
                    height: idx % 2 === 0 ? '8px' : '5px',
                    backgroundColor: idx % 3 === 0 ? '#FEF08A' : idx % 2 === 0 ? '#FB923C' : '#EF4444',
                    boxShadow: '0 0 10px rgba(251,146,60,0.95)',
                    '--ember-x': `${tx}px`,
                    '--ember-y': `${ty}px`,
                  } as React.CSSProperties
                }
                className="animate-frag-ember absolute rounded-full will-change-transform"
              />
            );
          })}
        </div>
      ))}

      {/* Arcing flying frag grenade / smoke canister */}
      {flights.map((f) => {
        const rawT = Math.max(0, Math.min(1, (now - f.startedAtMs) / Math.max(1, f.durationMs)));
        const arcY = -Math.sin(rawT * Math.PI) * 18;
        const curX = f.fromXPct + (f.toXPct - f.fromXPct) * rawT;
        const curY = f.fromYPct + (f.toYPct - f.fromYPct) * rawT + arcY;
        const waitingFuse = rawT >= 1 && f.kind === 'frag';
        const blinkFast = waitingFuse && f.fuseEndMs ? f.fuseEndMs - now < 230 : false;

        return (
          <div
            key={`flt_${f.id}`}
            style={{
              left: `${curX}%`,
              top: `${curY}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute"
          >
            {waitingFuse ? (
              <div className="relative flex flex-col items-center">
                <div
                  className={`h-8 w-8 rounded-full border-2 ${
                    blinkFast
                      ? 'animate-ping border-[#EF4444] bg-[#EF4444]/40'
                      : 'animate-pulse border-[#F59E0B] bg-[#F59E0B]/25'
                  }`}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <svg viewBox="0 0 28 28" className="h-5 w-5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                    <rect x="11" y="2" width="6" height="4" rx="1" fill="#CBD5E1" />
                    <path d="M15 3 L20 5 L21 10" stroke="#94A3B8" strokeWidth="1.6" fill="none" />
                    <ellipse cx="14" cy="15.5" rx="7.5" ry="8.5" fill="#3F4D34" stroke="#1C2416" strokeWidth="1.5" />
                    <line x1="7" y1="15.5" x2="21" y2="15.5" stroke="#FBBF24" strokeWidth="1.6" />
                    <circle cx="14" cy="15.5" r="2.2" fill={blinkFast ? '#EF4444' : '#FBBF24'} />
                  </svg>
                </div>
              </div>
            ) : (
              <div className="animate-throw-spin relative">
                {f.kind === 'frag' ? (
                  <svg viewBox="0 0 28 28" className="h-7 w-7 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
                    <rect x="11" y="2" width="6" height="4" rx="1" fill="#CBD5E1" />
                    <ellipse cx="14" cy="15.5" rx="7.5" ry="8.5" fill="#46573A" stroke="#1C2416" strokeWidth="1.5" />
                    <line x1="7" y1="15.5" x2="21" y2="15.5" stroke="#FBBF24" strokeWidth="1.8" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 28 32" className="h-7 w-7 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
                    <rect x="10" y="2" width="8" height="4" rx="1" fill="#94A3B8" />
                    <rect x="7" y="6" width="14" height="20" rx="3" fill="#475569" stroke="#1E293B" strokeWidth="1.5" />
                    <rect x="7" y="13" width="14" height="5" fill="#E2E8F0" />
                    <rect x="7" y="22" width="14" height="2.5" fill="#38BDF8" />
                  </svg>
                )}
              </div>
            )}
          </div>
        );
      })}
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
  onThrowFrag: () => void;
  onThrowSmoke: () => void;
}> = ({ fragCount, smokeCount, cooldownActive, disabled, onThrowFrag, onThrowSmoke }) => {
  return (
    <div
      className="pointer-events-auto flex items-center gap-1.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Frag Grenade ("BOM") button */}
      <button
        type="button"
        disabled={disabled || cooldownActive || fragCount <= 0}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!disabled && !cooldownActive && fragCount > 0) onThrowFrag();
        }}
        aria-label="Throw frag bomb"
        className={`relative flex h-11 w-11 touch-manipulation flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-90 sm:h-12 sm:w-12 ${
          fragCount > 0 && !cooldownActive && !disabled
            ? 'border-[#F97316] bg-[#3B1508]/88 text-[#FDBA74] shadow-[0_0_16px_rgba(249,115,22,0.42)]'
            : 'border-white/15 bg-[#0B0D16]/75 text-[#6B7280] opacity-55'
        }`}
      >
        <Bomb className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        <span className="mt-0.5 text-[7px] font-black uppercase leading-none tracking-wider">
          BOM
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
        disabled={disabled || cooldownActive || smokeCount <= 0}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!disabled && !cooldownActive && smokeCount > 0) onThrowSmoke();
        }}
        aria-label="Throw smoke gas grenade"
        className={`relative flex h-11 w-11 touch-manipulation flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-90 sm:h-12 sm:w-12 ${
          smokeCount > 0 && !cooldownActive && !disabled
            ? 'border-[#CBD5E1] bg-[#1E293B]/90 text-[#F1F5F9] shadow-[0_0_16px_rgba(203,213,225,0.36)]'
            : 'border-white/15 bg-[#0B0D16]/75 text-[#6B7280] opacity-55'
        }`}
      >
        <CloudFog className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        <span className="mt-0.5 text-[7px] font-black uppercase leading-none tracking-wider">
          GAS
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
      {/* Top row: Scope + Reload buttons clustered right above FIRE thumb zone */}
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

      {/* Main PUBG-style Fire Thumb Button (multi-touch safe) */}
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
    </div>
  );
};
