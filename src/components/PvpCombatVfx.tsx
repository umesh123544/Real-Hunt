import React from 'react';
import { Check, Coins, Lock, Volume2, X } from 'lucide-react';
import { PVP_WEAPONS, PVP_WEAPON_ORDER, PvpWeaponId } from '../lib/pvpWeapons';
import { WeaponIconSvg } from './PvpWeaponGraphics';
import { soundEngine } from '../lib/audio';

export interface BloodBurst {
  id: number;
  xPct: number;
  yPct: number;
  crit: boolean;
  scale: number;
  rotation: number;
}

export interface TracerBurst {
  id: number;
  angles: number[];
  color: string;
  glow: string;
  widthPx: number;
}

export interface ShellEject {
  id: number;
  color: string;
  isShotgun: boolean;
}

export interface SparkBurst {
  id: number;
  xPct: number;
  yPct: number;
}

interface BloodSplatterLayerProps {
  bursts: BloodBurst[];
  sparks: SparkBurst[];
}

/**
 * Renders directional crimson blood splatter bursts right on the hit enemy
 * (or blue metallic sparks when blocked by an active shield).
 */
export const BloodSplatterLayer: React.FC<BloodSplatterLayerProps> = ({
  bursts,
  sparks,
}) => (
  <div className="pointer-events-none absolute inset-0 z-[25] overflow-hidden">
    {bursts.map((b) => (
      <div
        key={b.id}
        style={{
          left: `${b.xPct}%`,
          top: `${b.yPct}%`,
        }}
        className="animate-blood-splash absolute h-36 w-36 sm:h-44 sm:w-44"
      >
        <svg
          viewBox="0 0 180 180"
          style={{
            transform: `rotate(${b.rotation}deg) scale(${b.scale * (b.crit ? 1.32 : 1)})`,
            filter: b.crit
              ? 'drop-shadow(0 0 14px rgba(220,38,38,0.85))'
              : 'drop-shadow(0 0 8px rgba(153,27,27,0.75))',
          }}
          className="h-full w-full"
        >
          {/* Dark arterial core splash */}
          <path
            d="M90 62 C102 48 118 52 114 70 C130 66 138 82 122 92 C136 104 128 122 110 112 C106 132 88 134 82 114 C64 126 48 112 62 96 C46 86 52 68 70 72 C68 54 80 50 90 62 Z"
            fill="#7F1D1D"
            opacity="0.92"
          />
          {/* Vivid fresh crimson spray */}
          <path
            d="M92 70 C100 58 112 64 108 76 C122 76 124 88 112 94 C122 106 112 116 100 106 C96 122 84 120 82 106 C68 112 60 100 72 90 C60 80 68 70 80 74 Z"
            fill="#DC2626"
          />
          <circle cx="90" cy="88" r={b.crit ? 16 : 11} fill="#EF4444" opacity="0.88" />
          {/* Flying blood droplets radiating outward */}
          <circle cx="42" cy="48" r="5" fill="#991B1B" />
          <circle cx="28" cy="72" r="3.5" fill="#DC2626" />
          <circle cx="136" cy="42" r="6" fill="#B91C1C" />
          <circle cx="154" cy="74" r="3.8" fill="#EF4444" />
          <circle cx="144" cy="126" r="5.5" fill="#991B1B" />
          <circle cx="118" cy="150" r="4" fill="#DC2626" />
          <circle cx="56" cy="142" r="6.2" fill="#7F1D1D" />
          <circle cx="34" cy="116" r="3.6" fill="#DC2626" />
          <circle cx="94" cy="28" r="4.8" fill="#B91C1C" />
          <circle cx="72" cy="158" r="3" fill="#991B1B" />
          {/* Streak droplets */}
          <ellipse cx="142" cy="96" rx="12" ry="3.5" transform="rotate(14 142 96)" fill="#B91C1C" />
          <ellipse cx="44" cy="94" rx="11" ry="3" transform="rotate(-18 44 94)" fill="#991B1B" />
          <ellipse cx="88" cy="146" rx="3.5" ry="13" fill="#991B1B" />
          {b.crit && (
            <>
              <circle cx="22" cy="36" r="4.2" fill="#EF4444" />
              <circle cx="158" cy="32" r="5" fill="#DC2626" />
              <circle cx="164" cy="114" r="4.5" fill="#991B1B" />
              <circle cx="20" cy="138" r="4.5" fill="#B91C1C" />
            </>
          )}
        </svg>
      </div>
    ))}

    {/* Blue shield ricochet sparks */}
    {sparks.map((s) => (
      <div
        key={s.id}
        style={{ left: `${s.xPct}%`, top: `${s.yPct}%` }}
        className="animate-collect-ring absolute h-20 w-20 rounded-full border-2 border-[#60A5FA] shadow-[0_0_24px_rgba(96,165,250,0.85)]"
      />
    ))}
  </div>
);

interface SelfBloodOverlayProps {
  hitIntensity: number; // 0 = off, >0 = active flash
  hpRatio: number; // 0..1
}

