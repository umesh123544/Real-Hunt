import React from 'react';
import { Check, Coins, Crosshair, Lock, Volume2, X } from 'lucide-react';
import { PVP_WEAPONS, PVP_WEAPON_ORDER, PvpWeaponId } from '../lib/pvpWeapons';
import { WeaponIconSvg } from './PvpWeaponGraphics';
import { ShopGunPreview3D } from './ShopGunPreview3D';
import { soundEngine } from '../lib/audio';

export interface BloodBurst {
  id: number;
  xPct: number;
  yPct: number;
  crit: boolean;
  scale: number;
  rotation: number;
  weaponId?: PvpWeaponId;
  tone?: 'crimson' | 'toxic';
  chunks?: boolean;
}

export interface TracerBurst {
  id: number;
  angles: number[];
  color: string;
  glow: string;
  widthPx: number;
  fromXPct?: number;
  fromYPct?: number;
  toXPct?: number;
  toYPct?: number;
  weaponId?: PvpWeaponId;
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

const BLOOD_WEAPON_PROFILES: Record<
  PvpWeaponId,
  {
    scaleMult: number;
    mistPx: number;
    critMistPx: number;
    splashMs: number;
    mistMs: number;
    dripMs: number;
    dripLens: [string, string, string];
    dripWidths: [string, string, string];
    showExitSpray: boolean;
    dropletMult: number;
    glowAlpha: number;
    mistInnerAlpha: number;
    exitColor: string;
  }
> = {
  smg: {
    scaleMult: 0.66,
    mistPx: 118,
    critMistPx: 168,
    splashMs: 780,
    mistMs: 620,
    dripMs: 880,
    dripLens: ['h-8', 'h-11', 'h-7'],
    dripWidths: ['w-[2.5px]', 'w-[3px]', 'w-[2px]'],
    showExitSpray: false,
    dropletMult: 0.78,
    glowAlpha: 0.56,
    mistInnerAlpha: 0.42,
    exitColor: '#DC2626',
  },
  pistol: {
    scaleMult: 0.8,
    mistPx: 142,
    critMistPx: 196,
    splashMs: 980,
    mistMs: 740,
    dripMs: 1080,
    dripLens: ['h-10', 'h-14', 'h-9'],
    dripWidths: ['w-[3px]', 'w-[3.5px]', 'w-[2.5px]'],
    showExitSpray: false,
    dropletMult: 0.88,
    glowAlpha: 0.64,
    mistInnerAlpha: 0.48,
    exitColor: '#B91C1C',
  },
  rifle: {
    scaleMult: 1.06,
    mistPx: 192,
    critMistPx: 256,
    splashMs: 1360,
    mistMs: 960,
    dripMs: 1460,
    dripLens: ['h-14', 'h-20', 'h-12'],
    dripWidths: ['w-[4px]', 'w-[4px]', 'w-[3px]'],
    showExitSpray: false,
    dropletMult: 1.0,
    glowAlpha: 0.78,
    mistInnerAlpha: 0.56,
    exitColor: '#DC2626',
  },
  lmg: {
    scaleMult: 1.2,
    mistPx: 222,
    critMistPx: 282,
    splashMs: 1460,
    mistMs: 1060,
    dripMs: 1560,
    dripLens: ['h-16', 'h-24', 'h-14'],
    dripWidths: ['w-[4.5px]', 'w-[5px]', 'w-[3.5px]'],
    showExitSpray: false,
    dropletMult: 1.12,
    glowAlpha: 0.84,
    mistInnerAlpha: 0.62,
    exitColor: '#991B1B',
  },
  shotgun: {
    scaleMult: 1.42,
    mistPx: 268,
    critMistPx: 332,
    splashMs: 1620,
    mistMs: 1180,
    dripMs: 1720,
    dripLens: ['h-22', 'h-30', 'h-18'],
    dripWidths: ['w-[5.5px]', 'w-[6.5px]', 'w-[4.5px]'],
    showExitSpray: true,
    dropletMult: 1.26,
    glowAlpha: 0.92,
    mistInnerAlpha: 0.72,
    exitColor: '#7F1D1D',
  },
  m24: {
    scaleMult: 1.32,
    mistPx: 248,
    critMistPx: 312,
    splashMs: 1660,
    mistMs: 1200,
    dripMs: 1760,
    dripLens: ['h-24', 'h-32', 'h-20'],
    dripWidths: ['w-[5px]', 'w-[5.5px]', 'w-[4px]'],
    showExitSpray: true,
    dropletMult: 1.18,
    glowAlpha: 0.9,
    mistInnerAlpha: 0.68,
    exitColor: '#EF4444',
  },
  sniper: {
    scaleMult: 1.62,
    mistPx: 312,
    critMistPx: 382,
    splashMs: 1820,
    mistMs: 1320,
    dripMs: 1920,
    dripLens: ['h-28', 'h-36', 'h-24'],
    dripWidths: ['w-[6px]', 'w-[7px]', 'w-[5px]'],
    showExitSpray: true,
    dropletMult: 1.36,
    glowAlpha: 0.98,
    mistInnerAlpha: 0.8,
    exitColor: '#EF4444',
  },
};

const DROPLET_SPECS: Array<{
  cx: number;
  cy: number;
  r: number;
  color: string;
  rx?: number;
  ry?: number;
  rot?: number;
}> = [
  { cx: 46, cy: 52, r: 5.2, color: '#7F1D1D' },
  { cx: 30, cy: 76, r: 3.4, color: '#B91C1C' },
  { cx: 18, cy: 58, r: 2.2, color: '#991B1B' },
  { cx: 158, cy: 48, r: 5.8, color: '#991B1B' },
  { cx: 178, cy: 84, r: 3.8, color: '#DC2626' },
  { cx: 196, cy: 62, r: 2.4, color: '#7F1D1D' },
  { cx: 172, cy: 146, r: 5.4, color: '#7F1D1D' },
  { cx: 190, cy: 174, r: 2.6, color: '#B91C1C' },
  { cx: 138, cy: 182, r: 4.1, color: '#DC2626' },
  { cx: 64, cy: 172, r: 5.6, color: '#450A0A' },
  { cx: 34, cy: 144, r: 3.6, color: '#B91C1C' },
  { cx: 22, cy: 120, r: 2.1, color: '#EF4444' },
  { cx: 108, cy: 26, r: 4.5, color: '#991B1B' },
  { cx: 82, cy: 18, r: 2.8, color: '#DC2626' },
  { cx: 134, cy: 22, r: 2.5, color: '#7F1D1D' },
  { cx: 86, cy: 192, r: 3.2, color: '#991B1B' },
  { cx: 118, cy: 204, r: 2.1, color: '#450A0A' },
  { cx: 52, cy: 204, r: 2.4, color: '#7F1D1D' },
  { cx: 162, cy: 198, r: 2.7, color: '#B91C1C' },
  // Velocity spray streaks
  { cx: 168, cy: 108, r: 0, rx: 16, ry: 3.2, rot: 14, color: '#991B1B' },
  { cx: 48, cy: 108, r: 0, rx: 14, ry: 2.8, rot: -16, color: '#7F1D1D' },
  { cx: 104, cy: 176, r: 0, rx: 3.2, ry: 17, rot: 2, color: '#7F1D1D' },
  { cx: 148, cy: 68, r: 0, rx: 13, ry: 2.6, rot: -34, color: '#B91C1C' },
  { cx: 66, cy: 62, r: 0, rx: 11, ry: 2.3, rot: 38, color: '#991B1B' },
  { cx: 150, cy: 156, r: 0, rx: 12, ry: 2.5, rot: 42, color: '#450A0A' },
  { cx: 62, cy: 152, r: 0, rx: 11, ry: 2.2, rot: -48, color: '#7F1D1D' },
];

/**
 * Renders ultra-detailed layered crimson blood splatter bursts right on the hit
 * real person — caliber-matched arterial mist cloud, dark clotted core, wet
 * specular sheen, radial spray streaks, dense micro-droplets, and sliding drips.
 */
export const BloodSplatterLayer: React.FC<BloodSplatterLayerProps> = ({
  bursts,
  sparks,
}) => (
  <div className="pointer-events-none absolute inset-0 z-[25] overflow-hidden">
    {bursts.map((b) => {
      const gradCoreId = `bloodCore-${b.id}`;
      const gradBrightId = `bloodBright-${b.id}`;
      const wp = BLOOD_WEAPON_PROFILES[b.weaponId ?? 'rifle'];
      const sizeScale = b.scale * wp.scaleMult * (b.crit ? 1.32 : 1.0);
      const mistSize = b.crit ? wp.critMistPx : wp.mistPx;
      const showExit = b.crit || wp.showExitSpray;
      const isHeavySniper = b.weaponId === 'sniper' || b.weaponId === 'm24';
      const isShotgun = b.weaponId === 'shotgun';
      const isToxic = b.tone === 'toxic';
      const showChunks = Boolean(b.chunks || b.crit || wp.showExitSpray);
      const mistAlpha = b.crit ? Math.min(0.88, wp.mistInnerAlpha + 0.16) : wp.mistInnerAlpha;

      const coreC0 = isToxic ? '#65A30D' : isShotgun ? '#991B1B' : '#B91C1C';
      const coreC1 = isToxic ? '#3F6212' : isShotgun ? '#5C0D0D' : '#7F1D1D';
      const coreC2 = isToxic ? '#1A2E05' : '#2B0404';
      const brightC0 = isToxic ? '#ECFCCB' : isHeavySniper ? '#FCA5A5' : '#F87171';
      const brightC1 = isToxic ? '#A3E635' : isHeavySniper ? '#EF4444' : '#DC2626';
      const brightC2 = isToxic ? '#4D7C0F' : '#7F1D1D';
      const glowRgba = isToxic ? `rgba(132,204,22,${wp.glowAlpha})` : `rgba(185,28,28,${wp.glowAlpha})`;
      const sheenColor = isToxic ? '#ECFCCB' : '#FCA5A5';
      const entryDark = isToxic ? '#1A2E05' : '#2B0404';
      const entryMid = isToxic ? '#84CC16' : '#DC2626';

      return (
        <React.Fragment key={b.id}>
          {/* Layer 1: Expanding arterial crimson or toxic acid vapor mist cloud */}
          <div
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              width: `${mistSize}px`,
              height: `${mistSize}px`,
              animationDuration: `${wp.mistMs}ms`,
              background: isToxic
                ? `radial-gradient(circle, rgba(163,230,53,${mistAlpha}) 0%, rgba(101,163,13,${mistAlpha * 0.72}) 38%, rgba(45,74,10,${mistAlpha * 0.36}) 68%, rgba(26,46,5,0) 88%)`
                : isHeavySniper
                ? `radial-gradient(circle, rgba(239,68,68,${mistAlpha}) 0%, rgba(153,27,27,${mistAlpha * 0.72}) 36%, rgba(69,10,10,${mistAlpha * 0.34}) 64%, rgba(69,10,10,0) 84%)`
                : isShotgun
                ? `radial-gradient(circle, rgba(185,28,28,${mistAlpha}) 0%, rgba(100,15,15,${mistAlpha * 0.78}) 40%, rgba(50,6,6,${mistAlpha * 0.38}) 68%, rgba(50,6,6,0) 86%)`
                : `radial-gradient(circle, rgba(220,38,38,${mistAlpha}) 0%, rgba(127,29,29,${mistAlpha * 0.62}) 42%, rgba(69,10,10,0) 78%)`,
            }}
            className="animate-blood-mist absolute rounded-full"
          />

          {/* Layer 2: Multi-layer organic blood/bile burst + glossy wet core + gore chunks + droplets */}
          <div
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              animationDuration: `${wp.splashMs}ms`,
            }}
            className="animate-blood-splash absolute h-44 w-44 sm:h-56 sm:w-56"
          >
            <svg
              viewBox="0 0 220 220"
              style={{
                transform: `rotate(${b.rotation}deg) scale(${sizeScale})`,
                filter: `drop-shadow(0 0 ${b.crit || isHeavySniper || isToxic ? 22 : 13}px ${glowRgba}) drop-shadow(0 2px ${isHeavySniper || isShotgun ? 7 : 4}px rgba(0,0,0,0.75))`,
              }}
              className="h-full w-full"
            >
              <defs>
                <radialGradient id={gradCoreId} cx="46%" cy="44%" r="58%">
                  <stop offset="0%" stopColor={coreC0} />
                  <stop offset="52%" stopColor={coreC1} />
                  <stop offset="100%" stopColor={coreC2} />
                </radialGradient>
                <radialGradient id={gradBrightId} cx="42%" cy="38%" r="55%">
                  <stop offset="0%" stopColor={brightC0} stopOpacity="0.96" />
                  <stop offset="32%" stopColor={brightC1} />
                  <stop offset="100%" stopColor={brightC2} />
                </radialGradient>
              </defs>

              {/* Deep arterial outer splash */}
              <path
                d="M110 64 C122 36 138 42 132 72 C158 58 178 72 152 94 C188 92 192 114 156 118 C176 142 158 164 132 140 C138 176 112 184 106 148 C84 176 62 162 76 134 C42 146 32 122 64 110 C36 96 42 74 74 86 C64 56 82 42 98 68 C102 52 106 50 110 64 Z"
                fill={`url(#${gradCoreId})`}
                opacity="0.96"
              />

              {/* Mid fresh crimson / acid spray */}
              <path
                d="M110 76 C120 56 136 62 128 84 C148 76 158 92 138 102 C156 116 144 138 124 126 C122 150 100 152 96 128 C76 142 62 124 80 108 C58 96 68 74 92 84 C94 64 104 62 110 76 Z"
                fill={`url(#${gradBrightId})`}
              />

              {/* Dark coagulated entry wound shadow */}
              <ellipse
                cx="110"
                cy="108"
                rx={b.crit || isHeavySniper ? 21 : isShotgun ? 23 : 13}
                ry={b.crit || isHeavySniper ? 18 : isShotgun ? 19 : 11.5}
                fill={entryDark}
                opacity="0.72"
              />
              <circle
                cx="110"
                cy="108"
                r={b.crit || isHeavySniper ? 15 : isShotgun ? 16 : 9}
                fill={entryMid}
                opacity="0.94"
              />

              {/* Glossy wet specular sheen arcs */}
              <path
                d="M98 94 C104 88 114 88 120 93"
                stroke={sheenColor}
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.78"
              />
              <circle cx="101" cy="99" r="2.8" fill="#FFFFFF" opacity="0.72" />
              <circle cx="128" cy="118" r="2.1" fill={sheenColor} opacity="0.64" />

              {/* Scattered droplets & radial velocity streaks */}
              {DROPLET_SPECS.map((d, i) => {
                const fill = isToxic
                  ? i % 3 === 0
                    ? '#A3E635'
                    : i % 3 === 1
                    ? '#65A30D'
                    : '#4D7C0F'
                  : d.color;
                return d.rx && d.ry ? (
                  <ellipse
                    key={i}
                    cx={d.cx}
                    cy={d.cy}
                    rx={d.rx * (isHeavySniper ? 1.24 : wp.dropletMult)}
                    ry={d.ry * (isShotgun ? 1.2 : 1)}
                    transform={`rotate(${d.rot ?? 0} ${d.cx} ${d.cy})`}
                    fill={fill}
                    opacity="0.94"
                  />
                ) : (
                  <circle
                    key={i}
                    cx={d.cx}
                    cy={d.cy}
                    r={d.r * wp.dropletMult * (b.crit ? 1.18 : 1)}
                    fill={fill}
                    opacity="0.95"
                  />
                );
              })}

              {/* Flying clotted flesh chunks, bone splinters & skull fragments! */}
              {showChunks && (
                <>
                  <polygon points="44,34 52,26 58,36 48,42" fill={isToxic ? '#4D7C0F' : '#580A0A'} opacity="0.95" />
                  <polygon points="168,28 179,22 181,34 170,38" fill={isToxic ? '#3F6212' : '#450A0A'} opacity="0.96" />
                  <polygon points="186,162 197,156 194,169 183,169" fill={isToxic ? '#65A30D' : '#691212'} opacity="0.94" />
                  <polygon points="28,154 38,148 35,161 24,158" fill={isToxic ? '#3F6212' : '#4A0808'} opacity="0.94" />
                  {b.crit && (
                    <>
                      {/* Ivory skull / bone shards on headshot */}
                      <polygon points="72,22 81,15 84,26" fill="#E7DFCE" stroke="#7F1D1D" strokeWidth="0.8" />
                      <polygon points="146,16 156,12 152,24" fill="#DDD2BE" stroke="#7F1D1D" strokeWidth="0.8" />
                      <polygon points="196,74 206,70 202,80" fill="#E7DFCE" stroke="#7F1D1D" strokeWidth="0.8" />
                      <polygon points="16,78 26,72 22,84" fill="#DDD2BE" stroke="#7F1D1D" strokeWidth="0.8" />
                    </>
                  )}
                </>
              )}

              {/* High-velocity exit spray for shotgun, M24, AWP, or any headshot */}
              {showExit && (
                <>
                  <ellipse cx="198" cy="94" rx={isHeavySniper ? 22 : 16} ry="3.8" transform="rotate(-8 198 94)" fill={isToxic ? '#A3E635' : wp.exitColor} opacity="0.94" />
                  <ellipse cx="22" cy="104" rx={isHeavySniper ? 20 : 15} ry="3.4" transform="rotate(11 22 104)" fill={isToxic ? '#65A30D' : '#991B1B'} opacity="0.92" />
                  <circle cx="18" cy="36" r={isShotgun ? 6.4 : 5} fill={isToxic ? '#84CC16' : '#B91C1C'} />
                  <circle cx="204" cy="38" r={isHeavySniper ? 6.6 : 5.4} fill={isToxic ? '#A3E635' : wp.exitColor} />
                  <circle cx="206" cy="148" r="5.4" fill={isToxic ? '#4D7C0F' : '#7F1D1D'} />
                  <circle cx="14" cy="166" r="5.6" fill={isToxic ? '#65A30D' : '#991B1B'} />
                  <circle cx="112" cy="10" r="4.5" fill={isToxic ? '#BEF264' : '#EF4444'} />
                  <circle cx="148" cy="212" r="4.2" fill={isToxic ? '#3F6212' : '#7F1D1D'} />
                  <circle cx="64" cy="212" r="4.4" fill={isToxic ? '#65A30D' : '#991B1B'} />
                </>
              )}

              {/* Extra brutal radial tear streaks exclusive to AWP Sniper */}
              {b.weaponId === 'sniper' && (
                <>
                  <ellipse cx="192" cy="48" rx="19" ry="3.0" transform="rotate(-38 192 48)" fill={isToxic ? '#A3E635' : '#EF4444'} opacity="0.9" />
                  <ellipse cx="28" cy="162" rx="19" ry="3.0" transform="rotate(-36 28 162)" fill={isToxic ? '#65A30D' : '#B91C1C'} opacity="0.9" />
                  <ellipse cx="112" cy="18" rx="3.0" ry="17" fill={isToxic ? '#BEF264' : '#DC2626'} opacity="0.92" />
                </>
              )}
            </svg>
          </div>

          {/* Layer 3: Staggered vertical gravity-sliding wet blood / toxic bile drip trails */}
          <div
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              transform: 'translate(-50%, 0)',
            }}
            className="pointer-events-none absolute flex items-start gap-2"
          >
            <span
              style={{ animationDuration: `${wp.dripMs}ms` }}
              className={`animate-blood-slide block rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                isToxic
                  ? 'bg-gradient-to-b from-[#1A2E05] via-[#65A30D] to-[#BEF264]'
                  : 'bg-gradient-to-b from-[#450A0A] via-[#991B1B] to-[#DC2626]'
              } ${b.crit ? 'h-24 w-[5px]' : `${wp.dripLens[0]} ${wp.dripWidths[0]}`}`}
            />
            <span
              style={{ animationDelay: '70ms', animationDuration: `${wp.dripMs + 140}ms` }}
              className={`animate-blood-slide mt-1 block rounded-full ${
                isToxic
                  ? 'bg-gradient-to-b from-[#3F6212] to-[#A3E635]'
                  : 'bg-gradient-to-b from-[#7F1D1D] to-[#B91C1C]'
              } ${b.crit ? 'h-32 w-[6px]' : `${wp.dripLens[1]} ${wp.dripWidths[1]}`}`}
            />
            <span
              style={{ animationDelay: '120ms', animationDuration: `${wp.dripMs - 60}ms` }}
              className={`animate-blood-slide block rounded-full ${
                isToxic
                  ? 'bg-gradient-to-b from-[#1A2E05] via-[#4D7C0F] to-[#D9F99D]'
                  : 'bg-gradient-to-b from-[#450A0A] via-[#7F1D1D] to-[#EF4444]'
              } ${b.crit ? 'h-20 w-[4px]' : `${wp.dripLens[2]} ${wp.dripWidths[2]}`}`}
            />
            {(b.crit || b.chunks) && (
              <>
                <span
                  style={{ animationDelay: '170ms', animationDuration: `${wp.dripMs + 220}ms` }}
                  className={`animate-blood-slide mt-2 block rounded-full ${
                    isToxic
                      ? 'h-28 w-[4px] bg-gradient-to-b from-[#3F6212] to-[#BEF264]'
                      : 'h-28 w-[4px] bg-gradient-to-b from-[#450A0A] to-[#DC2626]'
                  }`}
                />
                <span
                  style={{ animationDelay: '220ms', animationDuration: `${wp.dripMs + 60}ms` }}
                  className={`animate-blood-slide mt-0.5 block rounded-full ${
                    isToxic
                      ? 'h-16 w-[3.5px] bg-gradient-to-b from-[#1A2E05] to-[#A3E635]'
                      : 'h-16 w-[3.5px] bg-gradient-to-b from-[#7F1D1D] to-[#EF4444]'
                  }`}
                />
              </>
            )}
          </div>
        </React.Fragment>
      );
    })}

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
 * Full-screen crimson blood vignette & layered dripping corner splatters
 * when YOU take gunfire or drop to critical health.
 */
