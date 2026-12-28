import React, { useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { PvpWeaponId, ScopeStyle } from '../lib/pvpWeapons';

interface SniperScopeOverlayProps {
  zoom: number;
  maxZoom: number;
  aimXPct?: number;
  aimYPct?: number;
  isDragging?: boolean;
  personLocked: boolean;
  headLocked: boolean;
  weaponLabel: string;
  weaponId?: PvpWeaponId;
  scopeStyle?: ScopeStyle;
  scopeLabel?: string;
  recoil: boolean;
  hitmarker: 'none' | 'normal' | 'crit' | 'blocked';
  /** Optional live camera MediaStream for real circular optical PiP zoom inside the scope lens (PvP). */
  lensStream?: MediaStream | null;
  lensMirrored?: boolean;
}

/**
 * Gun-attached detailed ADS weapon chassis + tactical gloved hands rendered directly
 * underneath the scope tube so every optic looks genuinely mounted onto your rifle/SMG/shotgun/pistol.
 */
const AttachedGunChassis: React.FC<{ weaponId: PvpWeaponId }> = ({ weaponId }) => {
  const isWood = weaponId === 'rifle' || weaponId === 'shotgun';
  const isBeltLmg = weaponId === 'lmg';
  const isSniper = weaponId === 'm24' || weaponId === 'sniper';
  const isPistol = weaponId === 'pistol';
  const isSmg = weaponId === 'smg';

  if (isPistol) {
    return (
      <g>
        {/* Tactical gloved hand wrapping lower pistol frame */}
        <path
          d="M126 390 C134 342 152 326 172 326 L228 326 C250 326 268 344 276 392 L286 468 L116 468 Z"
          fill="#1B1E24"
          stroke="#0A0C10"
          strokeWidth="2.5"
        />
        {/* Knuckle pad highlights */}
        <path
          d="M148 350 Q200 340 252 350"
          fill="none"
          stroke="#363D4A"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Machined M9 tactical pistol slide rear + frame */}
        <path
          d="M150 282 L250 282 L260 332 L252 400 L148 400 L140 332 Z"
          fill="url(#pubgGunMetal)"
          stroke="#090C12"
          strokeWidth="2.8"
        />
        {/* Rear slide serrations */}
        {[294, 304, 314, 324].map((y) => (
          <g key={y}>
            <line x1="152" y1={y} x2="174" y2={y} stroke="#0B0F17" strokeWidth="2.2" />
            <line x1="226" y1={y} x2="248" y2={y} stroke="#0B0F17" strokeWidth="2.2" />
          </g>
        ))}
        {/* Ejection port / top barrel hood */}
        <rect x="176" y="286" width="48" height="32" rx="4" fill="#171C24" stroke="#4A5568" strokeWidth="1.4" />
        {/* Under-barrel Picatinny rail clamping the Red Dot riser */}
        <rect x="142" y="264" width="116" height="20" rx="4" fill="#141820" stroke="#080A0E" strokeWidth="2.4" />
        {[156, 174, 192, 210, 228].map((x) => (
          <rect key={x} x={x} y="268" width="9" height="12" rx="1.5" fill="#2A313D" />
        ))}
        {/* Glowing green rear tritium night sights */}
        <circle cx="164" cy="274" r="2.2" fill="#4ADE80" />
        <circle cx="236" cy="274" r="2.2" fill="#4ADE80" />
      </g>
    );
  }

  return (
    <g>
      {/* Tactical gloved support shoulders/hands framing lower receiver */}
      <path
        d="M84 468 C94 398 118 358 148 346 L252 346 C284 358 308 398 318 468 Z"
        fill="#14171D"
        stroke="#080A0E"
        strokeWidth="2.4"
        opacity="0.96"
      />
      <path
        d="M104 426 Q134 388 158 378 M296 426 Q266 388 242 378"
        fill="none"
        stroke="#2E3543"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.8"
      />

      {/* Wide steel receiver body directly clamping the scope mount */}
      <path
        d="M138 304 L262 304 L276 472 L124 472 Z"
        fill={isSniper && weaponId === 'sniper' ? 'url(#pubgAwpGreen)' : 'url(#pubgGunMetal)'}
        stroke="#080A0E"
        strokeWidth="3"
      />

      {/* Heavy steel scope mounting rings & cross-bolts locking tube tightly to gun rail */}
      <rect x="134" y="294" width="132" height="22" rx="5" fill="#171C25" stroke="#06080C" strokeWidth="2.6" />
      <rect x="122" y="298" width="16" height="14" rx="2.5" fill="#4A5568" stroke="#080A0E" strokeWidth="2" />
      <rect x="262" y="298" width="16" height="14" rx="2.5" fill="#4A5568" stroke="#080A0E" strokeWidth="2" />
      <circle cx="130" cy="305" r="3" fill="#0D1117" />
      <circle cx="270" cy="305" r="3" fill="#0D1117" />

      {/* Top Picatinny rail spine running down the gun */}
      <rect x="164" y="314" width="72" height="156" fill="#11151D" stroke="#06080C" strokeWidth="1.6" />
      {[322, 338, 354, 370, 386, 402, 418, 434, 450].map((y) => (
        <rect key={y} x="168" y={y} width="64" height="6.5" rx="1.5" fill="#2A3240" opacity="0.92" />
      ))}

      {/* Gun-specific furniture & iconic hardware details! */}
      {isWood && (
        <>
          {/* Warm laminated walnut/mahogany handguard cheeks flanking barrel */}
          <path
            d="M126 328 L156 328 L150 468 L112 468 Z"
            fill="url(#pubgWood)"
            stroke="#271206"
            strokeWidth="2.2"
          />
          <path
            d="M244 328 L274 328 L288 468 L250 468 Z"
            fill="url(#pubgWood)"
            stroke="#271206"
            strokeWidth="2.2"
          />
          {/* Subtle wood grain lines */}
          <line x1="138" y1="336" x2="128" y2="458" stroke="#451A03" strokeWidth="1.4" opacity="0.55" />
          <line x1="262" y1="336" x2="272" y2="458" stroke="#451A03" strokeWidth="1.4" opacity="0.55" />
          {/* AK-47 charging handle knob protruding right */}
          {weaponId === 'rifle' && (
            <path
              d="M266 364 L298 358 L302 372 L268 380 Z"
              fill="#334155"
              stroke="#090C12"
              strokeWidth="2"
            />
          )}
        </>
      )}

      {isSmg && (
        <>
          {/* Ribbed polymer HK handguard + left charging handle lever */}
          <path d="M132 328 L160 328 L156 468 L120 468 Z" fill="#1F242E" stroke="#090C12" strokeWidth="2.2" />
          <path d="M240 328 L268 328 L280 468 L244 468 Z" fill="#1F242E" stroke="#090C12" strokeWidth="2.2" />
          {[348, 368, 388, 408, 428].map((y) => (
            <g key={y}>
              <line x1="128" y1={y} x2="156" y2={y} stroke="#0B0E14" strokeWidth="3" />
              <line x1="244" y1={y} x2="272" y2={y} stroke="#0B0E14" strokeWidth="3" />
            </g>
          ))}
          <rect x="96" y="346" width="34" height="14" rx="5" fill="#2A3240" stroke="#080A0E" strokeWidth="2" />
        </>
      )}

      {isBeltLmg && (
        <>
          {/* Heavy M249 feed tray + linked brass 5.56mm ammo belt feeding from the left */}
          <rect x="116" y="324" width="32" height="110" rx="4" fill="#1E2530" stroke="#080A0E" strokeWidth="2.4" />
          {[334, 349, 364, 379, 394, 409].map((y) => (
            <g key={y}>
              <rect x="86" y={y} width="46" height="9" rx="3" fill="#D97706" stroke="#78350F" strokeWidth="1.2" />
              <rect x="116" y={y + 1.5} width="12" height="6" rx="1" fill="#FEF08A" opacity="0.7" />
              <rect x="102" y={y - 1} width="8" height="11" rx="1" fill="#111827" />
            </g>
          ))}
          {/* Ventilated barrel heat shield right */}
          <rect x="242" y="330" width="28" height="130" rx="4" fill="#2A313D" stroke="#080A0E" strokeWidth="2.2" />
        </>
      )}

      {isSniper && (
        <>
          {/* Sculpted bolt-action receiver + oversized tactical bolt handle & knob on right */}
          <path
            d="M262 356 L308 370 L304 388 L262 374 Z"
            fill="#475569"
            stroke="#090C12"
            strokeWidth="2.4"
          />
          <circle cx="310" cy="380" r="14" fill="#1E242E" stroke="#080A0E" strokeWidth="2.8" />
          <circle cx="306" cy="376" r="4" fill="#64748B" opacity="0.6" />
          {/* Cheek rest ridge + left QD bipod latch */}
          <rect x="104" y="352" width="28" height="58" rx="6" fill="#1F242E" stroke="#090C12" strokeWidth="2.2" />
        </>
      )}
    </g>
  );
};