/**
 * Full-screen crimson blood vignette & corner splatters when YOU take gunfire
 * or drop to critical health.
 */
export const SelfBloodOverlay: React.FC<SelfBloodOverlayProps> = ({
  hitIntensity,
  hpRatio,
}) => {
  const lowHpAlpha = hpRatio < 0.45 ? Math.min(0.68, (0.45 - hpRatio) * 1.4) : 0;
  const showFlash = hitIntensity > 0;
  if (!showFlash && lowHpAlpha <= 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[25] overflow-hidden">
      {/* Radial crimson vignette */}
      <div
        style={{
          opacity: Math.max(showFlash ? 0.92 : 0, lowHpAlpha),
          background:
            'radial-gradient(circle at 50% 50%, rgba(127,29,29,0) 34%, rgba(153,27,27,0.52) 72%, rgba(127,29,29,0.92) 100%)',
        }}
        className={`absolute inset-0 transition-opacity duration-200 ${
          !showFlash && hpRatio < 0.3 ? 'animate-pulse' : ''
        }`}
      />

      {/* Corner & edge blood splatter drips when actually hit */}
      {showFlash && (
        <svg
          viewBox="0 0 800 400"
          preserveAspectRatio="none"
          className="animate-blood-drip absolute inset-0 h-full w-full"
        >
          {/* Top-left blood splash */}
          <path
            d="M0 0 H180 C150 28 122 18 106 54 C94 82 82 40 62 72 C42 104 34 62 0 120 Z"
            fill="#991B1B"
            opacity="0.82"
          />
          <circle cx="136" cy="56" r="10" fill="#DC2626" opacity="0.85" />
          <circle cx="188" cy="24" r="6" fill="#7F1D1D" opacity="0.8" />
          {/* Top-right blood splash */}
          <path
            d="M800 0 H610 C642 30 676 18 696 64 C710 96 728 48 748 92 C764 128 778 86 800 132 Z"
            fill="#7F1D1D"
            opacity="0.84"
          />
          <circle cx="654" cy="48" r="8" fill="#DC2626" opacity="0.82" />
          {/* Bottom-left blood pool */}
          <path
            d="M0 400 V290 C28 310 52 332 76 346 C108 364 136 350 176 400 Z"
            fill="#991B1B"
            opacity="0.72"
          />
          {/* Bottom-right blood pool */}
          <path
            d="M800 400 V284 C770 318 742 334 714 352 C684 370 650 360 618 400 Z"
            fill="#7F1D1D"
            opacity="0.76"
          />
          {/* Fresh side drips */}
          <rect x="66" y="0" width="8" height="92" rx="4" fill="#DC2626" opacity="0.72" />
          <rect x="718" y="0" width="10" height="108" rx="5" fill="#DC2626" opacity="0.74" />
          <rect x="380" y="0" width="6" height="58" rx="3" fill="#B91C1C" opacity="0.65" />
        </svg>
      )}
    </div>
  );
};

interface BulletTracersProps {
  tracers: TracerBurst[];
  shells: ShellEject[];
}

export const BulletTracersLayer: React.FC<BulletTracersProps> = ({
  tracers,
  shells,
}) => (
  <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
    {tracers.map((t) =>
      t.angles.map((angleDeg, idx) => (
        <div
          key={`${t.id}-${idx}`}
          style={{
            left: '60%',
            bottom: '18%',
            width: `${t.widthPx}px`,
            background: `linear-gradient(to top, ${t.color} 0%, ${t.glow} 60%, rgba(255,255,255,0) 100%)`,
            boxShadow: `0 0 14px ${t.glow}`,
            transformOrigin: 'bottom center',
            transform: `rotate(${angleDeg}deg)`,
          }}
          className="animate-tracer-fade absolute h-[42vh] rounded-full"
        />
      ))
    )}

    {/* Ejecting brass / shotgun shell casings */}
    {shells.map((s) => (
      <div
        key={s.id}
        style={{
          backgroundColor: s.color,
          boxShadow: '0 0 6px rgba(0,0,0,0.65)',
        }}
        className={`animate-shell-eject absolute bottom-[22%] right-[24%] rounded-[2px] border border-white/40 ${
          s.isShotgun ? 'h-2.5 w-4' : 'h-1.5 w-3.5'
        }`}
      />
    ))}
  </div>
);

export interface WeaponArmoryModalProps {
  selectedId: PvpWeaponId;
  unlockedIds: PvpWeaponId[];
  coins: number;
  onSelect: (id: PvpWeaponId) => void;
  onBuy: (id: PvpWeaponId) => boolean;
  onClose: () => void;
}

const StatBar: React.FC<{ label: string; value: number; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div className="flex items-center gap-2">
    <span className="w-11 text-[9px] font-bold uppercase tracking-wide text-[#9CA6C2]">
      {label}
    </span>
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        style={{ width: `${value}%`, backgroundColor: color }}
        className="h-full rounded-full transition-all duration-200"
      />
    </div>
  </div>
);

