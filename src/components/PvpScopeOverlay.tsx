import React, { useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { PvpWeaponId, ScopeStyle } from '../lib/pvpWeapons';

export interface SniperScopeOverlayProps {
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
  /** Matches outer camera pan/scale so magnified lens aligns pixel-for-pixel while camera moves with aim. */
  cameraPanX?: number;
  cameraPanY?: number;
  outerScale?: number;
}

/**
 * Full-length, shoulder-grounded gun-attached ADS weapon chassis + both tactical
 * gloved hands & forearm sleeves extending all the way past the bottom edge of
 * the screen (y=780) so the gun + scope NEVER look like they are floating in air.
 */
const AttachedGunChassis: React.FC<{ weaponId: PvpWeaponId; recoil: boolean }> = ({
  weaponId,
  recoil,
}) => {
  const isWood = weaponId === 'rifle' || weaponId === 'shotgun';
  const isBeltLmg = weaponId === 'lmg';
  const isSniper = weaponId === 'm24' || weaponId === 'sniper';
  const isPistol = weaponId === 'pistol';
  const isSmg = weaponId === 'smg';
  const kickY = recoil ? 8 : 0;

  if (isPistol) {
    return (
      <g transform={`translate(0, ${kickY})`} className="transition-transform duration-75 ease-out">
        {/* Left & Right tactical forearm sleeves reaching off bottom of screen (anchored in hands!) */}
        <path
          d="M114 456 L10 880 L146 880 L176 472 Z"
          fill="#1B212C"
          stroke="#090C12"
          strokeWidth="3"
        />
        <path
          d="M286 456 L390 880 L254 880 L224 472 Z"
          fill="#1B212C"
          stroke="#090C12"
          strokeWidth="3"
        />
        {/* Sleeve seam lines & wrist cuff straps */}
        <path d="M98 520 L166 530 M302 520 L234 530" stroke="#0B0E14" strokeWidth="6" />
        <rect x="92" y="478" width="66" height="16" rx="4" fill="#10141B" stroke="#334155" strokeWidth="1.5" transform="rotate(-14 125 486)" />
        <rect x="242" y="478" width="66" height="16" rx="4" fill="#10141B" stroke="#334155" strokeWidth="1.5" transform="rotate(14 275 486)" />

        {/* Two-hand tactical gloved grip wrapping lower pistol frame */}
        <path
          d="M122 390 C130 338 150 324 174 324 L226 324 C250 324 270 338 278 390 L292 505 L108 505 Z"
          fill="#1D222B"
          stroke="#0A0C10"
          strokeWidth="2.8"
        />
        {/* Gloved knuckles & wrapped fingers */}
        <path
          d="M140 358 Q200 344 260 358 M132 394 Q200 382 268 394 M126 432 Q200 422 274 432"
          fill="none"
          stroke="#394252"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Machined M9 tactical pistol slide rear + frame */}
        <path
          d="M150 282 L250 282 L262 332 L252 406 L148 406 L138 332 Z"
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
        {/* Exposed steel hammer spur & beaver tail */}
        <path d="M188 386 L212 386 L208 424 L192 424 Z" fill="#334155" stroke="#090C12" strokeWidth="2" />
        {/* Extended grip butt reaching toward wrists */}
        <path d="M158 428 L242 428 L254 550 L146 550 Z" fill="#14181F" stroke="#090C12" strokeWidth="2.4" />
      </g>
    );
  }

  return (
    <g transform={`translate(0, ${kickY})`} className="transition-transform duration-75 ease-out">
      {/* Grounded Left & Right tactical forearm sleeves extending FAR below bottom edge of screen */}
      <path
        d="M92 430 L-138 890 L70 890 L142 470 Z"
        fill="#19202B"
        stroke="#080A0E"
        strokeWidth="3.2"
      />
      <path
        d="M308 430 L538 890 L330 890 L258 470 Z"
        fill="#19202B"
        stroke="#080A0E"
        strokeWidth="3.2"
      />
      {/* Tactical fabric sleeve creases + dark cuff straps */}
      <path d="M40 560 L118 574 M360 560 L282 574" stroke="#0E131B" strokeWidth="7" strokeLinecap="round" />
      <path d="M-8 660 L96 676 M408 660 L304 676" stroke="#263042" strokeWidth="3.5" opacity="0.55" />
      <path d="M72 470 L140 484 M328 470 L260 484" stroke="#334155" strokeWidth="4" opacity="0.7" />

      {/* Gloved support hands gripping the sides of the receiver / handguard */}
      <path
        d="M68 486 C74 402 104 358 142 344 L258 344 C296 358 326 402 332 486 L342 612 L58 612 Z"
        fill="#171C24"
        stroke="#080A0E"
        strokeWidth="2.8"
      />
      <path
        d="M84 446 C108 408 134 390 156 382 M316 446 C292 408 266 390 244 382"
        fill="none"
        stroke="#364050"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M78 518 Q128 504 152 518 M322 518 Q272 504 248 518"
        fill="none"
        stroke="#2B3442"
        strokeWidth="4.5"
        strokeLinecap="round"
      />

      {/* Heavy full-length rifle buttstock + lower receiver anchored ALL THE WAY down off-screen! */}
      <path
        d="M118 520 L282 520 L324 890 L76 890 Z"
        fill={
          isWood
            ? 'url(#pubgWood)'
            : isSniper && weaponId === 'sniper'
            ? 'url(#pubgAwpGreen)'
            : '#1A1F28'
        }
        stroke="#080A0E"
        strokeWidth="3.2"
      />
      {/* Buttstock comb highlight & sling mount rivets */}
      <rect x="180" y="532" width="40" height="358" rx="6" fill="#0B0F16" opacity="0.28" />
      <circle cx="152" cy="566" r="4.5" fill="#475569" stroke="#0B0E14" strokeWidth="1.6" />
      <circle cx="248" cy="566" r="4.5" fill="#475569" stroke="#0B0E14" strokeWidth="1.6" />
      <circle cx="144" cy="660" r="4.5" fill="#475569" stroke="#0B0E14" strokeWidth="1.6" />
      <circle cx="256" cy="660" r="4.5" fill="#475569" stroke="#0B0E14" strokeWidth="1.6" />

      {/* Wide steel receiver body directly clamping the scope mount & extending down to stock */}
      <path
        d="M138 304 L262 304 L286 558 L114 558 Z"
        fill={isSniper && weaponId === 'sniper' ? 'url(#pubgAwpGreen)' : 'url(#pubgGunMetal)'}
        stroke="#080A0E"
        strokeWidth="3.2"
      />

      {/* Ambient contact shadow where the heavy scope rings clamp down on the receiver */}
      <rect x="130" y="308" width="140" height="12" rx="4" fill="#05070B" opacity="0.58" />

      {/* Heavy steel scope mounting rings & cross-bolts locking tube tightly to gun rail */}
      <rect x="130" y="290" width="140" height="24" rx="5" fill="#171C25" stroke="#06080C" strokeWidth="2.8" />
      <line x1="138" y1="294" x2="262" y2="294" stroke="#64748B" strokeWidth="1.2" opacity="0.45" />
      <rect x="114" y="294" width="20" height="16" rx="2.5" fill="url(#turretSteel)" stroke="#080A0E" strokeWidth="2" />
      <rect x="266" y="294" width="20" height="16" rx="2.5" fill="url(#turretSteel)" stroke="#080A0E" strokeWidth="2" />
      <polygon points="124,298 128,300 128,304 124,306 120,304 120,300" fill="#0D1117" stroke="#64748B" strokeWidth="0.8" />
      <polygon points="276,298 280,300 280,304 276,306 272,304 272,300" fill="#0D1117" stroke="#64748B" strokeWidth="0.8" />

      {/* Top Picatinny rail spine with 3D beveled steel teeth running down the full top of the gun */}
      <rect x="164" y="314" width="72" height="242" fill="#0E121A" stroke="#06080C" strokeWidth="1.8" />
      <line x1="166" y1="316" x2="166" y2="554" stroke="#475569" strokeWidth="1" opacity="0.35" />
      <line x1="234" y1="316" x2="234" y2="554" stroke="#475569" strokeWidth="1" opacity="0.35" />
      {[322, 338, 354, 370, 386, 402, 418, 434, 450, 466, 482, 498, 514, 530, 544].map((y) => (
        <g key={y}>
          <rect x="168" y={y} width="64" height="6.8" rx="1.4" fill="#2A3342" />
          <line x1="170" y1={y + 1} x2="230" y2={y + 1} stroke="#64748B" strokeWidth="0.9" opacity="0.52" />
        </g>
      ))}

      {/* Gun-specific furniture & iconic hardware details! */}
      {isWood && (
        <>
          <path
            d="M124 328 L156 328 L144 556 L102 556 Z"
            fill="url(#pubgWood)"
            stroke="#271206"
            strokeWidth="2.4"
          />
          <path
            d="M244 328 L276 328 L298 556 L256 556 Z"
            fill="url(#pubgWood)"
            stroke="#271206"
            strokeWidth="2.4"
          />
          <line x1="138" y1="336" x2="122" y2="546" stroke="#451A03" strokeWidth="1.6" opacity="0.58" />
          <line x1="262" y1="336" x2="278" y2="546" stroke="#451A03" strokeWidth="1.6" opacity="0.58" />
          {weaponId === 'rifle' && (
            <path
              d="M266 364 L306 356 L310 372 L270 382 Z"
              fill="#334155"
              stroke="#090C12"
              strokeWidth="2.2"
            />
          )}
        </>
      )}

      {isSmg && (
        <>
          <path d="M130 328 L160 328 L150 556 L110 556 Z" fill="#1F242E" stroke="#090C12" strokeWidth="2.4" />
          <path d="M240 328 L270 328 L290 556 L250 556 Z" fill="#1F242E" stroke="#090C12" strokeWidth="2.4" />
          {[348, 368, 388, 408, 428, 448, 468, 488, 508].map((y) => (
            <g key={y}>
              <line x1="122" y1={y} x2="154" y2={y} stroke="#0B0E14" strokeWidth="3" />
              <line x1="246" y1={y} x2="278" y2={y} stroke="#0B0E14" strokeWidth="3" />
            </g>
          ))}
          <rect x="92" y="346" width="38" height="14" rx="5" fill="#2A3240" stroke="#080A0E" strokeWidth="2" />
        </>
      )}

      {isBeltLmg && (
        <>
          <rect x="114" y="324" width="34" height="170" rx="4" fill="#1E2530" stroke="#080A0E" strokeWidth="2.6" />
          {[334, 349, 364, 379, 394, 409, 424, 439, 454].map((y) => (
            <g key={y}>
              <rect x="78" y={y} width="52" height="9.5" rx="3" fill="#D97706" stroke="#78350F" strokeWidth="1.2" />
              <rect x="112" y={y + 1.5} width="12" height="6" rx="1" fill="#FEF08A" opacity="0.72" />
              <rect x="98" y={y - 1} width="8" height="11.5" rx="1" fill="#111827" />
            </g>
          ))}
          <rect x="242" y="330" width="30" height="218" rx="4" fill="#2A313D" stroke="#080A0E" strokeWidth="2.4" />
        </>
      )}

      {isSniper && (
        <>
          {/* Sculpted bolt-action receiver + oversized tactical bolt handle & knob on right */}
          <path
            d="M262 356 L316 372 L310 392 L262 376 Z"
            fill="#475569"
            stroke="#090C12"
            strokeWidth="2.6"
          />
          <circle cx="318" cy="382" r="15" fill="#1E242E" stroke="#080A0E" strokeWidth="2.8" />
          <circle cx="314" cy="378" r="4.5" fill="#64748B" opacity="0.65" />
          {/* Raised precision cheek rest comb along left edge + adjustable dial */}
          <rect x="102" y="352" width="30" height="112" rx="6" fill="#1E242E" stroke="#090C12" strokeWidth="2.4" />
          <circle cx="117" cy="408" r="7" fill="#475569" stroke="#080A0E" strokeWidth="1.8" />
          {/* AWP iconic thumbhole side ridges */}
          {weaponId === 'sniper' && (
            <>
              <rect x="132" y="566" width="24" height="68" rx="8" fill="#111913" opacity="0.65" />
              <rect x="244" y="566" width="24" height="68" rx="8" fill="#111913" opacity="0.65" />
            </>
          )}
        </>
      )}
    </g>
  );
};