/**
 * Authentic PUBG Mobile gun-attached optic overlays with crystal-clear circular
 * camera lens view:
 * - In PvP (when `lensStream` is passed), a real live `<video>` element is clipped
 *   mathematically to the circular glass lens and zoomed right at `(aimXPct, aimYPct)`
 *   while the outer world stays crisp 1× wide view!
 * - In Zombie mode, the circular glass aperture is punched completely clear through
 *   a soft outer eye-relief vignette so camera + 3D zombies stay 100% locked together.
 */
export const SniperScopeOverlay: React.FC<SniperScopeOverlayProps> = ({
  zoom,
  maxZoom,
  aimXPct = 50,
  aimYPct = 50,
  isDragging = false,
  personLocked,
  headLocked,
  weaponLabel,
  weaponId = 'rifle',
  scopeStyle = 'sniper',
  scopeLabel,
  recoil,
  hitmarker,
  lensStream = null,
  lensMirrored = false,
}) => {
  const lensVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = lensVideoRef.current;
    if (!el || !lensStream) return;
    if (el.srcObject !== lensStream) {
      el.srcObject = lensStream;
    }
    void el.play().catch(() => {});
  }, [lensStream]);

  // Authentic PUBG optic variant per weapon class
  const variant: 'reddot' | '2x' | '3x' | '4x' | 'sniper' =
    scopeStyle === 'reddot'
      ? 'reddot'
      : scopeStyle === 'holo'
      ? '2x'
      : scopeStyle === 'acog'
      ? maxZoom <= 3
        ? '3x'
        : '4x'
      : 'sniper';

  const statusColor = headLocked
    ? '#FFD066'
    : personLocked
    ? '#EF4444'
    : variant === '2x'
    ? '#4ADE80'
    : variant === '3x'
    ? '#FACC15'
    : variant === 'reddot'
    ? '#FB7185'
    : variant === '4x'
    ? '#FCA5A5'
    : '#7DD3FC';

  const reticleDotColor = headLocked
    ? '#FFD066'
    : personLocked
    ? '#EF4444'
    : variant === '2x'
    ? '#22C55E'
    : variant === 'reddot'
    ? '#FF2D2D'
    : '#EF4444';

  const hitColor =
    hitmarker === 'crit'
      ? '#FFD066'
      : hitmarker === 'blocked'
      ? '#60A5FA'
      : '#FFFFFF';

  const scopeDim =
    variant === 'reddot'
      ? 'min(74vw, 76vh)'
      : variant === 'sniper'
      ? 'min(82vw, 84vh)'
      : 'min(80vw, 82vh)';

  // Exact circle radius fraction matching each optic's SVG glass aperture (viewBox 400×400)
  const lensFrac =
    variant === 'reddot'
      ? 0.148
      : variant === 'sniper'
      ? 0.28
      : variant === '4x'
      ? 0.2475
      : 0.255;

  const badgeText = headLocked
    ? 'HEAD LOCK'
    : personLocked
    ? 'LOCKED'
    : `${zoom.toFixed(1)}×`;

  const outerMaskId = `scopePunchMask-${variant}`;
  const lensRingGradId = `pubgGlassRim-${variant}`;
  const bezelGradId = `pubgBezel-${variant}`;
  const railGradId = `pubgRail-${variant}`;

  const lensClipPath = `circle(calc(${scopeDim} * ${lensFrac}) at ${aimXPct}% ${aimYPct}%)`;

  return (
    <div className="pointer-events-none fixed inset-0 z-[22] overflow-hidden">
      {/* Subtle outer eye-relief vignette punched COMPLETELY CLEAR right through the scope glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
          <defs>
            <mask id={outerMaskId}>
              <rect width="100" height="100" fill="white" />
              {/* Transparent punch-out centered at exact crosshair so camera/zombies shine bright */}
              <ellipse
                cx={aimXPct}
                cy={aimYPct}
                rx={variant === 'reddot' ? 12 : variant === 'sniper' ? 22 : 19}
                ry={variant === 'reddot' ? 22 : variant === 'sniper' ? 38 : 34}
                fill="black"
              />
            </mask>
          </defs>
          <rect
            width="100"
            height="100"
            fill="#04060C"
            fillOpacity={
              variant === 'reddot'
                ? '0.16'
                : variant === 'sniper'
                ? '0.58'
                : '0.32'
            }
            mask={`url(#${outerMaskId})`}
          />
        </svg>
      </div>

      {/* REAL MAGNIFIED LIVE CAMERA LENS INSIDE THE SCOPE CIRCLE (PvP PiP optical zoom) */}
      {lensStream && (
        <div
          style={{
            clipPath: lensClipPath,
            WebkitClipPath: lensClipPath,
          }}
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div
            style={{
              transformOrigin: `${aimXPct}% ${aimYPct}%`,
              transform: `scale(${Math.max(1, zoom)})`,
            }}
            className={`fixed inset-0 will-change-transform ${
              isDragging ? '' : 'transition-transform duration-100 ease-out'
            }`}
          >
            <video
              ref={lensVideoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full object-cover brightness-[1.06] contrast-[1.05] ${
                lensMirrored ? '-scale-x-100' : ''
              }`}
            />
          </div>
        </div>
      )}

      {/* Draggable Gun-Attached PUBG Scope + Matching Receiver/Barrel/Hands */}
      <div
        style={{
          left: `${aimXPct}%`,
          top: `${aimYPct}%`,
          width: scopeDim,
          height: scopeDim,
          transform: `translate(-50%, -50%) scale(${recoil ? 1.048 : 1}) translateY(${recoil ? -4 : 0}px)`,
        }}
        className={`pointer-events-none absolute will-change-transform ${
          isDragging ? '' : 'transition-transform duration-75 ease-out'
        }`}
      >
        <svg
          viewBox="0 0 400 400"
          className="h-full w-full overflow-visible drop-shadow-[0_14px_26px_rgba(0,0,0,0.72)]"
        >
          <defs>
            {/* Ultra-clear center optical glass ring — only thin rim shading at outer bezel! */}
            <radialGradient id={lensRingGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="78%" stopColor="rgba(255,255,255,0)" />
              <stop offset="93%" stopColor="rgba(8,14,24,0.28)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.72)" />
            </radialGradient>
            <linearGradient id={bezelGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#525F75" />
              <stop offset="30%" stopColor="#2A313D" />
              <stop offset="68%" stopColor="#1B202A" />
              <stop offset="100%" stopColor="#3B4252" />
            </linearGradient>
            <linearGradient id={railGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0F131A" />
              <stop offset="22%" stopColor="#323946" />
              <stop offset="50%" stopColor="#1E242E" />
              <stop offset="78%" stopColor="#394150" />
              <stop offset="100%" stopColor="#0F131A" />
            </linearGradient>
            <linearGradient id="pubgGunMetal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#14181F" />
              <stop offset="26%" stopColor="#3A4252" />
              <stop offset="52%" stopColor="#222832" />
              <stop offset="78%" stopColor="#414A5A" />
              <stop offset="100%" stopColor="#14181F" />
            </linearGradient>
            <linearGradient id="pubgAwpGreen" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1A261E" />
              <stop offset="30%" stopColor="#35513A" />
              <stop offset="55%" stopColor="#233727" />
              <stop offset="82%" stopColor="#3D5A42" />
              <stop offset="100%" stopColor="#18221B" />
            </linearGradient>
            <linearGradient id="pubgWood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#451A03" />
              <stop offset="40%" stopColor="#9A3412" />
              <stop offset="75%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#431407" />
            </linearGradient>
            <linearGradient id="acogSteel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#637185" />
              <stop offset="30%" stopColor="#3F4A59" />
              <stop offset="72%" stopColor="#2D3643" />
              <stop offset="100%" stopColor="#4E5B6D" />
            </linearGradient>
          </defs>

          {/* Attached Gun Receiver, Rail, Handguard, Barrel, Hardware & Tactical Hands */}
          <AttachedGunChassis weaponId={weaponId} />

          {/* ========== VARIANT 1: PUBG OPEN RED DOT SIGHT (M9 Pistol) ========== */}
          {variant === 'reddot' && (
            <>
              {/* Arched open reflex frame mounted onto the pistol's Picatinny riser */}
              <path
                d="M140 264 L140 190 C140 144 163 128 200 128 C237 128 260 144 260 190 L260 264 Z"
                fill="rgba(224,242,254,0.02)"
                stroke="#181D26"
                strokeWidth="12"
                strokeLinejoin="round"
              />
              <path
                d="M140 264 L140 190 C140 144 163 128 200 128 C237 128 260 144 260 190 L260 264"
                fill="none"
                stroke={personLocked || headLocked ? statusColor : '#5A6577'}
                strokeWidth="1.8"
                opacity="0.82"
              />
              {/* Subtle anti-reflective lens sheen arc */}
              <path
                d="M158 164 C174 146 198 140 220 144"
                fill="none"
                stroke="rgba(186,230,253,0.28)"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              {/* Crisp glowing PUBG red dot */}
              <circle cx="200" cy="200" r="8.5" fill={reticleDotColor} opacity="0.22" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 4.8 : 4}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 8px ${reticleDotColor})` }}
              />
              <circle cx="200" cy="200" r="1.4" fill="#FFE4E6" />
            </>
          )}

          {/* ========== VARIANT 2: PUBG 2× SCOPE (M870 — Green Ring Dot + Top-Right Drum) ========== */}
          {variant === '2x' && (
            <>
              <rect x="82" y="286" width="44" height="16" rx="4" fill="#2A313D" stroke="#090C12" strokeWidth="2.2" />
              <rect x="92" y="268" width="16" height="24" rx="3" fill="#465062" stroke="#090C12" strokeWidth="2" />
              {/* Top elevation cap */}
              <rect x="160" y="64" width="80" height="28" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.5" />
              <rect x="166" y="72" width="68" height="7" rx="2" fill="#0F131A" opacity="0.65" />
              {/* Upper-right offset drum */}
              <circle cx="268" cy="108" r="34" fill="#262C36" stroke="#090C12" strokeWidth="3" />
              <circle cx="268" cy="108" r="24" fill="#181C24" stroke="#475569" strokeWidth="1.5" />
              <circle cx="268" cy="108" r="16" fill="none" stroke="#64748B" strokeWidth="1" strokeDasharray="3 3" />
              {/* Right knurled windage knob */}
              <rect x="292" y="164" width="32" height="72" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.6" />
              {[176, 188, 200, 212, 224].map((y) => (
                <line key={y} x1="296" y1={y} x2="320" y2={y} stroke="#0B0E14" strokeWidth="2" />
              ))}
              {/* Outer housing ring (open hollow stroke so live camera passes right through center!) */}
              <circle cx="200" cy="200" r="110" fill="none" stroke={`url(#${bezelGradId})`} strokeWidth="18" />
              <circle cx="200" cy="200" r="119" fill="none" stroke="#080A0E" strokeWidth="3.5" />
              <circle
                cx="200"
                cy="200"
                r="102"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#0E121A'}
                strokeWidth="4"
              />
              {/* Tiny glass sheen glint */}
              <path
                d="M138 142 C156 122 182 114 206 116"
                fill="none"
                stroke="rgba(186,230,253,0.22)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {/* Front sight tip at very bottom */}
              <path d="M188 298 L194 278 L206 278 L212 298 Z" fill="#181D26" opacity="0.72" />
              {/* PUBG 2× green segmented ring + center dot */}
              <circle
                cx="200"
                cy="200"
                r="16"
                fill="none"
                stroke={reticleDotColor}
                strokeWidth="2.3"
                strokeDasharray="19 6"
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
              <line x1="200" y1="176" x2="200" y2="186" stroke={reticleDotColor} strokeWidth="2" />
              <line x1="200" y1="214" x2="200" y2="224" stroke={reticleDotColor} strokeWidth="2" />
              <line x1="176" y1="200" x2="186" y2="200" stroke={reticleDotColor} strokeWidth="2" />
              <line x1="214" y1="200" x2="224" y2="200" stroke={reticleDotColor} strokeWidth="2" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 3.8 : 2.9}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
            </>
          )}

          {/* ========== VARIANT 3: PUBG 3× SCOPE (MP5 — Yellow X + Red Ring + Offset Drum) ========== */}
          {variant === '3x' && (
            <>
              <rect x="86" y="286" width="38" height="16" rx="4" fill="#323A48" stroke="#090C12" strokeWidth="2.2" />
              <rect x="158" y="64" width="84" height="30" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.6" />
              <rect x="174" y="68" width="52" height="18" rx="3" fill="#232934" stroke="#0B0E14" strokeWidth="1.5" />
              <path
                d="M272 86 L310 100 C320 120 326 170 320 226 L300 222 C304 176 298 134 288 116 Z"
                fill="#1E242E"
                stroke="#080B10"
                strokeWidth="2.2"
              />
              <circle cx="268" cy="108" r="35" fill="#2A313D" stroke="#080B10" strokeWidth="3" />
              <circle cx="268" cy="108" r="24" fill="#171B22" stroke="#475569" strokeWidth="1.8" />
              <circle cx="268" cy="108" r="14" fill="none" stroke="#64748B" strokeWidth="1.2" strokeDasharray="2.5 2.5" />
              <rect x="292" y="160" width="34" height="78" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.6" />
              {[172, 184, 196, 208, 220, 230].map((y) => (
                <line key={y} x1="296" y1={y} x2="322" y2={y} stroke="#0B0E14" strokeWidth="2" />
              ))}
              {/* Hollow metal bezel ring keeping center camera crystal clear */}
              <circle cx="200" cy="200" r="110" fill="none" stroke={`url(#${bezelGradId})`} strokeWidth="18" />
              <circle cx="200" cy="200" r="119" fill="none" stroke="#080A0E" strokeWidth="3.5" />
              <circle
                cx="200"
                cy="200"
                r="102"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#0E121A'}
                strokeWidth="4"
              />
              <path
                d="M138 142 C156 122 182 114 206 116"
                fill="none"
                stroke="rgba(186,230,253,0.22)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path d="M188 298 L195 276 L205 276 L212 298 Z" fill="#181D26" opacity="0.72" />
              {/* Yellow diagonal crossbars + glowing red center circle */}
              <line x1="152" y1="152" x2="188" y2="188" stroke={headLocked ? '#FFD066' : '#EAB308'} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="248" y1="152" x2="212" y2="188" stroke={headLocked ? '#FFD066' : '#EAB308'} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="152" y1="248" x2="188" y2="212" stroke={headLocked ? '#FFD066' : '#EAB308'} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="248" y1="248" x2="212" y2="212" stroke={headLocked ? '#FFD066' : '#EAB308'} strokeWidth="2.2" strokeLinecap="round" />
              <circle
                cx="200"
                cy="200"
                r="13"
                fill="none"
                stroke={reticleDotColor}
                strokeWidth="2.4"
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 3.8 : 2.8}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
            </>
          )}

          {/* ========== VARIANT 4: PUBG 4× ACOG SCOPE (AK-47 / M249 — 4 Hex Bosses + Front Post + BDC) ========== */}
          {variant === '4x' && (
            <>
              <rect x="164" y="42" width="72" height="52" rx="6" fill="url(#acogSteel)" stroke="#0F172A" strokeWidth="2.6" />
              <rect x="172" y="54" width="56" height="8" rx="2" fill="#1E2530" opacity="0.72" />
              <rect x="308" y="158" width="38" height="84" rx="10" fill="url(#acogSteel)" stroke="#0F172A" strokeWidth="2.8" />
              <line x1="322" y1="164" x2="322" y2="236" stroke="#1E2530" strokeWidth="2" opacity="0.75" />

              {/* Hollow sculpted ACOG outer gunmetal chassis (100% open window inside!) */}
              <circle cx="200" cy="200" r="116" fill="none" stroke="url(#acogSteel)" strokeWidth="32" />
              <circle cx="200" cy="200" r="132" fill="none" stroke="#111827" strokeWidth="3.5" />

              {/* 4 Corner hex-bolt bosses */}
              {[
                { cx: 108, cy: 108 },
                { cx: 292, cy: 108 },
                { cx: 108, cy: 292 },
                { cx: 292, cy: 292 },
              ].map((b, i) => (
                <g key={i}>
                  <circle cx={b.cx} cy={b.cy} r="20" fill="#3B4656" stroke="#141A24" strokeWidth="2.8" />
                  <circle cx={b.cx} cy={b.cy} r="10.5" fill="#2A3340" stroke="#5A677A" strokeWidth="1.4" />
                </g>
              ))}

              {/* Recessed beveled dark eyecup rim */}
              <circle cx="200" cy="200" r="103" fill="none" stroke="#1A2029" strokeWidth="9" />
              <circle
                cx="200"
                cy="200"
                r="99"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : 'rgba(148,163,184,0.45)'}
                strokeWidth={personLocked || headLocked ? '3' : '1.4'}
              />
              <path
                d="M140 144 C158 124 184 116 208 118"
                fill="none"
                stroke="rgba(186,230,253,0.22)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {/* Compact front iron sight tip inside bottom edge */}
              <path
                d="M184 295 L192 260 L197 260 L198 242 L202 242 L203 260 L208 260 L216 295 Z"
                fill="#374151"
                stroke="#1F2937"
                strokeWidth="1.2"
                opacity="0.72"
              />
              {/* Crisp black horizontal stadia lines + range hash ticks */}
              <line x1="118" y1="200" x2="188" y2="200" stroke="#0B0F16" strokeWidth="2.4" />
              <line x1="212" y1="200" x2="282" y2="200" stroke="#0B0F16" strokeWidth="2.4" />
              {[-64, -46, -28, 28, 46, 64].map((dx) => (
                <line
                  key={`acog-hx-${dx}`}
                  x1={200 + dx}
                  y1={Math.abs(dx) === 46 ? 194 : 196}
                  x2={200 + dx}
                  y2={Math.abs(dx) === 46 ? 206 : 204}
                  stroke="#0B0F16"
                  strokeWidth="1.8"
                />
              ))}
              <line x1="200" y1="208" x2="200" y2="236" stroke="#0B0F16" strokeWidth="1.6" opacity="0.85" />
              <line x1="194" y1="218" x2="206" y2="218" stroke="#0B0F16" strokeWidth="1.4" />
              <line x1="196" y1="227" x2="204" y2="227" stroke="#0B0F16" strokeWidth="1.4" />
              {/* Glowing red ACOG chevron */}
              <path
                d="M192 208 L200 198 L208 208"
                fill="none"
                stroke={headLocked ? '#FFD066' : '#EF4444'}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: `drop-shadow(0 0 6px ${headLocked ? '#FFD066' : '#EF4444'})` }}
              />
              <circle cx="200" cy="200" r={headLocked ? 3 : 2.2} fill={headLocked ? '#FFD066' : '#EF4444'} />
            </>
          )}

          {/* ========== VARIANT 5: PUBG 6×/8× PRECISION SNIPER SCOPE (M24 / AWP) ========== */}
          {variant === 'sniper' && (
            <>
              <rect x="164" y="42" width="72" height="36" rx="6" fill={`url(#${bezelGradId})`} stroke="#07090F" strokeWidth="2.6" />
              {[176, 188, 200, 212, 224].map((x) => (
                <line key={x} x1={x} y1="48" x2={x} y2="72" stroke="#0B0E14" strokeWidth="2" />
              ))}
              <rect x="46" y="168" width="28" height="64" rx="5" fill={`url(#${bezelGradId})`} stroke="#07090F" strokeWidth="2.6" />
              <rect x="326" y="168" width="28" height="64" rx="5" fill={`url(#${bezelGradId})`} stroke="#07090F" strokeWidth="2.6" />

              {/* Hollow matte-black precision tube housing (crystal clear lens!) */}
              <circle cx="200" cy="200" r="123" fill="none" stroke="#10141D" strokeWidth="22" />
              <circle cx="200" cy="200" r="134" fill="none" stroke="#05070B" strokeWidth="4" />
              <circle cx="200" cy="200" r="115" fill="none" stroke="#2D3748" strokeWidth="5" />
              <circle
                cx="200"
                cy="200"
                r="112"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#0B0F18'}
                strokeWidth="3"
              />
              <path
                d="M128 134 C150 110 180 100 208 102"
                fill="none"
                stroke="rgba(186,230,253,0.22)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              {/* Heavy outer duplex posts */}
              <line x1="90" y1="200" x2="128" y2="200" stroke="#05070B" strokeWidth="4.5" />
              <line x1="272" y1="200" x2="310" y2="200" stroke="#05070B" strokeWidth="4.5" />
              <line x1="200" y1="272" x2="200" y2="310" stroke="#05070B" strokeWidth="4.5" />

              {/* Fine mil-dot crosshairs */}
              <line x1="90" y1="200" x2="192" y2="200" stroke="#0A0E16" strokeWidth="1.6" />
              <line x1="208" y1="200" x2="310" y2="200" stroke="#0A0E16" strokeWidth="1.6" />
              <line x1="200" y1="90" x2="200" y2="192" stroke="#0A0E16" strokeWidth="1.6" />
              <line x1="200" y1="208" x2="200" y2="310" stroke="#0A0E16" strokeWidth="1.6" />

              {[-66, -44, -22, 22, 44, 66].map((d) => (
                <g key={d}>
                  <circle cx={200 + d} cy="200" r="1.9" fill="#0A0E16" />
                  <circle cx="200" cy={200 + d} r="1.9" fill="#0A0E16" />
                </g>
              ))}
              <line x1="191" y1="234" x2="209" y2="234" stroke="#E2E8F0" strokeWidth="1" opacity="0.7" />
              <line x1="194" y1="256" x2="206" y2="256" stroke="#E2E8F0" strokeWidth="1" opacity="0.7" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 3.8 : 2.6}
                fill={headLocked ? '#FFD066' : personLocked ? '#EF4444' : '#22C55E'}
                style={{
                  filter: `drop-shadow(0 0 6px ${headLocked ? '#FFD066' : personLocked ? '#EF4444' : '#22C55E'})`,
                }}
              />
            </>
          )}

          {/* Lock-on dashed precision halo inside ANY optic */}
          {personLocked && (
            <circle
              cx="200"
              cy="200"
              r="14"
              fill="none"
              stroke={statusColor}
              strokeWidth="1.8"
              strokeDasharray="4 4"
            />
          )}

          {/* Crisp hitmarker X inside center of lens */}
          {hitmarker !== 'none' && (
            <path
              d="M187 187 L195 195 M213 187 L205 195 M187 213 L195 205 M213 213 L205 205"
              stroke={hitColor}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}
        </svg>

        {/* Compact magnification / lock badge tucked just inside top rim */}
        <span
          style={{ color: statusColor }}
          className="pointer-events-none absolute left-1/2 top-[11%] -translate-x-1/2 rounded-md bg-[#06080E]/75 px-1.5 py-[1px] font-mono text-[9px] font-extrabold leading-tight tracking-wider backdrop-blur-[2px]"
        >
          {badgeText}
        </span>

        {/* Tiny weapon/optic name tag tucked neatly onto the mount rail */}
        <span className="pointer-events-none absolute bottom-[21%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#06080E]/78 px-1.5 py-[1px] font-sans text-[8px] font-bold uppercase tracking-widest text-[#CBD5E1]/95">
          {scopeLabel ?? weaponLabel}
        </span>
      </div>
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
      <span
        className={`font-mono text-[9px] font-extrabold leading-none tabular-nums ${
          zoom > 1.05 ? (scopeActive ? 'text-[#38BDF8]' : 'text-[#FFD066]') : 'text-[#CBD2E6]'
        }`}
      >
        {zoom.toFixed(1)}×
      </span>

      <button
        type="button"
        onClick={() => stepZoom(0.5)}
        aria-label="Zoom in"
        className="flex h-5 w-5 touch-manipulation items-center justify-center rounded-md bg-white/10 text-white active:scale-90 sm:h-6 sm:w-6"
      >
        <Plus className="h-3 w-3" />
      </button>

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
        <div className="relative h-full w-1 overflow-hidden rounded-full bg-white/18">
          <div
            style={{ height: `${ratio * 100}%` }}
            className={`absolute inset-x-0 bottom-0 rounded-full ${
              scopeActive ? 'bg-[#38BDF8]' : 'bg-[#F5B942]'
            }`}
          />
        </div>

        {[0.25, 0.5, 0.75].map((tick) => (
          <span
            key={tick}
            style={{ bottom: `${tick * 100}%` }}
            className="pointer-events-none absolute right-0.5 h-px w-1 bg-white/30"
          />
        ))}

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