export const SelfBloodOverlay: React.FC<SelfBloodOverlayProps> = ({
  hitIntensity,
  hpRatio,
}) => {
  const lowHpAlpha = hpRatio < 0.45 ? Math.min(0.72, (0.45 - hpRatio) * 1.48) : 0;
  const showFlash = hitIntensity > 0;
  if (!showFlash && lowHpAlpha <= 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[25] overflow-hidden">
      {/* Radial crimson vignette */}
      <div
        style={{
          opacity: Math.max(showFlash ? 0.94 : 0, lowHpAlpha),
          background:
            'radial-gradient(circle at 50% 50%, rgba(127,29,29,0) 30%, rgba(153,27,27,0.56) 68%, rgba(69,10,10,0.95) 100%)',
        }}
        className={`absolute inset-0 transition-opacity duration-200 ${
          !showFlash && hpRatio < 0.3 ? 'animate-pulse' : ''
        }`}
      />

      {/* Detailed corner & edge blood splatters with specular droplets & vertical drips */}
      {showFlash && (
        <svg
          viewBox="0 0 800 400"
          preserveAspectRatio="none"
          className="animate-blood-drip absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id="selfBloodTop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#450A0A" />
              <stop offset="60%" stopColor="#991B1B" />
              <stop offset="100%" stopColor="#DC2626" stopOpacity="0.88" />
            </linearGradient>
          </defs>
          {/* Top-left rich splatter */}
          <path
            d="M0 0 H210 C176 28 148 16 128 58 C114 88 94 42 72 78 C46 116 34 64 0 136 Z"
            fill="url(#selfBloodTop)"
            opacity="0.86"
          />
          <circle cx="148" cy="64" r="11" fill="#991B1B" opacity="0.88" />
          <circle cx="150" cy="60" r="3" fill="#FCA5A5" opacity="0.45" />
          <circle cx="204" cy="28" r="6.5" fill="#7F1D1D" opacity="0.82" />
          <circle cx="118" cy="94" r="5" fill="#DC2626" opacity="0.85" />
          {/* Top-right rich splatter */}
          <path
            d="M800 0 H585 C622 32 658 18 680 68 C696 104 720 48 742 98 C762 138 776 86 800 144 Z"
            fill="url(#selfBloodTop)"
            opacity="0.88"
          />
          <circle cx="642" cy="54" r="9.5" fill="#7F1D1D" opacity="0.85" />
          <circle cx="644" cy="50" r="2.6" fill="#FCA5A5" opacity="0.45" />
          <circle cx="598" cy="26" r="5.5" fill="#B91C1C" opacity="0.82" />
          {/* Bottom pools */}
          <path
            d="M0 400 V272 C34 298 62 324 88 340 C122 360 156 346 198 400 Z"
            fill="#7F1D1D"
            opacity="0.78"
          />
          <path
            d="M800 400 V268 C764 306 734 328 704 348 C670 368 638 358 602 400 Z"
            fill="#450A0A"
            opacity="0.82"
          />
          {/* Glossy vertical dripping trails */}
          <rect x="64" y="0" width="9" height="118" rx="4.5" fill="url(#selfBloodTop)" opacity="0.82" />
          <rect x="132" y="0" width="5" height="84" rx="2.5" fill="#B91C1C" opacity="0.78" />
          <rect x="716" y="0" width="11" height="134" rx="5.5" fill="url(#selfBloodTop)" opacity="0.84" />
          <rect x="668" y="0" width="6" height="92" rx="3" fill="#DC2626" opacity="0.78" />
          <rect x="380" y="0" width="7" height="72" rx="3.5" fill="#991B1B" opacity="0.72" />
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
  <div className="pointer-events-none absolute inset-0 z-[23] overflow-hidden">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
      <defs>
        <filter id="tracerGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="0.55" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {tracers.map((t) => {
        const fx = t.fromXPct ?? 63;
        const fy = t.fromYPct ?? 78;
        const tx = t.toXPct ?? 50;
        const ty = t.toYPct ?? 48;
        const isSniper = t.weaponId === 'sniper' || t.weaponId === 'm24';
        const isShotgun = t.weaponId === 'shotgun';

        return t.angles.map((angleDeg, idx) => {
          const rad = (angleDeg * Math.PI) / 180;
          const dx = tx - fx;
          const dy = ty - fy;
          const dist = Math.hypot(dx, dy) || 1;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const rdx = dx * cos - dy * sin;
          const rdy = dx * sin + dy * cos;
          const endX = fx + rdx;
          const endY = fy + rdy;
          const ux = rdx / dist;
          const uy = rdy / dist;
          const tailX = endX - ux * Math.min(dist * 0.92, isSniper ? 32 : isShotgun ? 20 : 24);
          const tailY = endY - uy * Math.min(dist * 0.92, isSniper ? 32 : isShotgun ? 20 : 24);
          const midX = endX - ux * Math.min(dist * 0.5, isSniper ? 14 : 9);
          const midY = endY - uy * Math.min(dist * 0.5, isSniper ? 14 : 9);
          const gradId = `trGrad-${t.id}-${idx}`;
          const baseW = Math.max(0.28, t.widthPx * (isSniper ? 0.14 : 0.11));

          return (
            <g key={`${t.id}-${idx}`} className="animate-tracer-fade">
              <defs>
                <linearGradient id={gradId} x1={tailX} y1={tailY} x2={endX} y2={endY} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor={t.glow} stopOpacity="0" />
                  <stop offset="45%" stopColor={t.glow} stopOpacity="0.48" />
                  <stop offset="82%" stopColor={t.color} stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
                </linearGradient>
              </defs>

              {/* Soft smoky vapor wake */}
              <line
                x1={fx}
                y1={fy}
                x2={endX}
                y2={endY}
                stroke={isSniper ? 'rgba(186,230,253,0.34)' : 'rgba(226,232,240,0.28)'}
                strokeWidth={baseW * 2.2}
                strokeLinecap="round"
              />

              {/* Outer glowing tracer streak */}
              <line
                x1={tailX}
                y1={tailY}
                x2={endX}
                y2={endY}
                stroke={`url(#${gradId})`}
                strokeWidth={baseW * 1.65}
                strokeLinecap="round"
                filter="url(#tracerGlow)"
              />

              {/* White-hot incandescent ballistic core */}
              <line
                x1={midX}
                y1={midY}
                x2={endX}
                y2={endY}
                stroke="#FFFBEB"
                strokeWidth={baseW * 0.72}
                strokeLinecap="round"
              />

              {/* Supersonic shock ring for sniper/marksman rounds */}
              {isSniper && idx === 0 && (
                <>
                  <ellipse
                    cx={fx + rdx * 0.36}
                    cy={fy + rdy * 0.36}
                    rx="1.15"
                    ry="2.2"
                    transform={`rotate(${(Math.atan2(rdy, rdx) * 180) / Math.PI} ${fx + rdx * 0.36} ${fy + rdy * 0.36})`}
                    fill="none"
                    stroke="rgba(186,230,253,0.72)"
                    strokeWidth="0.22"
                  />
                  <ellipse
                    cx={fx + rdx * 0.62}
                    cy={fy + rdy * 0.62}
                    rx="0.85"
                    ry="1.7"
                    transform={`rotate(${(Math.atan2(rdy, rdx) * 180) / Math.PI} ${fx + rdx * 0.62} ${fy + rdy * 0.62})`}
                    fill="none"
                    stroke="rgba(224,242,254,0.62)"
                    strokeWidth="0.18"
                  />
                </>
              )}

              {/* Incandescent bullet nose glint right at target */}
              <circle cx={endX} cy={endY} r={isSniper ? 0.85 : isShotgun ? 0.55 : 0.65} fill="#FFFFFF" opacity="0.95" />
            </g>
          );
        });
      })}
    </svg>

    {/* Detailed metallic brass cartridges & high-brass red 12ga shotgun shell ejects */}
    {shells.map((s) => (
      <div
        key={s.id}
        className={`animate-shell-eject absolute bottom-[24%] right-[23%] flex items-center ${
          s.isShotgun ? 'h-3 w-5' : 'h-2 w-4.5'
        }`}
      >
        {s.isShotgun ? (
          <svg viewBox="0 0 28 14" className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
            <rect x="1" y="2" width="18" height="10" rx="1.5" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="0.8" />
            <rect x="18.5" y="1.5" width="7.5" height="11" rx="0.8" fill="#EAB308" stroke="#854D0E" strokeWidth="0.8" />
            <rect x="25" y="0.5" width="2.2" height="13" rx="0.6" fill="#FDE047" />
            <rect x="2.5" y="3.5" width="14" height="2" rx="1" fill="#FCA5A5" opacity="0.45" />
          </svg>
        ) : (
          <svg viewBox="0 0 28 10" className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
            <path d="M1 2.2 H16 L20 3.2 H26 V6.8 H20 L16 7.8 H1 Z" fill={s.color} stroke="#713F12" strokeWidth="0.7" />
            <rect x="0.4" y="1.2" width="2.1" height="7.6" rx="0.5" fill="#FEF08A" />
            <rect x="3" y="2.8" width="12.5" height="1.4" rx="0.7" fill="#FEF9C3" opacity="0.6" />
            <rect x="25.2" y="3.4" width="1.8" height="3.2" fill="#0F172A" />
          </svg>
        )}
      </div>
    ))}
  </div>
);