/**
 * Authentic PUBG Mobile gun-attached optic overlays with:
 * - Full-length shoulder-anchored gun & gloved arms reaching off bottom of screen (NEVER floating!)
 * - Smooth connected gun + scope swing following your aim drag (while staying inside HUD bounds)
 * - Crystal-clear circular glass aperture (with real magnified PiP camera lens in PvP)
 */
export const SniperScopeOverlay: React.FC<SniperScopeOverlayProps> = ({
  zoom,
  maxZoom,
  aimXPct = 50,
  aimYPct = 50,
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
  cameraPanX = 0,
  cameraPanY = 0,
  outerScale = 1,
}) => {
  const lensVideoRef = useRef<HTMLVideoElement | null>(null);
  const scopeBoxRef = useRef<HTMLDivElement | null>(null);
  const lensClipRef = useRef<HTMLDivElement | null>(null);
  const lensInnerRef = useRef<HTMLDivElement | null>(null);
  const stockGroupRef = useRef<SVGGElement | null>(null);
  const targetPosRef = useRef({ x: aimXPct, y: aimYPct });
  const smoothPosRef = useRef({ x: aimXPct, y: aimYPct });
  const velRef = useRef({ x: 0, y: 0 });
  const smoothTiltRef = useRef(0);
  const targetZoomRef = useRef(zoom);
  const smoothZoomRef = useRef(zoom);
  const targetOuterScaleRef = useRef(outerScale);
  const recoilFlagRef = useRef(recoil);
  const smoothRecoilRef = useRef(0);

  targetPosRef.current.x = aimXPct;
  targetPosRef.current.y = aimYPct;
  targetZoomRef.current = zoom;
  targetOuterScaleRef.current = outerScale;
  recoilFlagRef.current = recoil;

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

  const scopeDim =
    variant === 'reddot'
      ? 'min(60vw, 62vh)'
      : variant === 'sniper'
      ? 'min(64vw, 66vh)'
      : 'min(62vw, 64vh)';

  // Exact circle radius fraction matching each optic's SVG glass aperture (viewBox 400×400)
  const lensFrac =
    variant === 'reddot'
      ? 0.148
      : variant === 'sniper'
      ? 0.28
      : variant === '4x'
      ? 0.2475
      : 0.255;

  // Critically-damped 60fps spring glide with real rifle inertia banking, breathing sway, smooth optical zoom & elastic recoil!
  useEffect(() => {
    let rafId = 0;
    let lastPerf = performance.now();
    const startPerf = lastPerf;

    const step = (nowPerf: number) => {
      const dt = Math.min(0.036, Math.max(0.001, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;
      const elapsed = (nowPerf - startPerf) / 1000;

      const cur = smoothPosRef.current;
      const tgt = targetPosRef.current;
      const vel = velRef.current;

      // Critically-damped spring (zeta ~0.90: crisp response, silky inertia, zero jitter)
      const ax = (tgt.x - cur.x) * 260 - vel.x * 29;
      const ay = (tgt.y - cur.y) * 260 - vel.y * 29;
      vel.x += ax * dt;
      vel.y += ay * dt;
      cur.x += vel.x * dt;
      cur.y += vel.y * dt;

      // Subtle living micro-breathing sway (imperceptibly tiny so shots stay dead-accurate)
      const breathX = Math.sin(elapsed * 1.15) * 0.14;
      const breathY = Math.sin(elapsed * 2.3) * 0.085;

      // Natural rifle inertia roll/bank when panning quickly left or right
      const targetTilt = Math.max(-3.2, Math.min(3.2, vel.x * 0.11));
      smoothTiltRef.current += (targetTilt - smoothTiltRef.current) * (1 - Math.exp(-dt * 16));

      // Elastic recoil kick & velvet recovery
      if (recoilFlagRef.current) {
        smoothRecoilRef.current = Math.min(1, smoothRecoilRef.current + (1 - smoothRecoilRef.current) * 0.65);
      } else {
        smoothRecoilRef.current *= Math.exp(-dt * 14);
      }
      const rk = smoothRecoilRef.current;

      // Silky optical zoom interpolation inside the glass lens (like turning a real zoom dial)
      const zTarget = Math.max(1, targetZoomRef.current);
      smoothZoomRef.current += (zTarget - smoothZoomRef.current) * (1 - Math.exp(-dt * 13));
      const lensScale = Math.max(1, smoothZoomRef.current / Math.max(1, targetOuterScaleRef.current));

      const cx = cur.x + breathX;
      const cy = cur.y + breathY;
      if (scopeBoxRef.current) {
        scopeBoxRef.current.style.left = `${cx.toFixed(3)}%`;
        scopeBoxRef.current.style.top = `${cy.toFixed(3)}%`;
        scopeBoxRef.current.style.transform = `translate(-50%, -50%) translate3d(0, ${(rk * 5.5).toFixed(2)}px, 0) rotate(${smoothTiltRef.current.toFixed(2)}deg) scale(${(1 + rk * 0.022).toFixed(4)})`;
      }
      if (lensClipRef.current) {
        const clip = `circle(calc(${scopeDim} * ${lensFrac}) at ${cx.toFixed(3)}% ${cy.toFixed(3)}%)`;
        lensClipRef.current.style.clipPath = clip;
        lensClipRef.current.style.setProperty('-webkit-clip-path', clip);
      }
      if (lensInnerRef.current) {
        lensInnerRef.current.style.transformOrigin = `${cx.toFixed(3)}% ${cy.toFixed(3)}%`;
        lensInnerRef.current.style.transform = `scale(${lensScale.toFixed(4)})`;
      }
      if (stockGroupRef.current) {
        const ang = Math.max(-18, Math.min(18, (cx - 50) * 0.36 - smoothTiltRef.current * 0.45));
        stockGroupRef.current.setAttribute('transform', `rotate(${ang.toFixed(2)} 200 294)`);
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [lensFrac, scopeDim]);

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

  const badgeText = headLocked
    ? 'HEAD LOCK'
    : personLocked
    ? 'LOCKED'
    : `${zoom.toFixed(1)}×`;

  const lensRingGradId = `pubgGlassRim-${variant}`;
  const bezelGradId = `pubgBezel-${variant}`;
  const railGradId = `pubgRail-${variant}`;

  const initClip = `circle(calc(${scopeDim} * ${lensFrac}) at ${aimXPct}% ${aimYPct}%)`;
  const initStockDeg = Math.max(-18, Math.min(18, (aimXPct - 50) * 0.34));

  return (
    <div className="pointer-events-none fixed inset-0 z-[22] overflow-hidden">
      {/* REAL MAGNIFIED LIVE CAMERA LENS INSIDE THE SCOPE CIRCLE (PvP PiP optical zoom) */}
      {lensStream && (
        <div
          ref={lensClipRef}
          style={{
            clipPath: initClip,
            WebkitClipPath: initClip,
          }}
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div
            ref={lensInnerRef}
            style={{
              transformOrigin: `${aimXPct}% ${aimYPct}%`,
              transform: `scale(${Math.max(1, zoom / Math.max(1, outerScale))})`,
            }}
            className="fixed inset-0 will-change-transform"
          >
            <div
              style={{
                transform: `translate3d(${cameraPanX}px, ${cameraPanY}px, 0) scale(${Math.max(1, outerScale)})`,
                transformOrigin: 'center center',
              }}
              className="h-full w-full will-change-transform"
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
        </div>
      )}

      {/* Grounded Full-Length Gun + Attached Scope + Tactical Gloved Arms gliding smoothly with ONE single target dot */}
      <div
        ref={scopeBoxRef}
        style={{
          left: `${aimXPct}%`,
          top: `${aimYPct}%`,
          width: scopeDim,
          height: scopeDim,
          transform: 'translate(-50%, -50%)',
        }}
        className="pointer-events-none absolute will-change-[left,top]"
      >
        <svg
          viewBox="0 0 400 400"
          className="h-full w-full overflow-visible drop-shadow-[0_10px_22px_rgba(0,0,0,0.52)]"
        >
          <defs>
            {/* Crystal-clear multi-coated optical glass edge tint */}
            <radialGradient id={lensRingGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="82%" stopColor="rgba(186,230,253,0.03)" />
              <stop offset="94%" stopColor="rgba(12,18,28,0.16)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.44)" />
            </radialGradient>
            <linearGradient id={bezelGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6B788E" />
              <stop offset="18%" stopColor="#3B4556" />
              <stop offset="48%" stopColor="#1F2530" />
              <stop offset="76%" stopColor="#2F3847" />
              <stop offset="100%" stopColor="#4F5B70" />
            </linearGradient>
            <linearGradient id={railGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0D1118" />
              <stop offset="22%" stopColor="#3A4454" />
              <stop offset="50%" stopColor="#1B212C" />
              <stop offset="78%" stopColor="#455064" />
              <stop offset="100%" stopColor="#0D1118" />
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
              <stop offset="0%" stopColor="#748399" />
              <stop offset="22%" stopColor="#4A5668" />
              <stop offset="55%" stopColor="#2B3442" />
              <stop offset="82%" stopColor="#3B4657" />
              <stop offset="100%" stopColor="#606E82" />
            </linearGradient>
            <linearGradient id="turretSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5C697E" />
              <stop offset="35%" stopColor="#2B3340" />
              <stop offset="72%" stopColor="#181D26" />
              <stop offset="100%" stopColor="#475366" />
            </linearGradient>
            <linearGradient id="fiberRed" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7F1D1D" />
              <stop offset="35%" stopColor="#EF4444" />
              <stop offset="62%" stopColor="#FCA5A5" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
            {/* Subtle rubberized eyepiece finish & brushed anodized micro-grain */}
            <pattern id="pubgBrushedGrain" width="6" height="6" patternUnits="userSpaceOnUse">
              <line x1="0" y1="1.5" x2="6" y2="1.5" stroke="rgba(255,255,255,0.035)" strokeWidth="0.6" />
              <line x1="0" y1="4.5" x2="6" y2="4.5" stroke="rgba(0,0,0,0.06)" strokeWidth="0.6" />
            </pattern>
            <linearGradient id="lensChromaEdge" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgba(56,189,248,0.24)" />
              <stop offset="50%" stopColor="rgba(255,255,255,0)" />
              <stop offset="100%" stopColor="rgba(16,185,129,0.18)" />
            </linearGradient>
          </defs>

          {/* Attached Full-Length Gun, Rail, Buttstock & Tactical Gloved Arms grounded to bottom edge */}
          <g ref={stockGroupRef} transform={`rotate(${initStockDeg.toFixed(2)} 200 294)`}>
            <AttachedGunChassis weaponId={weaponId} recoil={recoil} />
          </g>

          {/* ========== VARIANT 1: ULTRA-DETAILED OPEN RED DOT SIGHT (M9 Pistol) ========== */}
          {variant === 'reddot' && (
            <>
              {/* Machined lower battery deck + brightness dial */}
              <rect x="128" y="256" width="144" height="22" rx="4" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.4" />
              <rect x="138" y="261" width="124" height="7" rx="2" fill="#12161E" opacity="0.82" />
              {/* Side brightness knob */}
              <rect x="266" y="230" width="18" height="32" rx="4" fill="url(#turretSteel)" stroke="#090C12" strokeWidth="2" />
              {[236, 242, 248, 254].map((y) => (
                <line key={y} x1="269" y1={y} x2="281" y2={y} stroke="#0B0E14" strokeWidth="1.4" />
              ))}
              {/* Left quick-detach lever screw */}
              <circle cx="136" cy="267" r="6" fill="#2A3240" stroke="#090C12" strokeWidth="1.8" />
              <line x1="133" y1="267" x2="139" y2="267" stroke="#94A3B8" strokeWidth="1.2" />
              {/* Outer chamfered hood frame */}
              <path
                d="M134 258 L134 188 C134 136 159 118 200 118 C241 118 266 136 266 188 L266 258 Z"
                fill="none"
                stroke="#0B0E14"
                strokeWidth="18"
                strokeLinejoin="round"
              />
              <path
                d="M134 258 L134 188 C134 136 159 118 200 118 C241 118 266 136 266 188 L266 258 Z"
                fill="none"
                stroke={`url(#${bezelGradId})`}
                strokeWidth="13"
                strokeLinejoin="round"
              />
              {/* Inner metallic bevel & optical lock highlight */}
              <path
                d="M141 254 L141 190 C141 144 163 126 200 126 C237 126 259 144 259 190 L259 254"
                fill="none"
                stroke={personLocked || headLocked ? statusColor : '#64748B'}
                strokeWidth="1.6"
                opacity="0.78"
              />
              {/* Recessed top windage Allen screws */}
              <circle cx="145" cy="186" r="3" fill="#0F131A" stroke="#64748B" strokeWidth="0.9" />
              <circle cx="255" cy="186" r="3" fill="#0F131A" stroke="#64748B" strokeWidth="0.9" />
              {/* Subtle dual-tone AR lens reflection arcs */}
              <path d="M154 160 C172 138 198 132 224 137" fill="none" stroke="rgba(186,230,253,0.28)" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M236 232 C244 220 248 206 248 192" fill="none" stroke="rgba(244,114,182,0.16)" strokeWidth="1.8" strokeLinecap="round" />
              {/* Emitter diode housing peeking gently at bottom center */}
              <rect x="190" y="246" width="20" height="10" rx="2" fill="#181D26" stroke="#475569" strokeWidth="1" />
              <circle cx="200" cy="249" r="2.2" fill={reticleDotColor} opacity="0.75" />
              {/* Crisp 2-tier glowing PUBG reflex dot */}
              <circle cx="200" cy="200" r="10.5" fill={reticleDotColor} opacity="0.16" />
              <circle cx="200" cy="200" r="6" fill={reticleDotColor} opacity="0.34" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 4.4 : 3.5}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 8px ${reticleDotColor})` }}
              />
              <circle cx="200" cy="200" r="1.25" fill="#FFF1F2" />
            </>
          )}

          {/* ========== VARIANT 2: ULTRA-DETAILED PUBG 2× SCOPE (M870) ========== */}
          {variant === '2x' && (
            <>
              {/* Left quick-detach throw lever & Picatinny clamp boss */}
              <path d="M72 282 L124 274 L124 304 L76 300 Z" fill={`url(#${bezelGradId})`} stroke="#080A0F" strokeWidth="2.4" />
              <rect x="84" y="256" width="20" height="32" rx="4" fill="#3B4556" stroke="#080A0F" strokeWidth="2.2" />
              <circle cx="94" cy="268" r="4.5" fill="#141820" stroke="#64748B" strokeWidth="1.2" />
              {/* Top knurled elevation turret drum with engraved clicks */}
              <rect x="158" y="54" width="84" height="34" rx="6" fill={`url(#${bezelGradId})`} stroke="#080A0F" strokeWidth="2.6" />
              <rect x="164" y="60" width="72" height="10" rx="2" fill="#141820" stroke="#334155" strokeWidth="1" />
              {[169, 177, 185, 193, 200, 207, 215, 223, 231].map((x) => (
                <line key={x} x1={x} y1="73" x2={x} y2={x === 200 ? 84 : 81} stroke={x === 200 ? '#F8FAFC' : '#94A3B8'} strokeWidth={x === 200 ? 1.8 : 1.1} />
              ))}
              {/* Upper-right angled battery/illumination pod */}
              <circle cx="268" cy="108" r="36" fill="#1D232E" stroke="#080A0F" strokeWidth="3.2" />
              <circle cx="268" cy="108" r="29" fill="url(#turretSteel)" stroke="#475569" strokeWidth="1.6" />
              <circle cx="268" cy="108" r="21" fill="#151922" stroke="#334155" strokeWidth="1.4" />
              {/* Cross-knurled cap slots */}
              {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <line
                    key={deg}
                    x1={268 + Math.cos(rad) * 22}
                    y1={108 + Math.sin(rad) * 22}
                    x2={268 + Math.cos(rad) * 28}
                    y2={108 + Math.sin(rad) * 28}
                    stroke="#0A0D12"
                    strokeWidth="2.2"
                  />
                );
              })}
              <line x1="256" y1="108" x2="280" y2="108" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
              {/* Right knurled windage knob */}
              <rect x="292" y="158" width="38" height="84" rx="7" fill="url(#turretSteel)" stroke="#080A0F" strokeWidth="2.8" />
              {[168, 178, 188, 198, 208, 218, 228].map((y) => (
                <line key={y} x1="297" y1={y} x2="325" y2={y} stroke="#0B0F17" strokeWidth="2.2" />
              ))}
              <line x1="326" y1="200" x2="331" y2="200" stroke="#F8FAFC" strokeWidth="2" />
              {/* Heavy hollow CNC housing + stepped threaded inner baffle rings */}
              <circle cx="200" cy="200" r="112" fill="none" stroke={`url(#${bezelGradId})`} strokeWidth="22" />
              <circle cx="200" cy="200" r="123" fill="none" stroke="#07090E" strokeWidth="3.6" />
              <circle cx="200" cy="200" r="106" fill="none" stroke="#0E121A" strokeWidth="4" />
              <circle cx="200" cy="200" r="102.5" fill="none" stroke="#2D3748" strokeWidth="1.4" strokeDasharray="6 3" />
              <circle
                cx="200"
                cy="200"
                r="101"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#121822'}
                strokeWidth="3.2"
              />
              {/* Top rim specular glint & subtle multi-coat glass reflections */}
              <path d="M126 126 C154 100 194 92 232 98" fill="none" stroke="rgba(226,232,240,0.34)" strokeWidth="2" strokeLinecap="round" />
              <path d="M138 144 C156 124 182 115 208 117" fill="none" stroke="rgba(167,243,208,0.22)" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M250 256 C264 242 272 224 274 206" fill="none" stroke="rgba(125,211,252,0.16)" strokeWidth="1.8" strokeLinecap="round" />
              {/* Front tactical iron sight post peeking softly inside bottom rim */}
              <path d="M186 299 L194 272 L198 272 L199 258 L201 258 L202 272 L206 272 L214 299 Z" fill="#1E2530" stroke="#0B0F17" strokeWidth="1.2" opacity="0.78" />
              {/* Crisp PUBG 2× illuminated green rangefinder ring + ticks + pinpoint dot */}
              <circle cx="200" cy="200" r="18" fill="none" stroke="#052E16" strokeWidth="3.6" opacity="0.55" />
              <circle
                cx="200"
                cy="200"
                r="18"
                fill="none"
                stroke={reticleDotColor}
                strokeWidth="2.2"
                strokeDasharray="21 7.2"
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
              <line x1="200" y1="170" x2="200" y2="185" stroke={reticleDotColor} strokeWidth="1.9" strokeLinecap="round" />
              <line x1="200" y1="215" x2="200" y2="230" stroke={reticleDotColor} strokeWidth="1.9" strokeLinecap="round" />
              <line x1="170" y1="200" x2="185" y2="200" stroke={reticleDotColor} strokeWidth="1.9" strokeLinecap="round" />
              <line x1="215" y1="200" x2="230" y2="200" stroke={reticleDotColor} strokeWidth="1.9" strokeLinecap="round" />
              <circle cx="200" cy="200" r="6" fill={reticleDotColor} opacity="0.22" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 3.8 : 2.8}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
              <circle cx="200" cy="200" r="1" fill="#DCFCE7" />
            </>
          )}

          {/* ========== VARIANT 3: ULTRA-DETAILED PUBG 3× SCOPE (MP5) ========== */}
          {variant === '3x' && (
            <>
              {/* Left quick-detach clamp & screw boss */}
              <path d="M74 282 L126 276 L126 304 L78 300 Z" fill={`url(#${bezelGradId})`} stroke="#080A0F" strokeWidth="2.4" />
              <circle cx="94" cy="290" r="5" fill="#181D26" stroke="#64748B" strokeWidth="1.2" />
              {/* Iconic PUBG 3× armored tether strap wrapping right drum to windage knob */}
              <path
                d="M270 80 L314 96 C328 126 334 172 326 234 L302 228 C308 178 302 134 290 112 Z"
                fill="#1D232E"
                stroke="#07090F"
                strokeWidth="2.4"
              />
              {/* Top elevation housing with fiber-optic strip */}
              <rect x="156" y="54" width="88" height="36" rx="6" fill={`url(#${bezelGradId})`} stroke="#080A0F" strokeWidth="2.6" />
              <rect x="172" y="61" width="56" height="10" rx="3" fill="#181D26" stroke="#475569" strokeWidth="1.2" />
              <line x1="176" y1="66" x2="224" y2="66" stroke="url(#fiberRed)" strokeWidth="4.2" strokeLinecap="round" />
              {[168, 180, 192, 200, 208, 220, 232].map((x) => (
                <line key={x} x1={x} y1="75" x2={x} y2={x === 200 ? 86 : 83} stroke={x === 200 ? '#F8FAFC' : '#94A3B8'} strokeWidth={x === 200 ? 1.8 : 1.1} />
              ))}
              {/* Angled upper-right battery drum with fine radial knurling */}
              <circle cx="268" cy="108" r="36" fill="#212834" stroke="#080A0F" strokeWidth="3.2" />
              <circle cx="268" cy="108" r="28" fill="url(#turretSteel)" stroke="#475569" strokeWidth="1.6" />
              <circle cx="268" cy="108" r="19" fill="#151922" stroke="#334155" strokeWidth="1.4" />
              {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <line
                    key={deg}
                    x1={268 + Math.cos(rad) * 20}
                    y1={108 + Math.sin(rad) * 20}
                    x2={268 + Math.cos(rad) * 27}
                    y2={108 + Math.sin(rad) * 27}
                    stroke="#0A0D12"
                    strokeWidth="2.2"
                  />
                );
              })}
              {/* Right knurled windage knob */}
              <rect x="292" y="156" width="38" height="86" rx="7" fill="url(#turretSteel)" stroke="#080A0F" strokeWidth="2.8" />
              {[168, 178, 188, 198, 208, 218, 228].map((y) => (
                <line key={y} x1="297" y1={y} x2="325" y2={y} stroke="#0B0F17" strokeWidth="2.2" />
              ))}
              {/* Heavy hollow bezel + dual dark baffle rings */}
              <circle cx="200" cy="200" r="112" fill="none" stroke={`url(#${bezelGradId})`} strokeWidth="22" />
              <circle cx="200" cy="200" r="123" fill="none" stroke="#07090E" strokeWidth="3.6" />
              <circle cx="200" cy="200" r="106" fill="none" stroke="#0E121A" strokeWidth="4.2" />
              <circle cx="200" cy="200" r="102.5" fill="none" stroke="#2D3748" strokeWidth="1.4" strokeDasharray="5 3" />
              <circle
                cx="200"
                cy="200"
                r="101"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#121822'}
                strokeWidth="3.2"
              />
              {/* Specular highlights & AR sheen */}
              <path d="M126 126 C154 100 194 92 232 98" fill="none" stroke="rgba(226,232,240,0.34)" strokeWidth="2" strokeLinecap="round" />
              <path d="M138 144 C156 124 182 115 208 117" fill="none" stroke="rgba(253,224,71,0.18)" strokeWidth="2.8" strokeLinecap="round" />
              {/* Front iron sight blade peeking cleanly from bottom */}
              <path d="M186 299 L194 270 L198 270 L199 254 L201 254 L202 270 L206 270 L214 299 Z" fill="#1E2530" stroke="#0B0F17" strokeWidth="1.2" opacity="0.78" />
              {/* Crisp PUBG 3× yellow diagonal crosshairs with mil hash ticks + glowing red tactical circle */}
              <g stroke="#0A0D12" strokeWidth="3.8" strokeLinecap="round" opacity="0.52">
                <line x1="146" y1="146" x2="188" y2="188" />
                <line x1="254" y1="146" x2="212" y2="188" />
                <line x1="146" y1="254" x2="188" y2="212" />
                <line x1="254" y1="254" x2="212" y2="212" />
              </g>
              <g stroke={headLocked ? '#FFD066' : '#FACC15'} strokeWidth="2" strokeLinecap="round">
                <line x1="146" y1="146" x2="188" y2="188" />
                <line x1="254" y1="146" x2="212" y2="188" />
                <line x1="146" y1="254" x2="188" y2="212" />
                <line x1="254" y1="254" x2="212" y2="212" />
              </g>
              {/* Subtle black BDC drop ticks below ring */}
              <line x1="200" y1="215" x2="200" y2="244" stroke="#0B0F16" strokeWidth="1.6" opacity="0.82" />
              {[222, 230, 238].map((y, idx) => (
                <line key={y} x1={196 - idx} y1={y} x2={204 + idx} y2={y} stroke="#0B0F16" strokeWidth="1.3" opacity="0.85" />
              ))}
              <circle
                cx="200"
                cy="200"
                r="14"
                fill="none"
                stroke={reticleDotColor}
                strokeWidth="2.3"
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 3.8 : 2.8}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 6px ${reticleDotColor})` }}
              />
              <circle cx="200" cy="200" r="1" fill="#FFE4E6" />
            </>
          )}

          {/* ========== VARIANT 4: ULTRA-DETAILED PUBG 4× ACOG (AK-47 / M249) ========== */}
          {variant === '4x' && (
            <>
              {/* Top elevation housing + glowing red fiber-optic collector rod */}
              <rect x="160" y="34" width="80" height="58" rx="8" fill="url(#acogSteel)" stroke="#0A0F18" strokeWidth="2.8" />
              <rect x="168" y="42" width="64" height="16" rx="4" fill="#181F2B" stroke="#475569" strokeWidth="1.3" />
              <rect x="174" y="46" width="52" height="8" rx="4" fill="url(#fiberRed)" />
              <line x1="178" y1="48" x2="222" y2="48" stroke="#FECACA" strokeWidth="1.3" opacity="0.7" strokeLinecap="round" />
              {[172, 184, 192, 200, 208, 216, 228].map((x) => (
                <line key={x} x1={x} y1="64" x2={x} y2={x === 200 ? 78 : 74} stroke={x === 200 ? '#F8FAFC' : '#94A3B8'} strokeWidth={x === 200 ? 1.8 : 1.1} />
              ))}
              {/* Right heavy knurled windage cap + lanyard retention ring */}
              <rect x="310" y="152" width="40" height="96" rx="10" fill="url(#acogSteel)" stroke="#0A0F18" strokeWidth="2.8" />
              {[164, 174, 184, 194, 204, 214, 224, 234].map((y) => (
                <line key={y} x1="316" y1={y} x2="344" y2={y} stroke="#141A24" strokeWidth="2.2" />
              ))}
              <line x1="312" y1="158" x2="312" y2="242" stroke="#64748B" strokeWidth="1.4" opacity="0.6" />
              {/* Left tethered cap lug */}
              <rect x="58" y="176" width="22" height="48" rx="5" fill="#2A3342" stroke="#0A0F18" strokeWidth="2.4" />
              <circle cx="69" cy="200" r="6" fill="#141A24" stroke="#64748B" strokeWidth="1.2" />
              {/* Hollow sculpted cast-gunmetal ACOG body (100% open lens window!) */}
              <circle cx="200" cy="200" r="118" fill="none" stroke="url(#acogSteel)" strokeWidth="36" />
              <circle cx="200" cy="200" r="136" fill="none" stroke="#0A0F18" strokeWidth="3.8" />
              <circle cx="200" cy="200" r="127" fill="none" stroke="#94A3B8" strokeWidth="0.9" opacity="0.28" />
              {/* 4 Oversized corner mounting bosses with recessed steel Allen hex bolts */}
              {[
                { cx: 108, cy: 108 },
                { cx: 292, cy: 108 },
                { cx: 108, cy: 292 },
                { cx: 292, cy: 292 },
              ].map((b, i) => (
                <g key={i}>
                  <circle cx={b.cx} cy={b.cy} r="22" fill="#3B4656" stroke="#0D121B" strokeWidth="3" />
                  <circle cx={b.cx} cy={b.cy} r="13" fill="#232B38" stroke="#64748B" strokeWidth="1.4" />
                  <polygon
                    points={`${b.cx},${b.cy - 6} ${b.cx + 5.2},${b.cy - 3} ${b.cx + 5.2},${b.cy + 3} ${b.cx},${b.cy + 6} ${b.cx - 5.2},${b.cy + 3} ${b.cx - 5.2},${b.cy - 3}`}
                    fill="#11161F"
                    stroke="#475569"
                    strokeWidth="0.9"
                  />
                </g>
              ))}
              {/* Stepped dark eyecup bezel + threaded inner baffle rings */}
              <circle cx="200" cy="200" r="105" fill="none" stroke="#131922" strokeWidth="11" />
              <circle cx="200" cy="200" r="101.5" fill="none" stroke="#334155" strokeWidth="1.2" strokeDasharray="4 3" />
              <circle
                cx="200"
                cy="200"
                r="99"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : 'rgba(148,163,184,0.52)'}
                strokeWidth={personLocked || headLocked ? '3' : '1.6'}
              />
              {/* Optical multi-coat glass reflection arcs */}
              <path d="M138 144 C156 122 184 114 210 116" fill="none" stroke="rgba(186,230,253,0.26)" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M248 258 C264 242 272 222 274 202" fill="none" stroke="rgba(248,113,113,0.14)" strokeWidth="1.8" strokeLinecap="round" />
              {/* Realistic M4/AK triangular front iron sight post inside bottom edge */}
              <path
                d="M180 296 L190 258 L196 258 L198 238 L202 238 L204 258 L210 258 L220 296 Z"
                fill="#29313D"
                stroke="#0F172A"
                strokeWidth="1.4"
                opacity="0.8"
              />
              <line x1="199" y1="240" x2="199" y2="256" stroke="#64748B" strokeWidth="0.9" opacity="0.6" />
              {/* Crisp black BDC horizontal stadia lines + precision hash ticks + range bars */}
              <line x1="112" y1="200" x2="188" y2="200" stroke="#080B10" strokeWidth="2.4" />
              <line x1="212" y1="200" x2="288" y2="200" stroke="#080B10" strokeWidth="2.4" />
              <line x1="112" y1="200" x2="132" y2="200" stroke="#080B10" strokeWidth="4.2" />
              <line x1="268" y1="200" x2="288" y2="200" stroke="#080B10" strokeWidth="4.2" />
              {[-64, -48, -32, -18, 18, 32, 48, 64].map((dx) => (
                <line
                  key={`acog-hx-${dx}`}
                  x1={200 + dx}
                  y1={Math.abs(dx) === 48 ? 193 : 196}
                  x2={200 + dx}
                  y2={Math.abs(dx) === 48 ? 207 : 204}
                  stroke="#080B10"
                  strokeWidth={Math.abs(dx) === 48 ? 1.9 : 1.3}
                />
              ))}
              {/* Vertical BDC bullet-drop compensation ladder */}
              <line x1="200" y1="208" x2="200" y2="246" stroke="#080B10" strokeWidth="1.7" />
              <line x1="191" y1="216" x2="209" y2="216" stroke="#080B10" strokeWidth="1.6" />
              <line x1="193" y1="226" x2="207" y2="226" stroke="#080B10" strokeWidth="1.5" />
              <line x1="195" y1="235" x2="205" y2="235" stroke="#080B10" strokeWidth="1.4" />
              {/* Micro rangefinder numerals etched on glass */}
              <text x="213" y="218" fill="#0B0F16" fontSize="6" fontWeight="800" opacity="0.72">4</text>
              <text x="211" y="228" fill="#0B0F16" fontSize="6" fontWeight="800" opacity="0.72">6</text>
              {/* Razor-sharp illuminated red ACOG chevron + precision center point */}
              <path
                d="M191 209 L200 198 L209 209"
                fill="none"
                stroke={headLocked ? '#FFD066' : '#EF4444'}
                strokeWidth="2.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: `drop-shadow(0 0 7px ${headLocked ? '#FFD066' : '#EF4444'})` }}
              />
              <circle cx="200" cy="200" r={headLocked ? 3 : 2.1} fill={headLocked ? '#FFD066' : '#EF4444'} />
              <circle cx="200" cy="200" r="0.9" fill="#FEE2E2" />
            </>
          )}

          {/* ========== VARIANT 5: ULTRA-DETAILED 6×/8× PRECISION SNIPER SCOPE (M24 / AWP) ========== */}
          {variant === 'sniper' && (
            <>
              {/* Tall exposed tactical elevation turret with etched mil-click numbers */}
              <rect x="158" y="34" width="84" height="46" rx="7" fill="url(#turretSteel)" stroke="#05070B" strokeWidth="2.8" />
              <rect x="166" y="40" width="68" height="14" rx="3" fill="#151B24" stroke="#475569" strokeWidth="1.2" />
              {[172, 184, 192, 200, 208, 216, 228].map((x) => (
                <line key={x} x1={x} y1="58" x2={x} y2={x === 200 ? 74 : 70} stroke={x === 200 ? '#F8FAFC' : '#CBD5E1'} strokeWidth={x === 200 ? 1.9 : 1.1} />
              ))}
              <text x="171" y="50" fill="#CBD5E1" fontSize="6.2" fontWeight="700" fontFamily="monospace">2</text>
              <text x="198" y="50" fill="#FDE047" fontSize="6.5" fontWeight="800" fontFamily="monospace">0</text>
              <text x="223" y="50" fill="#CBD5E1" fontSize="6.2" fontWeight="700" fontFamily="monospace">2</text>
              {/* Left parallax focus turret + right windage turret */}
              <rect x="38" y="162" width="36" height="76" rx="6" fill="url(#turretSteel)" stroke="#05070B" strokeWidth="2.8" />
              {[172, 182, 192, 200, 208, 218, 228].map((y) => (
                <line key={`plx-${y}`} x1="43" y1={y} x2="69" y2={y} stroke="#0B0F17" strokeWidth="2" />
              ))}
              <rect x="326" y="162" width="36" height="76" rx="6" fill="url(#turretSteel)" stroke="#05070B" strokeWidth="2.8" />
              {[172, 182, 192, 200, 208, 218, 228].map((y) => (
                <line key={`wnd-${y}`} x1="331" y1={y} x2="357" y2={y} stroke="#0B0F17" strokeWidth="2" />
              ))}
              {/* Dual machined scope ring clamps at bottom shoulders */}
              <circle cx="118" cy="296" r="14" fill="#2A3342" stroke="#05070B" strokeWidth="2.6" />
              <circle cx="118" cy="296" r="6" fill="#0F131A" stroke="#64748B" strokeWidth="1.2" />
              <circle cx="282" cy="296" r="14" fill="#2A3342" stroke="#05070B" strokeWidth="2.6" />
              <circle cx="282" cy="296" r="6" fill="#0F131A" stroke="#64748B" strokeWidth="1.2" />
              {/* Hollow precision anodized tube + stepped matte-black anti-glare baffle rings */}
              <circle cx="200" cy="200" r="124" fill="none" stroke={`url(#${bezelGradId})`} strokeWidth="24" />
              <circle cx="200" cy="200" r="136" fill="none" stroke="#05070B" strokeWidth="4" />
              <circle cx="200" cy="200" r="117" fill="none" stroke="#0C1018" strokeWidth="6" />
              <circle cx="200" cy="200" r="113.5" fill="none" stroke="#334155" strokeWidth="1.4" strokeDasharray="6 3" />
              <circle
                cx="200"
                cy="200"
                r="112"
                fill={`url(#${lensRingGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#0B0F18'}
                strokeWidth="3"
              />
              {/* Crisp optical lens coating reflections */}
              <path d="M124 132 C148 106 180 96 212 99" fill="none" stroke="rgba(186,230,253,0.28)" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M254 268 C272 248 282 224 284 200" fill="none" stroke="rgba(56,189,248,0.16)" strokeWidth="1.8" strokeLinecap="round" />
              {/* Heavy tapered outer duplex posts */}
              <line x1="88" y1="200" x2="128" y2="200" stroke="#05070B" strokeWidth="5.2" />
              <line x1="272" y1="200" x2="312" y2="200" stroke="#05070B" strokeWidth="5.2" />
              <line x1="200" y1="272" x2="200" y2="312" stroke="#05070B" strokeWidth="5.2" />
              <line x1="200" y1="88" x2="200" y2="118" stroke="#05070B" strokeWidth="3.2" />
              {/* First-focal-plane fine etched crosshairs */}
              <line x1="88" y1="200" x2="193" y2="200" stroke="#0A0E16" strokeWidth="1.5" />
              <line x1="207" y1="200" x2="312" y2="200" stroke="#0A0E16" strokeWidth="1.5" />
              <line x1="200" y1="88" x2="200" y2="193" stroke="#0A0E16" strokeWidth="1.5" />
              <line x1="200" y1="207" x2="200" y2="312" stroke="#0A0E16" strokeWidth="1.5" />
              {/* Precision mil-dots + subtle windage Christmas-tree holdover grid */}
              {[-66, -44, -22, 22, 44, 66].map((d) => (
                <g key={d}>
                  <circle cx={200 + d} cy="200" r="2" fill="#0A0E16" />
                  <circle cx="200" cy={200 + d} r="2" fill="#0A0E16" />
                  <line x1={200 + d} y1="196" x2={200 + d} y2="204" stroke="#0A0E16" strokeWidth="1" opacity="0.7" />
                </g>
              ))}
              {/* Lower holdover windage bars for long-range sniping */}
              {[222, 244, 266].map((y, row) => (
                <g key={y} opacity="0.75">
                  <line x1={186 - row * 12} y1={y} x2={214 + row * 12} y2={y} stroke="#0A0E16" strokeWidth="1" />
                  <circle cx={188 - row * 8} cy={y} r="1.2" fill="#0A0E16" />
                  <circle cx={212 + row * 8} cy={y} r="1.2" fill="#0A0E16" />
                </g>
              ))}
              <text x="218" y="224" fill="#E2E8F0" fontSize="6" fontWeight="700" fontFamily="monospace" opacity="0.7">300</text>
              <text x="228" y="246" fill="#E2E8F0" fontSize="6" fontWeight="700" fontFamily="monospace" opacity="0.7">500</text>
              {/* Razor-sharp illuminated mil-dot center point */}
              <circle cx="200" cy="200" r="6" fill={headLocked ? '#FFD066' : personLocked ? '#EF4444' : '#22C55E'} opacity="0.22" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 3.8 : 2.6}
                fill={headLocked ? '#FFD066' : personLocked ? '#EF4444' : '#22C55E'}
                style={{
                  filter: `drop-shadow(0 0 6px ${headLocked ? '#FFD066' : personLocked ? '#EF4444' : '#22C55E'})`,
                }}
              />
              <circle cx="200" cy="200" r="1" fill="#F0FDF4" />
            </>
          )}

          {/* Ultra-subtle optical multi-coat dispersion ring + brushed finish sheen across magnified optics */}
          {variant !== 'reddot' && (
            <g pointerEvents="none">
              <circle
                cx="200"
                cy="200"
                r={variant === 'sniper' ? 111.5 : variant === '4x' ? 98.5 : 100.5}
                fill="none"
                stroke="url(#lensChromaEdge)"
                strokeWidth="2"
              />
              <circle
                cx="200"
                cy="200"
                r={variant === 'sniper' ? 124 : variant === '4x' ? 118 : 112}
                fill="none"
                stroke="url(#pubgBrushedGrain)"
                strokeWidth={variant === '4x' ? 32 : 20}
              />
            </g>
          )}

          {/* Lock-on dashed precision halo right on the scope dot (sole target indicator!) */}
          {personLocked && (
            <circle
              cx="200"
              cy="200"
              r="14"
              fill="none"
              stroke={statusColor}
              strokeWidth="1.9"
              strokeDasharray="4 4"
            />
          )}

          {/* Crisp hitmarker X directly on the scope's center dot */}
          {hitmarker !== 'none' && (
            <path
              d="M186 186 L195 195 M214 186 L205 195 M186 214 L195 205 M214 214 L205 205"
              stroke={hitColor}
              strokeWidth="3"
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