export const WeaponArmoryModal: React.FC<WeaponArmoryModalProps> = ({
  selectedId,
  unlockedIds,
  coins,
  onSelect,
  onBuy,
  onClose,
}) => {
  const unlockedSet = new Set<PvpWeaponId>(['pistol', ...unlockedIds]);

  return (
    <div className="pointer-events-auto fixed inset-0 z-[70] flex h-dvh w-screen items-center justify-center bg-[#08090F]/88 p-2.5 pt-safe pb-safe px-safe">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0F1320] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-extrabold text-white sm:text-lg">
              Gun Shop
            </h2>
            <p className="truncate text-[11px] text-[#9CA6C2]">
              Buy &amp; equip guns with unique fire modes, damage &amp; real gunshot audio.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F5B942]/40 bg-[#F5B942]/12 px-3 font-mono text-xs font-extrabold text-[#FFD066] tabular-nums">
              <Coins className="h-3.5 w-3.5" />
              <span>{coins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gun shop"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#161B2D] text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Landscape horizontal-scroll gun cards */}
        <div className="no-scrollbar flex min-h-0 flex-1 gap-2.5 overflow-x-auto p-3 sm:p-3.5">
          {PVP_WEAPON_ORDER.map((id) => {
            const w = PVP_WEAPONS[id];
            const owned = unlockedSet.has(id);
            const active = id === selectedId && owned;
            const canAfford = coins >= w.price;

            return (
              <div
                key={id}
                className={`relative flex w-[186px] shrink-0 flex-col justify-between rounded-2xl border p-2.5 transition-all ${
                  active
                    ? 'border-[#FFD066] bg-[#182036] shadow-[0_0_20px_rgba(245,185,66,0.22)]'
                    : owned
                    ? 'border-white/18 bg-[#121626]'
                    : 'border-white/10 bg-[#0B0D16]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <p className="truncate text-[9px] font-bold uppercase tracking-wider text-[#9CA6C2]">
                        {w.category}
                      </p>
                      <h3 className="truncate font-display text-sm font-bold leading-tight text-white">
                        {w.shortName}
                      </h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[8px] font-extrabold uppercase ${
                        w.auto
                          ? 'bg-[#EF4444]/20 text-[#FCA5A5]'
                          : 'bg-[#3B82F6]/20 text-[#93C5FD]'
                      }`}
                    >
                      {w.auto ? 'AUTO' : 'SEMI'}
                    </span>
                  </div>

                  <div className="my-1.5 flex h-11 items-center justify-center rounded-xl bg-white/[0.04] px-2">
                    <WeaponIconSvg weaponId={id} className="h-9 w-full" />
                  </div>

                  <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-[#CBD2E6]">
                    <span>{w.fireModeLabel}</span>
                    <span style={{ color: w.accentColor }} className="font-bold">
                      {w.damage}/{w.critDamage}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <StatBar label="DMG" value={w.statDamage} color="#EF4444" />
                    <StatBar label="RATE" value={w.statFireRate} color="#F5B942" />
                    <StatBar label="ACC" value={w.statAccuracy} color="#38BDF8" />
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-[#9CA6C2]">
                    {w.description}
                  </p>
                </div>

                <div className="mt-2 flex flex-col gap-1.5 border-t border-white/8 pt-2">
                  <div className="flex items-center justify-between text-[9px] text-[#CBD2E6]">
                    <span className="font-mono">
                      {w.magSize} rnd · {(w.reloadMs / 1000).toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={() => soundEngine.playGunshot(id)}
                      aria-label={`Test ${w.shortName} sound`}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-white/15 bg-[#161B2D] px-1.5 text-[9px] font-bold text-[#FFD066]"
                    >
                      <Volume2 className="h-2.5 w-2.5" />
                      Sound
                    </button>
                  </div>

                  {owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        onSelect(id);
                      }}
                      className={`inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl text-[11px] font-extrabold transition-colors ${
                        active
                          ? 'bg-[#34D399]/20 text-[#6EE7B7] border border-[#34D399]/40'
                          : 'bg-[#1F2740] text-white hover:bg-[#2A3454]'
                      }`}
                    >
                      {active ? (
                        <>
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                          <span>Equipped</span>
                        </>
                      ) : (
                        <span>Equip</span>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        const ok = onBuy(id);
                        if (ok) {
                          soundEngine.playPurchase();
                        }
                      }}
                      className={`inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl text-[11px] font-extrabold transition-colors ${
                        canAfford
                          ? 'bg-[#F5B942] text-[#08090F] hover:bg-[#FFD066]'
                          : 'cursor-not-allowed border border-white/10 bg-[#141826] text-[#7E87A3]'
                      }`}
                    >
                      {canAfford ? (
                        <>
                          <Coins className="h-3 w-3" />
                          <span>Buy · {w.price}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" />
                          <span>{w.price} coins</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 px-4 py-2 sm:px-5">
          <span className="truncate text-[10px] text-[#9CA6C2] sm:text-[11px]">
            Win 1v1 PvP (+180 coins) or play Real Hunt to unlock more guns.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] shrink-0 rounded-xl bg-[#F5B942] px-4 text-xs font-extrabold text-[#08090F]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