export interface WeaponArmoryModalProps {
  selectedId: PvpWeaponId;
  unlockedIds: PvpWeaponId[];
  attachedScopes: PvpWeaponId[];
  coins: number;
  loadout?: [PvpWeaponId, PvpWeaponId];
  onSelectSlot?: (slot: 0 | 1, id: PvpWeaponId) => void;
  onSelect: (id: PvpWeaponId) => void;
  onBuy: (id: PvpWeaponId) => boolean;
  onBuyScope: (id: PvpWeaponId) => boolean;
  onClose: () => void;
}

const StatBar: React.FC<{ label: string; value: number; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div className="flex items-center gap-1.5">
    <span className="w-8 text-[8px] font-bold uppercase tracking-wide text-[#9CA6C2]">
      {label}
    </span>
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        style={{ width: `${value}%`, backgroundColor: color }}
        className="h-full rounded-full transition-all duration-200"
      />
    </div>
    <span className="w-5 text-right font-mono text-[8px] font-bold text-[#CBD2E6] tabular-nums">
      {value}
    </span>
  </div>
);

export const WeaponArmoryModal: React.FC<WeaponArmoryModalProps> = ({
  selectedId,
  unlockedIds,
  attachedScopes,
  coins,
  loadout,
  onSelectSlot,
  onSelect,
  onBuy,
  onBuyScope,
  onClose,
}) => {
  const [inspectedId, setInspectedId] = React.useState<PvpWeaponId>(selectedId);
  const [targetSlot, setTargetSlot] = React.useState<0 | 1>(0);
  const [notice, setNotice] = React.useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const noticeTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setInspectedId(selectedId);
  }, [selectedId]);

  const showNotice = (text: string, tone: 'ok' | 'warn' = 'ok') => {
    setNotice({ text, tone });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2200);
  };

  React.useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const unlockedSet = new Set<PvpWeaponId>(['pistol', ...unlockedIds]);
  const scopeSet = new Set<PvpWeaponId>(attachedScopes);

  const w = PVP_WEAPONS[inspectedId];
  const owned = unlockedSet.has(inspectedId);
  const active = inspectedId === selectedId && owned;
  const inSlot1 = Boolean(loadout && loadout[0] === inspectedId && owned);
  const inSlot2 = Boolean(loadout && loadout[1] === inspectedId && owned);
  const canAfford = coins >= w.price;
  const hasScope = w.builtInScope || scopeSet.has(inspectedId);
  const canAffordScope = coins >= w.scopePrice;

  const equipToSlot = (slot: 0 | 1, id: PvpWeaponId) => {
    const gun = PVP_WEAPONS[id];
    if (onSelectSlot) {
      onSelectSlot(slot, id);
      showNotice(`${gun.shortName} → Slot ${slot + 1}!`, 'ok');
    } else {
      onSelect(id);
      showNotice(`${gun.shortName} equipped!`, 'ok');
    }
  };

  const handleCardTap = (id: PvpWeaponId) => {
    const gun = PVP_WEAPONS[id];
    setInspectedId(id);
    soundEngine.unlock();
    soundEngine.playWeaponSelectClick(id);
    if (unlockedSet.has(id)) {
      equipToSlot(targetSlot, id);
      return;
    }
    if (coins >= gun.price) {
      showNotice(`Inspecting ${gun.shortName} · Tap Buy (${gun.price})`, 'ok');
    } else {
      showNotice(`Need ${gun.price - coins} more coins for ${gun.shortName}.`, 'warn');
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[70] flex h-dvh items-center justify-center bg-[#070910]/94 p-1 pt-safe pb-safe px-safe sm:p-2"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full max-h-[540px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D111D] shadow-2xl sm:rounded-3xl">
        {/* Ultra-compact single-row header */}
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-2.5 sm:h-10 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="shrink-0 font-display text-[11px] font-extrabold uppercase tracking-wider text-white sm:text-sm">
              Gun Shop
            </h2>
            <p className="truncate text-[9.5px] text-[#9CA6C2] sm:text-[11px]">
              {notice ? (
                <span className={notice.tone === 'ok' ? 'font-semibold text-[#6EE7B7]' : 'font-semibold text-[#FCD34D]'}>
                  {notice.text}
                </span>
              ) : (
                'Drag 3D gun · Tap card to assign slot'
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="inline-flex h-6 items-center gap-1 rounded-lg border border-[#F5B942]/45 bg-[#F5B942]/12 px-2 font-mono text-[10px] font-extrabold text-[#FFD066] tabular-nums sm:h-7 sm:rounded-xl sm:px-2.5 sm:text-xs">
              <Coins className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>{coins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gun shop"
              className="flex h-6 w-6 shrink-0 touch-manipulation items-center justify-center rounded-lg border border-white/15 bg-[#161B2D] text-white active:scale-95 sm:h-7 sm:w-7 sm:rounded-xl"
            >
              <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Strictly fit-to-screen 2-column body (ZERO scroll on landscape & portrait phones!) */}
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden p-1.5 sm:flex-row sm:p-2 landscape:flex-row">
          {/* LEFT: Real-time interactive 3D weapon bay */}
          <div
            style={{
              backgroundImage: active
                ? 'radial-gradient(ellipse at 50% 52%, rgba(245,185,66,0.18) 0%, rgba(18,24,42,0.95) 58%, rgba(8,10,18,1) 100%)'
                : 'radial-gradient(ellipse at 50% 52%, rgba(56,189,248,0.14) 0%, rgba(16,22,38,0.96) 58%, rgba(8,10,18,1) 100%)',
            }}
            className={`relative flex min-h-0 h-[38%] shrink-0 flex-col overflow-hidden rounded-xl border sm:h-auto sm:flex-1 sm:shrink sm:rounded-2xl landscape:h-auto landscape:flex-1 landscape:shrink ${
              active ? 'border-[#FFD066]/45 shadow-[inset_0_0_40px_rgba(245,185,66,0.08)]' : 'border-white/12'
            }`}
          >
            {/* Subtle armory floor grid lines */}
            <div
              aria-hidden="true"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
              className="pointer-events-none absolute inset-0"
            />

            {/* Top HUD inside 3D showcase */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 px-2 pt-1.5 sm:px-2.5 sm:pt-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[7.5px] font-bold uppercase tracking-widest text-[#9CA6C2] sm:text-[9px]">
                    {w.category} · <span className="text-[#E2E8F0]">{w.caliber}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded px-1 py-[0.5px] text-[7px] font-extrabold uppercase sm:px-1.5 sm:text-[8px] ${
                      active
                        ? 'bg-[#FFD066] text-[#08090F]'
                        : w.auto
                        ? 'bg-[#EF4444]/25 text-[#FCA5A5]'
                        : 'bg-[#3B82F6]/25 text-[#93C5FD]'
                    }`}
                  >
                    {active ? 'ACTIVE' : w.auto ? 'AUTO' : 'SEMI'}
                  </span>
                </div>
                <h3 className="truncate font-display text-xs font-extrabold leading-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)] sm:text-base">
                  {w.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.unlock();
                  soundEngine.playGunshot(inspectedId);
                  showNotice(`Playing ${w.shortName} sound`, 'ok');
                }}
                aria-label={`Test ${w.shortName} sound`}
                className="pointer-events-auto inline-flex h-6 shrink-0 touch-manipulation items-center gap-1 rounded-lg border border-white/18 bg-[#0E1424]/92 px-1.5 text-[8.5px] font-bold text-[#FFD066] active:scale-95 sm:h-7 sm:px-2 sm:text-[9px]"
              >
                <Volume2 className="h-3 w-3" />
                <span>Sound</span>
              </button>
            </div>

            {/* Interactive 3D Three.js gun turntable */}
            <ShopGunPreview3D weaponId={inspectedId} className="relative z-[2] h-full w-full flex-1" />

            {/* Bottom HUD inside 3D showcase */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-1.5 px-2 pb-1 sm:px-2.5 sm:pb-1.5">
              <span className="truncate rounded-md bg-[#070A12]/82 px-1.5 py-0.5 text-[7px] font-semibold uppercase tracking-wider text-[#9CA6C2] sm:text-[8px]">
                Drag 360° · Double-tap zoom
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#38BDF8]/35 bg-[#070A12]/85 px-1.5 py-0.5 text-[7px] font-bold text-[#7DD3FC] sm:text-[8px]">
                <Crosshair className="h-2.5 w-2.5" />
                {w.builtInScope
                  ? `${w.scopeLabel} Built-in`
                  : hasScope
                  ? `${w.scopeLabel} Mounted`
                  : `${w.scopeMaxZoom}× Optic Ready`}
              </span>
            </div>
          </div>

          {/* RIGHT: Zero-scroll proportional 4×2 7-gun selector + compact specs + pinned actions */}
          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden sm:w-[47%] sm:max-w-[455px] sm:flex-none sm:shrink-0 sm:gap-1.5 landscape:w-[47%] landscape:max-w-[455px] landscape:flex-none landscape:shrink-0">
            {/* 7-gun + Audio Test proportional 4×2 grid (auto-fits exact screen height!) */}
            <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-1 sm:gap-1.5">
              {PVP_WEAPON_ORDER.map((id) => {
                const gun = PVP_WEAPONS[id];
                const isOwned = unlockedSet.has(id);
                const isSlot1 = Boolean(loadout && loadout[0] === id && isOwned);
                const isSlot2 = Boolean(loadout && loadout[1] === id && isOwned);
                const isEquipped = (loadout ? isSlot1 || isSlot2 : id === selectedId) && isOwned;
                const isSelected = id === inspectedId;
                const gunScope = gun.builtInScope || scopeSet.has(id);

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleCardTap(id)}
                    className={`relative flex h-full min-h-0 min-w-0 touch-manipulation flex-col items-center justify-between overflow-hidden rounded-lg border px-1 py-0.5 transition-all active:scale-95 sm:rounded-xl sm:px-1.5 sm:py-1 ${
                      isSelected
                        ? isEquipped
                          ? 'border-[#FFD066] bg-[#222B46] ring-1 ring-[#FFD066]/45'
                          : 'border-[#38BDF8] bg-[#16223A] ring-1 ring-[#38BDF8]/40'
                        : isOwned
                        ? 'border-white/15 bg-[#121728] hover:border-white/35'
                        : 'border-white/10 bg-[#0A0D16] hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full shrink-0 items-center justify-between gap-0.5 text-[6px] font-extrabold uppercase leading-none sm:text-[7px]">
                      <span className="truncate text-[#7E87A3]">{gun.caliber.split(' ')[0]}</span>
                      {loadout && (isSlot1 || isSlot2) ? (
                        <span className={`shrink-0 rounded px-1 py-[0.5px] text-[#08090F] ${isSlot1 ? 'bg-[#FFD066]' : 'bg-[#38BDF8]'}`}>
                          {isSlot1 && isSlot2 ? '1·2' : isSlot1 ? 'S1' : 'S2'}
                        </span>
                      ) : isEquipped ? (
                        <span className="shrink-0 rounded bg-[#FFD066] px-1 py-[0.5px] text-[#08090F]">ON</span>
                      ) : isOwned ? (
                        <span className="shrink-0 text-[#6EE7B7]">OWN</span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[#FCD34D]">
                          <Lock className="h-2 w-2" />
                          {gun.price}
                        </span>
                      )}
                    </div>
                    <WeaponIconSvg
                      weaponId={id}
                      showScope={gunScope}
                      className="min-h-0 w-full flex-1 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
                    />
                    <span className="w-full shrink-0 truncate text-center font-display text-[8px] font-bold leading-tight text-white sm:text-[9px]">
                      {gun.shortName}
                    </span>
                  </button>
                );
              })}

              {/* Balanced 8th tile: quick sound preview for active weapon */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playGunshot(inspectedId);
                  showNotice(`Playing ${w.shortName} sound`, 'ok');
                }}
                aria-label={`Preview ${w.shortName} firing sound`}
                className="flex h-full min-h-0 min-w-0 touch-manipulation flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border border-dashed border-[#FFD066]/35 bg-[#121728]/80 px-1 py-0.5 text-[#FFD066] transition-colors hover:border-[#FFD066]/70 active:scale-95 sm:rounded-xl sm:py-1"
              >
                <Volume2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="text-[6.5px] font-extrabold uppercase tracking-wider text-[#9CA6C2] sm:text-[7px]">
                  Audio Test
                </span>
                <span className="w-full truncate text-center font-mono text-[7.5px] font-bold text-[#FFD066] sm:text-[8px]">
                  {w.shortName}
                </span>
              </button>
            </div>

            {/* Selected gun ultra-compact specs (never clips or causes scroll) */}
            <div className="flex shrink-0 flex-col gap-1 rounded-xl border border-white/10 bg-[#0B0F1B] px-2 py-1 sm:px-2.5 sm:py-1.5">
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-white/[0.045] px-1 py-0.5 text-center font-mono text-[8.5px] leading-tight sm:py-1 sm:text-[9px]">
                <div>
                  <span className="block text-[6px] uppercase text-[#7E87A3] sm:text-[6.5px]">Body</span>
                  <span className="font-extrabold text-white">{w.damage}</span>
                </div>
                <div className="border-l border-white/10">
                  <span className="block text-[6px] uppercase text-[#7E87A3] sm:text-[6.5px]">Head</span>
                  <span className="font-extrabold text-[#FFD066]">{w.critDamage}</span>
                </div>
                <div className="border-l border-white/10">
                  <span className="block text-[6px] uppercase text-[#7E87A3] sm:text-[6.5px]">Mag</span>
                  <span className="font-extrabold text-white">{w.magSize}</span>
                </div>
                <div className="border-l border-white/10">
                  <span className="block text-[6px] uppercase text-[#7E87A3] sm:text-[6.5px]">Rld</span>
                  <span className="font-extrabold text-[#7DD3FC]">{(w.reloadMs / 1000).toFixed(1)}s</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2.5 gap-y-0.5 sm:gap-y-1">
                <StatBar label="DMG" value={w.statDamage} color="#EF4444" />
                <StatBar label="RATE" value={w.statFireRate} color="#F5B942" />
                <StatBar label="ACC" value={w.statAccuracy} color="#38BDF8" />
                <StatBar label="RNG" value={w.statRange} color="#34D399" />
              </div>

              <p className="hidden truncate text-[8.5px] leading-snug text-[#9CA6C2] [@media(min-height:460px)]:block">
                {w.description}
              </p>
            </div>

            {/* Action buttons row (always pinned and visible) */}
            <div className="flex shrink-0 items-center gap-1.5">
              {owned ? (
                <>
                  {onSelectSlot && loadout ? (
                    <div className="flex flex-1 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetSlot(0);
                          soundEngine.unlock();
                          soundEngine.playWeaponSelectClick(inspectedId);
                          equipToSlot(0, inspectedId);
                        }}
                        className={`inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold transition-colors active:scale-95 sm:h-9 sm:text-[10.5px] ${
                          inSlot1
                            ? 'border border-[#FFD066] bg-[#FFD066]/20 text-[#FFD066]'
                            : 'bg-[#2563EB] text-white hover:bg-[#3B82F6]'
                        }`}
                      >
                        {inSlot1 && <Check className="h-3 w-3 stroke-[3]" />}
                        <span>Slot 1</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetSlot(1);
                          soundEngine.unlock();
                          soundEngine.playWeaponSelectClick(inspectedId);
                          equipToSlot(1, inspectedId);
                        }}
                        className={`inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1 rounded-xl text-[10px] font-extrabold transition-colors active:scale-95 sm:h-9 sm:text-[10.5px] ${
                          inSlot2
                            ? 'border border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                            : 'bg-[#0F172A] border border-white/18 text-white hover:border-[#38BDF8]/60'
                        }`}
                      >
                        {inSlot2 && <Check className="h-3 w-3 stroke-[3]" />}
                        <span>Slot 2</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.unlock();
                        soundEngine.playWeaponSelectClick(inspectedId);
                        onSelect(inspectedId);
                        showNotice(`${w.shortName} equipped!`, 'ok');
                      }}
                      className={`inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1 rounded-xl text-[10.5px] font-extrabold transition-colors active:scale-95 sm:h-9 sm:text-[11px] ${
                        active
                          ? 'border border-[#34D399]/50 bg-[#34D399]/20 text-[#6EE7B7]'
                          : 'bg-[#2563EB] text-white hover:bg-[#3B82F6]'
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
                  )}

                  {!hasScope ? (
                    <button
                      type="button"
                      disabled={!canAffordScope}
                      onClick={() => {
                        const ok = onBuyScope(inspectedId);
                        if (ok) {
                          soundEngine.playPurchase();
                          showNotice(`${w.scopeLabel} attached to ${w.shortName}!`, 'ok');
                        } else {
                          showNotice(`Need ${w.scopePrice} coins for scope.`, 'warn');
                        }
                      }}
                      className={`inline-flex h-8 shrink-0 touch-manipulation items-center justify-center gap-1 rounded-xl border px-2 text-[9.5px] font-extrabold transition-colors active:scale-95 sm:h-9 sm:px-2.5 sm:text-[10px] ${
                        canAffordScope
                          ? 'border-[#38BDF8]/55 bg-[#0C4A6E]/65 text-[#BAE6FD] hover:bg-[#0284C7]/55'
                          : 'cursor-not-allowed border-white/10 bg-[#141826] text-[#7E87A3]'
                      }`}
                    >
                      <Crosshair className="h-3 w-3" />
                      <span>+{w.scopeLabel} · {w.scopePrice}</span>
                    </button>
                  ) : (
                    <div className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 text-[9px] font-extrabold text-[#7DD3FC] sm:h-9 sm:px-2.5 sm:text-[9.5px]">
                      <Crosshair className="h-3 w-3" />
                      <span>{w.scopeLabel}</span>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => {
                    const ok = onBuy(inspectedId);
                    if (ok) {
                      soundEngine.playPurchase();
                      showNotice(`${w.shortName} unlocked & equipped!`, 'ok');
                    } else {
                      showNotice(`Need ${w.price - coins} more coins.`, 'warn');
                    }
                  }}
                  className={`inline-flex h-8 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl text-[10.5px] font-extrabold transition-colors active:scale-95 sm:h-9 sm:text-[11px] ${
                    canAfford
                      ? 'bg-[#F5B942] text-[#08090F] hover:bg-[#FFD066]'
                      : 'cursor-not-allowed border border-white/10 bg-[#141826] text-[#7E87A3]'
                  }`}
                >
                  {canAfford ? (
                    <>
                      <Coins className="h-3.5 w-3.5" />
                      <span>Buy {w.shortName} · {w.price}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span>Need {w.price - coins} more coins</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-white/15 bg-[#1B2236] px-3 text-[10.5px] font-extrabold text-white hover:bg-[#242D46] active:scale-95 sm:h-9 sm:px-3.5 sm:text-[11px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
