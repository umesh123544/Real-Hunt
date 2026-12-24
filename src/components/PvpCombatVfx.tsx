import React from 'react';
import { Check, Coins, Crosshair, Lock, Volume2, X } from 'lucide-react';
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
 * real person — arterial mist cloud, dark clotted core, wet specular sheen,
 * radial spray streaks, dense micro-droplets, and gravity-sliding drips.
 */
export const BloodSplatterLayer: React.FC<BloodSplatterLayerProps> = ({
  bursts,
  sparks,
}) => (
  <div className="pointer-events-none absolute inset-0 z-[25] overflow-hidden">
    {bursts.map((b) => {
      const gradCoreId = `bloodCore-${b.id}`;
      const gradBrightId = `bloodBright-${b.id}`;
      const sizeScale = b.scale * (b.crit ? 1.48 : 1.08);
      return (
        <React.Fragment key={b.id}>
          {/* Layer 1: Expanding arterial crimson vapor mist cloud */}
          <div
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              width: b.crit ? '260px' : '185px',
              height: b.crit ? '260px' : '185px',
              background: b.crit
                ? 'radial-gradient(circle, rgba(220,38,38,0.68) 0%, rgba(127,29,29,0.48) 38%, rgba(69,10,10,0.22) 64%, rgba(69,10,10,0) 82%)'
                : 'radial-gradient(circle, rgba(185,28,28,0.56) 0%, rgba(127,29,29,0.34) 42%, rgba(69,10,10,0) 78%)',
            }}
            className="animate-blood-mist absolute rounded-full"
          />

          {/* Layer 2: Multi-layer organic blood burst + glossy wet core + droplet spray */}
          <div
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
            }}
            className="animate-blood-splash absolute h-44 w-44 sm:h-56 sm:w-56"
          >
            <svg
              viewBox="0 0 220 220"
              style={{
                transform: `rotate(${b.rotation}deg) scale(${sizeScale})`,
                filter: b.crit
                  ? 'drop-shadow(0 0 18px rgba(185,28,28,0.9)) drop-shadow(0 2px 6px rgba(0,0,0,0.75))'
                  : 'drop-shadow(0 0 10px rgba(127,29,29,0.8)) drop-shadow(0 2px 4px rgba(0,0,0,0.65))',
              }}
              className="h-full w-full"
            >
              <defs>
                <radialGradient id={gradCoreId} cx="46%" cy="44%" r="58%">
                  <stop offset="0%" stopColor="#B91C1C" />
                  <stop offset="52%" stopColor="#7F1D1D" />
                  <stop offset="100%" stopColor="#3B0606" />
                </radialGradient>
                <radialGradient id={gradBrightId} cx="42%" cy="38%" r="55%">
                  <stop offset="0%" stopColor="#F87171" stopOpacity="0.95" />
                  <stop offset="32%" stopColor="#DC2626" />
                  <stop offset="100%" stopColor="#7F1D1D" />
                </radialGradient>
              </defs>

              {/* Deep arterial outer splash */}
              <path
                d="M110 64 C122 36 138 42 132 72 C158 58 178 72 152 94 C188 92 192 114 156 118 C176 142 158 164 132 140 C138 176 112 184 106 148 C84 176 62 162 76 134 C42 146 32 122 64 110 C36 96 42 74 74 86 C64 56 82 42 98 68 C102 52 106 50 110 64 Z"
                fill={`url(#${gradCoreId})`}
                opacity="0.96"
              />

              {/* Mid fresh crimson arterial spray */}
              <path
                d="M110 76 C120 56 136 62 128 84 C148 76 158 92 138 102 C156 116 144 138 124 126 C122 150 100 152 96 128 C76 142 62 124 80 108 C58 96 68 74 92 84 C94 64 104 62 110 76 Z"
                fill={`url(#${gradBrightId})`}
              />

              {/* Dark coagulated entry wound shadow */}
              <ellipse cx="110" cy="108" rx={b.crit ? 19 : 13} ry={b.crit ? 17 : 12} fill="#2B0404" opacity="0.62" />
              <circle cx="110" cy="108" r={b.crit ? 14 : 9} fill="#DC2626" opacity="0.9" />

              {/* Glossy wet specular sheen arcs (realistic liquid reflection) */}
              <path
                d="M98 94 C104 88 114 88 120 93"
                stroke="#FCA5A5"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
                opacity="0.72"
              />
              <circle cx="101" cy="99" r="2.6" fill="#FEE2E2" opacity="0.7" />
              <circle cx="128" cy="118" r="1.9" fill="#FCA5A5" opacity="0.58" />

              {/* Scattered droplets & radial velocity streaks */}
              {DROPLET_SPECS.map((d, i) =>
                d.rx && d.ry ? (
                  <ellipse
                    key={i}
                    cx={d.cx}
                    cy={d.cy}
                    rx={d.rx}
                    ry={d.ry}
                    transform={`rotate(${d.rot ?? 0} ${d.cx} ${d.cy})`}
                    fill={d.color}
                    opacity="0.92"
                  />
                ) : (
                  <circle
                    key={i}
                    cx={d.cx}
                    cy={d.cy}
                    r={b.crit ? d.r * 1.16 : d.r}
                    fill={d.color}
                    opacity="0.94"
                  />
                )
              )}

              {/* Extra wide high-velocity headshot exit spray */}
              {b.crit && (
                <>
                  <ellipse cx="198" cy="94" rx="16" ry="3.2" transform="rotate(-8 198 94)" fill="#DC2626" opacity="0.9" />
                  <ellipse cx="22" cy="104" rx="15" ry="3" transform="rotate(11 22 104)" fill="#991B1B" opacity="0.88" />
                  <circle cx="18" cy="36" r="4.8" fill="#B91C1C" />
                  <circle cx="204" cy="38" r="5.2" fill="#DC2626" />
                  <circle cx="206" cy="148" r="4.6" fill="#7F1D1D" />
                  <circle cx="14" cy="166" r="4.9" fill="#991B1B" />
                  <circle cx="112" cy="10" r="3.8" fill="#EF4444" />
                  <circle cx="148" cy="212" r="3.6" fill="#7F1D1D" />
                  <circle cx="64" cy="212" r="3.9" fill="#991B1B" />
                </>
              )}
            </svg>
          </div>

          {/* Layer 3: Vertical gravity-sliding blood drip trails */}
          <div
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              transform: 'translate(-50%, 0)',
            }}
            className="pointer-events-none absolute flex items-start gap-2.5"
          >
            <span
              className={`animate-blood-slide block rounded-full bg-gradient-to-b from-[#450A0A] via-[#991B1B] to-[#DC2626] shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                b.crit ? 'h-24 w-[5px]' : 'h-14 w-[4px]'
              }`}
            />
            <span
              style={{ animationDelay: '70ms' }}
              className={`animate-blood-slide mt-1 block rounded-full bg-gradient-to-b from-[#7F1D1D] to-[#B91C1C] ${
                b.crit ? 'h-32 w-[6px]' : 'h-20 w-[4px]'
              }`}
            />
            <span
              style={{ animationDelay: '120ms' }}
              className={`animate-blood-slide block rounded-full bg-gradient-to-b from-[#450A0A] via-[#7F1D1D] to-[#EF4444] ${
                b.crit ? 'h-20 w-[4px]' : 'h-12 w-[3px]'
              }`}
            />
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
  attachedScopes: PvpWeaponId[];
  coins: number;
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
  attachedScopes,
  coins,
  onSelect,
  onBuy,
  onBuyScope,
  onClose,
}) => {
  const [notice, setNotice] = React.useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const noticeTimerRef = React.useRef<number | null>(null);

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

  const cardRefs = React.useRef<Partial<Record<PvpWeaponId, HTMLDivElement | null>>>({});

  const handleCardTap = (id: PvpWeaponId) => {
    const w = PVP_WEAPONS[id];
    const cardEl = cardRefs.current[id];
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    if (unlockedSet.has(id)) {
      soundEngine.playTap();
      onSelect(id);
      showNotice(`${w.shortName} equipped!`, 'ok');
      return;
    }
    if (coins >= w.price) {
      soundEngine.playGunshot(id);
      showNotice(`Tap Buy (${w.price} coins) to unlock ${w.shortName}.`, 'ok');
    } else {
      soundEngine.playGunshot(id);
      showNotice(`Need ${w.price - coins} more coins for ${w.shortName}.`, 'warn');
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[70] flex h-dvh w-screen items-center justify-center bg-[#08090F]/90 p-2 pt-safe pb-safe px-safe"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0F1320] shadow-2xl sm:rounded-3xl">
        {/* Compact Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-extrabold text-white sm:text-lg">
              Gun Shop
            </h2>
            <p className="truncate text-[10px] text-[#9CA6C2] sm:text-[11px]">
              {notice ? (
                <span className={notice.tone === 'ok' ? 'font-semibold text-[#6EE7B7]' : 'font-semibold text-[#FCD34D]'}>
                  {notice.text}
                </span>
              ) : (
                'Tap any owned gun to equip, or buy new weapons & scopes.'
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#F5B942]/40 bg-[#F5B942]/12 px-2.5 font-mono text-xs font-extrabold text-[#FFD066] tabular-nums sm:h-9 sm:px-3">
              <Coins className="h-3.5 w-3.5" />
              <span>{coins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gun shop"
              className="flex h-8 w-8 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-white/12 bg-[#161B2D] text-white sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Landscape horizontal-scroll gun cards (extra padding prevents border/glow clipping!) */}
        <div className="no-scrollbar flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto overflow-y-auto touch-pan-x scroll-px-4 px-4 py-3 sm:px-5 sm:py-4">
          {PVP_WEAPON_ORDER.map((id) => {
            const w = PVP_WEAPONS[id];
            const owned = unlockedSet.has(id);
            const active = id === selectedId && owned;
            const canAfford = coins >= w.price;
            const hasScope = w.builtInScope || scopeSet.has(id);
            const canAffordScope = coins >= w.scopePrice;

            return (
              <div
                key={id}
                ref={(el) => {
                  cardRefs.current[id] = el;
                }}
                role="button"
                tabIndex={0}
                onClick={() => handleCardTap(id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardTap(id);
                  }
                }}
                className={`relative box-border flex w-[174px] shrink-0 cursor-pointer select-none flex-col justify-between rounded-2xl border-2 p-2 transition-colors sm:w-[190px] sm:p-2.5 ${
                  active
                    ? 'border-[#FFD066] bg-gradient-to-b from-[#232C4A] via-[#171E35] to-[#11172A] ring-2 ring-[#FFD066]/45 shadow-[0_0_24px_rgba(245,185,66,0.34)]'
                    : owned
                    ? 'border-[#60A5FA]/35 bg-[#121626] hover:border-[#FFD066]/70'
                    : 'border-white/12 bg-[#0B0D16] hover:border-white/28'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <p className="truncate text-[8px] font-bold uppercase tracking-wider text-[#9CA6C2]">
                        {w.category}
                      </p>
                      <h3 className="truncate font-display text-xs font-bold leading-tight text-white sm:text-sm">
                        {w.shortName}
                      </h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[8px] font-extrabold uppercase ${
                        active
                          ? 'bg-[#FFD066] text-[#08090F]'
                          : w.auto
                          ? 'bg-[#EF4444]/20 text-[#FCA5A5]'
                          : 'bg-[#3B82F6]/20 text-[#93C5FD]'
                      }`}
                    >
                      {active ? 'SELECTED' : w.auto ? 'AUTO' : 'SEMI'}
                    </span>
                  </div>

                  <div
                    className={`my-1 flex h-9 items-center justify-center rounded-xl px-1.5 sm:my-1.5 sm:h-11 sm:px-2 ${
                      active ? 'bg-[#FFD066]/12 ring-1 ring-[#FFD066]/25' : 'bg-white/[0.04]'
                    }`}
                  >
                    <WeaponIconSvg weaponId={id} className="h-7 w-full sm:h-9" />
                  </div>

                  <div className="mb-1 flex items-center justify-between font-mono text-[9px] text-[#CBD2E6] sm:text-[10px]">
                    <span>{w.fireModeLabel}</span>
                    <span style={{ color: w.accentColor }} className="font-bold">
                      {w.damage}/{w.critDamage}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:gap-1">
                    <StatBar label="DMG" value={w.statDamage} color="#EF4444" />
                    <StatBar label="RATE" value={w.statFireRate} color="#F5B942" />
                    <StatBar label="ACC" value={w.statAccuracy} color="#38BDF8" />
                  </div>
                </div>

                <div className="mt-1.5 flex shrink-0 flex-col gap-1 border-t border-white/8 pt-1.5 sm:mt-2 sm:gap-1.5 sm:pt-2">
                  <div className="flex items-center justify-between text-[9px] text-[#CBD2E6]">
                    <span className="font-mono">
                      {w.magSize} rnd · {(w.reloadMs / 1000).toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        soundEngine.unlock();
                        soundEngine.playGunshot(id);
                        showNotice(`Playing ${w.shortName} sound`, 'ok');
                      }}
                      aria-label={`Test ${w.shortName} sound`}
                      className="inline-flex h-6 touch-manipulation items-center gap-1 rounded-md border border-white/15 bg-[#161B2D] px-1.5 text-[9px] font-bold text-[#FFD066] active:scale-95"
                    >
                      <Volume2 className="h-2.5 w-2.5" />
                      Sound
                    </button>
                  </div>

                  {owned ? (
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playTap();
                          onSelect(id);
                          showNotice(`${w.shortName} equipped!`, 'ok');
                        }}
                        className={`inline-flex min-h-[30px] w-full touch-manipulation items-center justify-center gap-1 rounded-xl text-[11px] font-extrabold transition-colors active:scale-95 sm:min-h-[32px] ${
                          active
                            ? 'border border-[#34D399]/50 bg-[#34D399]/22 text-[#6EE7B7]'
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

                      {hasScope ? (
                        <div className="inline-flex h-5 items-center justify-center gap-1 rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[8px] font-extrabold text-[#7DD3FC] sm:h-6 sm:text-[9px]">
                          <Crosshair className="h-2.5 w-2.5" />
                          <span>
                            {w.builtInScope
                              ? `${w.scopeMaxZoom}× Scope Included`
                              : `${w.scopeMaxZoom}× Scope Attached`}
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAffordScope}
                          onClick={(e) => {
                            e.stopPropagation();
                            const ok = onBuyScope(id);
                            if (ok) {
                              soundEngine.playPurchase();
                              showNotice(`${w.scopeMaxZoom}× Scope attached to ${w.shortName}!`, 'ok');
                            } else {
                              showNotice(`Need ${w.scopePrice} coins for scope.`, 'warn');
                            }
                          }}
                          className={`inline-flex h-6 touch-manipulation items-center justify-center gap-1 rounded-lg border text-[9px] font-extrabold transition-colors active:scale-95 sm:h-7 ${
                            canAffordScope
                              ? 'border-[#38BDF8]/50 bg-[#0C4A6E]/55 text-[#BAE6FD] hover:bg-[#0284C7]/45'
                              : 'cursor-not-allowed border-white/10 bg-[#141826] text-[#7E87A3]'
                          }`}
                        >
                          <Crosshair className="h-2.5 w-2.5" />
                          <span>
                            + {w.scopeMaxZoom}× Scope · {w.scopePrice}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={(e) => {
                          e.stopPropagation();
                          const ok = onBuy(id);
                          if (ok) {
                            soundEngine.playPurchase();
                            showNotice(`${w.shortName} unlocked & equipped!`, 'ok');
                          } else {
                            showNotice(`Need ${w.price - coins} more coins.`, 'warn');
                          }
                        }}
                        className={`inline-flex min-h-[30px] w-full touch-manipulation items-center justify-center gap-1 rounded-xl text-[11px] font-extrabold transition-colors active:scale-95 sm:min-h-[32px] ${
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
                      <div className="inline-flex h-5 items-center justify-center gap-1 rounded-lg bg-white/[0.04] text-[8px] font-semibold text-[#9CA6C2] sm:h-6 sm:text-[9px]">
                        <Crosshair className="h-2.5 w-2.5 text-[#38BDF8]" />
                        <span>
                          {w.builtInScope
                            ? `Built-in ${w.scopeMaxZoom}× Scope`
                            : `Supports ${w.scopeMaxZoom}× Scope`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Compact Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 px-3.5 py-1.5 sm:px-5 sm:py-2">
          <span className="truncate text-[10px] text-[#9CA6C2] sm:text-[11px]">
            Win 1v1 PvP (+180 coins) or Real Hunt to unlock more guns.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[32px] shrink-0 touch-manipulation rounded-xl bg-[#F5B942] px-4 text-xs font-extrabold text-[#08090F] active:scale-95 sm:min-h-[36px]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
