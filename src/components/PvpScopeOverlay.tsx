import React, { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { ScopeStyle } from '../lib/pvpWeapons';

interface SniperScopeOverlayProps {
  zoom: number;
  maxZoom: number;
  aimXPct?: number;
  aimYPct?: number;
  isDragging?: boolean;
  personLocked: boolean;
  headLocked: boolean;
  weaponLabel: string;
  scopeStyle?: ScopeStyle;
  scopeLabel?: string;
  recoil: boolean;
  hitmarker: 'none' | 'normal' | 'crit' | 'blocked';
}

/**
 * Authentic PUBG Mobile floating gun-mounted optic overlays rendered directly
 * over the bright live camera feed (NO full-screen blackout blind!):
 * - 'reddot' (2× M9 Pistol): Open arched Red Dot frame on Picatinny rail mount
 * - 'holo'   (2× M870 Shotgun): Rugged 2× tube optic with green circle-dot reticle
 * - 'acog'   (3× MP5): Machined 3× tube optic with yellow diagonal X & red ring
 * - 'acog'   (4× AK-47 / M249): Gunmetal 4× ACOG with 4 hex-bolt bosses, front iron
 *            sight post, and horizontal BDC range ticks
 * - 'sniper' (6× M24 / 8× AWP): Precision sculpted sniper optic with knurled turrets
 *            and mildot stadia lines
 *
 * The exact aiming dot sits at (200, 200) inside the square 400×400 SVG, centered
 * mathematically on (aimXPct%, aimYPct%) so dragging the scope anywhere on screen
 * lines up shots pixel-perfectly.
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
  scopeStyle = 'sniper',
  scopeLabel,
  recoil,
  hitmarker,
}) => {
  // Choose authentic PUBG optic variant based on weapon style + magnification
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

  const scopeSizeClass =
    variant === 'reddot'
      ? 'h-[min(76vw,78vh)] w-[min(76vw,78vh)]'
      : variant === 'sniper'
      ? 'h-[min(86vw,88vh)] w-[min(86vw,88vh)]'
      : 'h-[min(82vw,84vh)] w-[min(82vw,84vh)]';

  const badgeText = headLocked
    ? 'HEAD LOCK'
    : personLocked
    ? 'LOCKED'
    : `${zoom.toFixed(1)}×`;

  const glassGradId = `pubgGlass-${variant}`;
  const bezelGradId = `pubgBezel-${variant}`;
  const railGradId = `pubgRail-${variant}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-[22] overflow-hidden">
      {/* Subtle peripheral eye-relief shadow ONLY for long-range 6×/8× snipers */}
      {variant === 'sniper' && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at ${aimXPct}% ${aimYPct}%, rgba(0,0,0,0) 24%, rgba(3,5,10,0.42) 56%, rgba(3,5,10,0.78) 100%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />
      )}

      {/* Draggable Floating Gun-Mounted PUBG Scope */}
      <div
        style={{
          left: `${aimXPct}%`,
          top: `${aimYPct}%`,
          transform: `translate(-50%, -50%) scale(${recoil ? 1.055 : 1}) translateY(${recoil ? -4 : 0}px)`,
        }}
        className={`pointer-events-none absolute ${scopeSizeClass} will-change-transform ${
          isDragging ? '' : 'transition-transform duration-75 ease-out'
        }`}
      >
        <svg
          viewBox="0 0 400 400"
          className="h-full w-full overflow-visible drop-shadow-[0_14px_26px_rgba(0,0,0,0.72)]"
        >
          <defs>
            <radialGradient id={glassGradId} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor="rgba(224,242,254,0.03)" />
              <stop offset="72%" stopColor="rgba(15,23,42,0.08)" />
              <stop offset="93%" stopColor="rgba(2,6,14,0.42)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.78)" />
            </radialGradient>
            <linearGradient id={bezelGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4A5568" />
              <stop offset="30%" stopColor="#2A313D" />
              <stop offset="68%" stopColor="#1B202A" />
              <stop offset="100%" stopColor="#3B4252" />
            </linearGradient>
            <linearGradient id={railGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0F131A" />
              <stop offset="18%" stopColor="#323946" />
              <stop offset="50%" stopColor="#1E242E" />
              <stop offset="82%" stopColor="#394150" />
              <stop offset="100%" stopColor="#0F131A" />
            </linearGradient>
            <linearGradient id="acogSteel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5D6B7D" />
              <stop offset="28%" stopColor="#3F4A59" />
              <stop offset="72%" stopColor="#2E3744" />
              <stop offset="100%" stopColor="#4D596B" />
            </linearGradient>
          </defs>

          {/* ========== VARIANT 1: PUBG OPEN RED DOT SIGHT (M9 Pistol 2×) ========== */}
          {variant === 'reddot' && (
            <>
              {/* Chunky weapon receiver & Picatinny riser base beneath glass */}
              <path
                d="M158 312 L242 312 L254 418 L146 418 Z"
                fill={`url(#${railGradId})`}
                stroke="#0B0E14"
                strokeWidth="2.5"
              />
              {/* Rail cross slots */}
              {[330, 348, 366, 384, 402].map((y) => (
                <rect key={y} x="164" y={y} width="72" height="5" rx="1.5" fill="#0B0E14" opacity="0.82" />
              ))}
              {/* Red-dot riser housing block */}
              <rect
                x="148"
                y="264"
                width="104"
                height="50"
                rx="7"
                fill={`url(#${bezelGradId})`}
                stroke="#090C12"
                strokeWidth="2.5"
              />
              <rect x="156" y="272" width="88" height="10" rx="2" fill="#0F131A" opacity="0.7" />
              {/* Lower mounting lug & battery screw */}
              <rect x="142" y="286" width="10" height="22" rx="3" fill="#1F2632" stroke="#090C12" strokeWidth="1.8" />
              <circle cx="246" cy="288" r="8" fill="#1C222D" stroke="#090C12" strokeWidth="2" />
              <line x1="241" y1="288" x2="251" y2="288" stroke="#4A5568" strokeWidth="1.5" />

              {/* Arched ultra-clean metallic reflex hood */}
              <path
                d="M138 264 L138 190 C138 142 162 126 200 126 C238 126 262 142 262 190 L262 264 Z"
                fill="rgba(224,242,254,0.04)"
                stroke="#181D26"
                strokeWidth="12"
                strokeLinejoin="round"
              />
              {/* Metallic edge highlight */}
              <path
                d="M138 264 L138 190 C138 142 162 126 200 126 C238 126 262 142 262 190 L262 264"
                fill="none"
                stroke={personLocked || headLocked ? statusColor : '#5A6577'}
                strokeWidth="1.8"
                opacity="0.78"
              />
              {/* Subtle curved glass reflection glint */}
              <path
                d="M156 164 C172 144 198 138 220 142"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Crisp glowing PUBG red dot + tiny halo */}
              <circle cx="200" cy="200" r="9" fill={reticleDotColor} opacity="0.24" />
              <circle
                cx="200"
                cy="200"
                r={headLocked ? 4.8 : 4.1}
                fill={reticleDotColor}
                style={{ filter: `drop-shadow(0 0 8px ${reticleDotColor})` }}
              />
              <circle cx="200" cy="200" r="1.4" fill="#FFE4E6" />
            </>
          )}

          {/* ========== VARIANT 2: PUBG 2× SCOPE (M870 — Green Ring Dot + Top-Right Drum) ========== */}
          {variant === '2x' && (
            <>
              {/* Picatinny rifle rail & lower clamp mount */}
              <path
                d="M148 310 L252 310 L264 420 L136 420 Z"
                fill={`url(#${railGradId})`}
                stroke="#0B0E14"
                strokeWidth="2.5"
              />
              {[330, 348, 366, 384, 402].map((y) => (
                <rect key={y} x="158" y={y} width="84" height="5.5" rx="1.5" fill="#0A0D12" opacity="0.82" />
              ))}
              {/* Left quick-detach clamp lever */}
              <rect x="82" y="294" width="44" height="18" rx="4" fill="#2A313D" stroke="#090C12" strokeWidth="2.2" />
              <rect x="92" y="274" width="16" height="26" rx="3" fill="#465062" stroke="#090C12" strokeWidth="2" />

              {/* Front gunmetal iron sight base peeking at bottom of tube */}
              <path
                d="M180 296 L184 268 L194 268 L196 254 L204 254 L206 268 L216 268 L220 296 Z"
                fill="#1D222B"
                stroke="#0A0D12"
                strokeWidth="1.6"
              />

              {/* Top elevation cap */}
              <rect x="160" y="64" width="80" height="28" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.5" />
              <rect x="166" y="72" width="68" height="7" rx="2" fill="#0F131A" opacity="0.65" />

              {/* Upper-right offset battery/illuminator drum with textured knurl */}
              <circle cx="268" cy="108" r="34" fill="#262C36" stroke="#090C12" strokeWidth="3" />
              <circle cx="268" cy="108" r="24" fill="#181C24" stroke="#475569" strokeWidth="1.5" />
              <circle cx="268" cy="108" r="16" fill="none" stroke="#64748B" strokeWidth="1" strokeDasharray="3 3" />

              {/* Side windage turret knob */}
              <rect x="292" y="164" width="32" height="72" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.6" />
              {[176, 188, 200, 212, 224].map((y) => (
                <line key={y} x1="296" y1={y} x2="320" y2={y} stroke="#0B0E14" strokeWidth="2" />
              ))}

              {/* Main cylindrical tube housing + thick rubberized rim */}
              <circle cx="200" cy="200" r="118" fill={`url(#${bezelGradId})`} stroke="#080A0E" strokeWidth="4" />
              <circle
                cx="200"
                cy="200"
                r="102"
                fill={`url(#${glassGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#11151E'}
                strokeWidth="5"
              />
              <circle cx="200" cy="200" r="99" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />

              {/* Subtle curved inner lens shadow & front sight silhouette inside bottom of glass */}
              <path
                d="M174 294 L182 272 L195 272 L197 260 L203 260 L205 272 L218 272 L226 294 Z"
                fill="#11151E"
                opacity="0.72"
              />

              {/* Iconic PUBG 2× green segmented ring + center dot reticle */}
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
              {/* Picatinny rifle rail & lower receiver */}
              <path
                d="M144 308 L256 308 L270 422 L130 422 Z"
                fill={`url(#${railGradId})`}
                stroke="#0B0E14"
                strokeWidth="2.5"
              />
              {[326, 344, 362, 380, 398].map((y) => (
                <rect key={y} x="154" y={y} width="92" height="5.5" rx="1.5" fill="#090C12" opacity="0.86" />
              ))}
              {/* Top rail center groove */}
              <line x1="200" y1="312" x2="200" y2="418" stroke="#475569" strokeWidth="1.2" opacity="0.45" />

              {/* Left clamp mount block */}
              <rect x="86" y="294" width="38" height="16" rx="4" fill="#323A48" stroke="#090C12" strokeWidth="2.2" />

              {/* Top chunky elevation turret */}
              <rect x="158" y="64" width="84" height="30" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.6" />
              <rect x="174" y="68" width="52" height="18" rx="3" fill="#232934" stroke="#0B0E14" strokeWidth="1.5" />

              {/* Upper-right angled illuminator cylinder (signature 3× silhouette!) */}
              <path
                d="M272 86 L310 100 C320 120 326 170 320 226 L300 222 C304 176 298 134 288 116 Z"
                fill="#1E242E"
                stroke="#080B10"
                strokeWidth="2.2"
              />
              <circle cx="268" cy="108" r="35" fill="#2A313D" stroke="#080B10" strokeWidth="3" />
              <circle cx="268" cy="108" r="24" fill="#171B22" stroke="#475569" strokeWidth="1.8" />
              <circle cx="268" cy="108" r="14" fill="none" stroke="#64748B" strokeWidth="1.2" strokeDasharray="2.5 2.5" />

              {/* Right knurled windage knob */}
              <rect x="292" y="160" width="34" height="78" rx="6" fill={`url(#${bezelGradId})`} stroke="#090C12" strokeWidth="2.6" />
              {[172, 184, 196, 208, 220, 230].map((y) => (
                <line key={y} x1="296" y1={y} x2="322" y2={y} stroke="#0B0E14" strokeWidth="2" />
              ))}

              {/* Main black machined scope body */}
              <circle cx="200" cy="200" r="118" fill={`url(#${bezelGradId})`} stroke="#080A0E" strokeWidth="4" />
              <circle
                cx="200"
                cy="200"
                r="102"
                fill={`url(#${glassGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#0E121A'}
                strokeWidth="5"
              />
              <circle cx="200" cy="200" r="98" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />

              {/* Front gun iron sight tip at bottom inside lens */}
              <path
                d="M178 296 L186 270 L196 270 L198 255 L202 255 L204 270 L214 270 L222 296 Z"
                fill="#181D26"
                opacity="0.72"
              />

              {/* Iconic PUBG 3× yellow diagonal crossbars + glowing red center circle & dot */}
              <line
                x1="152"
                y1="152"
                x2="188"
                y2="188"
                stroke={headLocked ? '#FFD066' : '#EAB308'}
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.92"
              />
              <line
                x1="248"
                y1="152"
                x2="212"
                y2="188"
                stroke={headLocked ? '#FFD066' : '#EAB308'}
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.92"
              />
              <line
                x1="152"
                y1="248"
                x2="188"
                y2="212"
                stroke={headLocked ? '#FFD066' : '#EAB308'}
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.92"
              />
              <line
                x1="248"
                y1="248"
                x2="212"
                y2="212"
                stroke={headLocked ? '#FFD066' : '#EAB308'}
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.92"
              />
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
              {/* Bottom rifle barrel & front rail */}
              <path
                d="M158 318 L242 318 L254 422 L146 422 Z"
                fill={`url(#${railGradId})`}
                stroke="#0B0E14"
                strokeWidth="2.5"
              />

              {/* Heavy top elevation turret tower */}
              <rect x="164" y="42" width="72" height="52" rx="6" fill="url(#acogSteel)" stroke="#0F172A" strokeWidth="2.6" />
              <rect x="172" y="54" width="56" height="8" rx="2" fill="#1E2530" opacity="0.72" />

              {/* Thick right windage turret cap */}
              <rect x="308" y="158" width="38" height="84" rx="10" fill="url(#acogSteel)" stroke="#0F172A" strokeWidth="2.8" />
              <line x1="322" y1="164" x2="322" y2="236" stroke="#1E2530" strokeWidth="2" opacity="0.75" />

              {/* Thick sculpted ACOG outer gunmetal chassis */}
              <circle cx="200" cy="200" r="132" fill="url(#acogSteel)" stroke="#111827" strokeWidth="3.5" />

              {/* 4 Signature corner hex-bolt mounting bosses (matches Screenshot 1!) */}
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

              {/* Recessed beveled dark rubber eyecup rim */}
              <circle cx="200" cy="200" r="108" fill="#1A2029" stroke="#0B0F16" strokeWidth="3" />
              {/* Clear magnified lens interior */}
              <circle
                cx="200"
                cy="200"
                r="99"
                fill={`url(#${glassGradId})`}
                stroke={personLocked || headLocked ? statusColor : 'rgba(148,163,184,0.38)'}
                strokeWidth={personLocked || headLocked ? '3' : '1.4'}
              />

              {/* Signature front iron sight post peeking up from bottom inside the 4× lens! */}
              <path
                d="M174 295 L186 244 L194 244 L196 226 L204 226 L206 244 L214 244 L226 295 Z"
                fill="#4B5563"
                stroke="#1F2937"
                strokeWidth="1.5"
                opacity="0.72"
              />
              <rect x="197.5" y="218" width="5" height="16" rx="1" fill="#1F2937" opacity="0.88" />

              {/* Crisp black horizontal stadia lines with rangefinder tick marks */}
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
              {/* Subtle vertical BDC bullet-drop spine */}
              <line x1="200" y1="208" x2="200" y2="236" stroke="#0B0F16" strokeWidth="1.6" opacity="0.85" />
              <line x1="194" y1="218" x2="206" y2="218" stroke="#0B0F16" strokeWidth="1.4" />
              <line x1="196" y1="227" x2="204" y2="227" stroke="#0B0F16" strokeWidth="1.4" />

              {/* Crisp glowing ACOG red chevron & center pinpoint */}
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
              {/* Heavy sniper chassis & cheek rail below */}
              <path
                d="M148 318 L252 318 L266 422 L134 422 Z"
                fill={`url(#${railGradId})`}
                stroke="#06080D"
                strokeWidth="2.5"
              />
              {/* Precision knurled top elevation drum */}
              <rect x="164" y="42" width="72" height="36" rx="6" fill={`url(#${bezelGradId})`} stroke="#07090F" strokeWidth="2.6" />
              {[176, 188, 200, 212, 224].map((x) => (
                <line key={x} x1={x} y1="48" x2={x} y2="72" stroke="#0B0E14" strokeWidth="2" />
              ))}
              {/* Left parallax drum */}
              <rect x="46" y="168" width="28" height="64" rx="5" fill={`url(#${bezelGradId})`} stroke="#07090F" strokeWidth="2.6" />
              {/* Right windage drum */}
              <rect x="326" y="168" width="28" height="64" rx="5" fill={`url(#${bezelGradId})`} stroke="#07090F" strokeWidth="2.6" />

              {/* Thick anodized matte-black sniper tube & bezel */}
              <circle cx="200" cy="200" r="134" fill="#10141D" stroke="#05070B" strokeWidth="4" />
              <circle cx="200" cy="200" r="120" fill="#1E2430" stroke="#374151" strokeWidth="1.6" />
              <circle
                cx="200"
                cy="200"
                r="112"
                fill={`url(#${glassGradId})`}
                stroke={personLocked || headLocked ? statusColor : '#0B0F18'}
                strokeWidth="3.5"
              />

              {/* Heavy outer duplex posts */}
              <line x1="90" y1="200" x2="128" y2="200" stroke="#05070B" strokeWidth="4.5" />
              <line x1="272" y1="200" x2="310" y2="200" stroke="#05070B" strokeWidth="4.5" />
              <line x1="200" y1="272" x2="200" y2="310" stroke="#05070B" strokeWidth="4.5" />

              {/* Ultra-fine precision crosshair wires */}
              <line x1="90" y1="200" x2="192" y2="200" stroke="#0A0E16" strokeWidth="1.6" />
              <line x1="208" y1="200" x2="310" y2="200" stroke="#0A0E16" strokeWidth="1.6" />
              <line x1="200" y1="90" x2="200" y2="192" stroke="#0A0E16" strokeWidth="1.6" />
              <line x1="200" y1="208" x2="200" y2="310" stroke="#0A0E16" strokeWidth="1.6" />

              {/* Crisp illuminated mil-dot ticks */}
              {[-66, -44, -22, 22, 44, 66].map((d) => (
                <g key={d}>
                  <circle cx={200 + d} cy="200" r="1.9" fill="#0A0E16" />
                  <circle cx="200" cy={200 + d} r="1.9" fill="#0A0E16" />
                </g>
              ))}
              {/* Subtle vertical stadia drop hashes */}
              <line x1="191" y1="234" x2="209" y2="234" stroke="#E2E8F0" strokeWidth="1" opacity="0.7" />
              <line x1="194" y1="256" x2="206" y2="256" stroke="#E2E8F0" strokeWidth="1" opacity="0.7" />

              {/* Pinpoint illuminated center dot */}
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

          {/* Crisp PUBG white/gold/red hitmarker X inside center of lens */}
          {hitmarker !== 'none' && (
            <path
              d="M187 187 L195 195 M213 187 L205 195 M187 213 L195 205 M213 213 L205 205"
              stroke={hitColor}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}
        </svg>

        {/* Compact floating magnification / lock badge right under the optic top rim */}
        <span
          style={{ color: statusColor }}
          className="pointer-events-none absolute left-1/2 top-[11%] -translate-x-1/2 rounded-md bg-[#06080E]/75 px-1.5 py-[1px] font-mono text-[9px] font-extrabold leading-tight tracking-wider backdrop-blur-[2px]"
        >
          {badgeText}
        </span>

        {/* Tiny weapon/optic name tag tucked neatly at bottom bezel */}
        <span className="pointer-events-none absolute bottom-[12%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#06080E]/72 px-1.5 py-[1px] font-sans text-[8px] font-bold uppercase tracking-widest text-[#CBD5E1]/90">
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
 * Stops pointer events so adjusting zoom never fires a weapon or pans aim.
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
