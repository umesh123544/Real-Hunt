import React from 'react';
import { PvpWeaponId } from '../lib/pvpWeapons';

interface WeaponGraphicProps {
  weaponId: PvpWeaponId;
  className?: string;
  showScope?: boolean;
}

/**
 * High-detail metallic gunsmith side-profile renders for Gun Shop cards.
 * Uses brushed steel gradients, wood/polymer grain, serrations, Picatinny rails,
 * ejection ports, brass ammo links, muzzle brakes, and optional mounted optics.
 */
export const WeaponIconSvg: React.FC<WeaponGraphicProps> = ({
  weaponId,
  className = 'h-12 w-full',
  showScope = false,
}) => {
  switch (weaponId) {
    case 'pistol':
      return (
        <svg viewBox="0 0 180 84" className={className} fill="none">
          <defs>
            <linearGradient id="m9Slide" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="14%" stopColor="#94A3B8" />
              <stop offset="38%" stopColor="#475569" />
              <stop offset="72%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#090E1A" />
            </linearGradient>
            <linearGradient id="m9SlideTop" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.25" />
              <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.3" />
            </linearGradient>
            <linearGradient id="m9Frame" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4B5563" />
              <stop offset="40%" stopColor="#262F3F" />
              <stop offset="82%" stopColor="#131823" />
              <stop offset="100%" stopColor="#070A10" />
            </linearGradient>
            <linearGradient id="m9Brass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#854D0E" />
            </linearGradient>
            <linearGradient id="m9Stainless" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="45%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="m9Lens" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86EFAC" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#10B981" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#064E3B" stopOpacity="0.25" />
            </linearGradient>
            <radialGradient id="m9Ground" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0" />
            </radialGradient>
            <pattern id="m9Checkering" width="4" height="4" patternUnits="userSpaceOnUse">
              <path d="M0 4L4 0M-1 1L1 -1M3 5L5 3" stroke="#64748B" strokeWidth="0.45" opacity="0.45" />
              <path d="M0 0L4 4" stroke="#0F172A" strokeWidth="0.45" opacity="0.55" />
            </pattern>
          </defs>
          {/* Subtle studio floor sheen */}
          <ellipse cx="90" cy="79" rx="68" ry="3.5" fill="url(#m9Ground)" />
          {/* Optional 2× Red Dot reflex optic */}
          {showScope && (
            <g>
              <rect x="45" y="13.5" width="26" height="4.8" rx="1" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.7" />
              <line x1="50" y1="13.5" x2="50" y2="18.3" stroke="#475569" strokeWidth="0.7" />
              <line x1="66" y1="13.5" x2="66" y2="18.3" stroke="#475569" strokeWidth="0.7" />
              <path d="M47 13.5 L49.5 3.5 H66.5 L69 13.5 Z" fill="#0F172A" stroke="#4ADE80" strokeWidth="0.9" />
              <rect x="51" y="5.2" width="14" height="6.8" rx="1.2" fill="url(#m9Lens)" />
              <path d="M52.5 11 L57 6" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="0.7" />
              <circle cx="58" cy="8.6" r="1.35" fill="#EF4444" />
              <circle cx="58" cy="8.6" r="2.6" fill="#EF4444" fillOpacity="0.24" />
            </g>
          )}
          {/* Suppressor-height iron sights with luminous tritium dots */}
          <path d="M35 18.5h7.5v4.5h-7.5z" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.65" />
          <circle cx="38.8" cy="20.4" r="1.1" fill="#FDE047" />
          <path d="M126.5 17.5h5v5.5h-5z" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.65" />
          <circle cx="129" cy="19.5" r="1.15" fill="#4ADE80" />
          {/* Cocking hammer spur */}
          <path d="M32 25.5l-7-4.5-2.5 4.8 9.5 6.2v-6.5z" fill="url(#m9Slide)" stroke="#CBD5E1" strokeWidth="0.7" />
          <line x1="25.5" y1="22.8" x2="29" y2="24.8" stroke="#0F172A" strokeWidth="0.9" />
          {/* Heat-blued threaded barrel & crowned muzzle */}
          <rect x="137" y="25.2" width="15" height="6.8" rx="1" fill="url(#m9Stainless)" stroke="#475569" strokeWidth="0.6" />
          <rect x="150" y="24.2" width="6.5" height="8.8" rx="0.9" fill="#1E293B" stroke="url(#m9Brass)" strokeWidth="0.85" />
          {[151.6, 153.4, 155.1].map((x) => (
            <line key={x} x1={x} y1="24.8" x2={x} y2="32.4" stroke="#64748B" strokeWidth="0.6" />
          ))}
          {/* Main beveled brushed-steel slide */}
          <path d="M32 23h103l3.5 3.2v10.8H32V23z" fill="url(#m9Slide)" stroke="#E2E8F0" strokeWidth="0.9" />
          {/* Chamfered top bevel + horizontal brushed streak */}
          <rect x="33" y="24.1" width="102" height="2" rx="0.5" fill="url(#m9SlideTop)" />
          <line x1="34" y1="31.5" x2="136" y2="31.5" stroke="#0F172A" strokeOpacity="0.45" strokeWidth="0.7" />
          <line x1="34" y1="33.5" x2="136" y2="33.5" stroke="#94A3B8" strokeOpacity="0.28" strokeWidth="0.5" />
          {/* Machined rear & front angled cocking serrations */}
          {[37, 41, 45, 49, 53, 57, 108, 112, 116, 120].map((x) => (
            <g key={x}>
              <line x1={x} y1="25" x2={x - 1.8} y2="35.6" stroke="#090D16" strokeWidth="1.7" opacity="0.92" />
              <line x1={x + 0.9} y1="25.2" x2={x - 0.9} y2="35.4" stroke="#E2E8F0" strokeWidth="0.4" opacity="0.38" />
            </g>
          ))}
          {/* Open-top M9 ejection port + stainless barrel hood + visible brass cartridge */}
          <rect x="73" y="22.3" width="24" height="7.5" rx="1.1" fill="#070B14" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="75" y="23.4" width="16.5" height="5.2" rx="0.8" fill="url(#m9Stainless)" />
          <rect x="88.5" y="24.1" width="5.5" height="3.6" rx="0.6" fill="url(#m9Brass)" />
          <line x1="76" y1="25" x2="88" y2="25" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="0.6" />
          {/* Subtle serial plate & extractor */}
          <rect x="64" y="26.5" width="7" height="2" rx="0.4" fill="#0F172A" stroke="#64748B" strokeWidth="0.4" />
          <rect x="97" y="25.5" width="5.5" height="2.4" rx="0.5" fill="#1E293B" stroke="#F59E0B" strokeWidth="0.4" />
          {/* Ergonomic receiver frame + beavertail + under-barrel dust cover */}
          <path d="M33 37h103l-2.2 9.2H86l-4 1.2h-25.5l-4.5 27.6H27.5l9.5-31.8-6-2.5 2-3.7z" fill="url(#m9Frame)" stroke="#64748B" strokeWidth="0.85" />
          <path d="M36 38.2H133" stroke="#CBD5E1" strokeOpacity="0.35" strokeWidth="0.7" />
          {/* Under-barrel Picatinny rail notches */}
          {[98, 105, 112, 119, 126].map((x) => (
            <rect key={x} x={x} y="46.2" width="4.4" height="2.4" rx="0.3" fill="#334155" stroke="#94A3B8" strokeWidth="0.35" />
          ))}
          {/* Tactical weaponlight with glass bezel & laser diode */}
          <rect x="103" y="48.8" width="29" height="8.6" rx="1.6" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          <rect x="105" y="50" width="20" height="1.5" rx="0.4" fill="#475569" opacity="0.6" />
          <rect x="131.5" y="49.7" width="3.5" height="6.8" rx="0.6" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.4" />
          <circle cx="110" cy="53.1" r="1.5" fill="#EF4444" />
          <line x1="115" y1="53.1" x2="128" y2="53.1" stroke="#334155" strokeWidth="1" />
          {/* Trigger guard & curved match steel trigger */}
          <path d="M61 46.2h26c0 9.4-4.2 13.6-14.5 13.6H61V46.2z" fill="#06090F" stroke="#64748B" strokeWidth="1.45" />
          <path d="M72.5 46.2c-1.2 4.2-2.2 7.2-0.8 10.6" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
          {/* Stippled G10 grip panel with diamond checkering & hex screws */}
          <path d="M39.5 48.2l12.5 2-7.4 22.4-11.2-2 6.1-22.4z" fill="#131823" stroke="#64748B" strokeWidth="0.8" />
          <path d="M40 48.8l11.2 1.8-6.9 21-10-1.8 5.7-21z" fill="url(#m9Checkering)" />
          <circle cx="44" cy="53" r="1.5" fill="#E2E8F0" stroke="#334155" strokeWidth="0.5" />
          <circle cx="38.8" cy="67" r="1.5" fill="#E2E8F0" stroke="#334155" strokeWidth="0.5" />
          {/* Mag release + brass baseplate */}
          <rect x="25.8" y="74.2" width="26.5" height="4.8" rx="1.1" fill="#0F172A" stroke="url(#m9Brass)" strokeWidth="0.85" />
          <rect x="29" y="75.6" width="20" height="1.2" rx="0.4" fill="#FDE047" opacity="0.55" />
          {/* Takedown lever, slide stop, red safety & hex pins */}
          <rect x="41.5" y="38.3" width="7.5" height="3.2" rx="0.7" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.4" />
          <circle cx="52.5" cy="40" r="1.7" fill="#CBD5E1" stroke="#0F172A" strokeWidth="0.5" />
          <rect x="59" y="39" width="12" height="2.4" rx="0.6" fill="#334155" stroke="#94A3B8" strokeWidth="0.4" />
          <circle cx="76" cy="41.2" r="1.3" fill="#CBD5E1" />
        </svg>
      );

    case 'rifle':
      return (
        <svg viewBox="0 0 210 84" className={className} fill="none">
          <defs>
            <linearGradient id="akSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="18%" stopColor="#64748B" />
              <stop offset="48%" stopColor="#334155" />
              <stop offset="82%" stopColor="#172030" />
              <stop offset="100%" stopColor="#070B13" />
            </linearGradient>
            <linearGradient id="akWalnut" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="24%" stopColor="#B45309" />
              <stop offset="62%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#3B1305" />
            </linearGradient>
            <linearGradient id="akBrass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="65%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="akBakelite" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="45%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0B0F19" />
            </linearGradient>
            <radialGradient id="akGround" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="105" cy="79" rx="92" ry="3.2" fill="url(#akGround)" />
          {/* Optional 4× ACOG optic on side-rail dovetail */}
          {showScope && (
            <g>
              <rect x="65" y="16" width="24" height="6.2" rx="1" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.7" />
              <path d="M57 9.5 h35 l4 2.2 v6.4 l-4 2.2 H57 l-3 -2.2 v-6.4 z" fill="#0F172A" stroke="#F59E0B" strokeWidth="0.95" />
              <rect x="62" y="7.5" width="23" height="2.4" rx="1" fill="#EF4444" />
              <rect x="92" y="11.6" width="3.4" height="6.6" rx="0.5" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.4" />
              <line x1="60" y1="12" x2="90" y2="12" stroke="#94A3B8" strokeOpacity="0.35" strokeWidth="0.6" />
            </g>
          )}
          {/* Laminated walnut buttstock + grain lines + stamped steel buttplate + sling swivel */}
          <path d="M4 29.5 L42 25.5 V42.5 L8 51 L4 47.5 V29.5 Z" fill="url(#akWalnut)" stroke="#F59E0B" strokeWidth="0.65" />
          <path d="M7 33.5 C19 31.8 31 30.8 40 29.8 M7 38 C20 35.8 32 34.4 40 33.2 M8 43.2 C21 40.5 31 38.6 40 37.2" stroke="#451A03" strokeWidth="0.95" opacity="0.7" />
          <path d="M9 31.2 C21 29.5 31 28.4 39 27.6" stroke="#FCD34D" strokeOpacity="0.4" strokeWidth="0.6" />
          <rect x="1.5" y="28.5" width="3.8" height="21" rx="1" fill="url(#akSteel)" stroke="#94A3B8" strokeWidth="0.6" />
          <circle cx="15" cy="46.5" r="1.6" fill="#CBD5E1" stroke="#0F172A" strokeWidth="0.5" />
          {/* Stamped steel receiver & ribbed dust cover */}
          <path d="M42 22.8 H114 V41.2 H42 Z" fill="url(#akSteel)" stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="43" y="24" width="70" height="1.8" fill="#F8FAFC" fillOpacity="0.35" />
          {[47, 54, 61, 68, 75, 82].map((x) => (
            <g key={x}>
              <line x1={x} y1="23.8" x2={x} y2="28.8" stroke="#090D16" strokeWidth="1.4" opacity="0.78" />
              <line x1={x + 1} y1="24" x2={x + 1} y2="28.6" stroke="#CBD5E1" strokeWidth="0.45" opacity="0.35" />
            </g>
          ))}
          {/* Bolt carrier chrome slab + charging handle + selector lever + trunnion rivets */}
          <rect x="61" y="28.8" width="32" height="5.4" rx="0.9" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="0.6" />
          <line x1="63" y1="30.2" x2="88" y2="30.2" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="0.7" />
          <rect x="86" y="29.4" width="6.5" height="4.2" rx="1.2" fill="#E2E8F0" stroke="#334155" strokeWidth="0.5" />
          <path d="M46 34.2 H66 L68 35.6 L66 37 H46 Z" fill="#475569" stroke="#CBD5E1" strokeWidth="0.45" />
          {[47, 51, 104, 108, 111].map((x) => (
            <circle key={x} cx={x} cy="38.8" r="1.05" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.4" />
          ))}
          {/* Dimple mag-well stamp */}
          <rect x="94" y="34.5" width="9" height="4" rx="1" fill="#0F172A" fillOpacity="0.45" stroke="#64748B" strokeWidth="0.4" />
          {/* Rear tangent leaf sight */}
          <rect x="107" y="17.5" width="12" height="5.5" rx="0.6" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.65" />
          {/* Gas tube + upper/lower laminated walnut handguard + steel retainer band */}
          <rect x="114" y="19.8" width="36" height="6.2" rx="1" fill="url(#akSteel)" stroke="#94A3B8" strokeWidth="0.55" />
          <rect x="114" y="21.8" width="34.5" height="5.8" rx="1.1" fill="url(#akWalnut)" stroke="#D97706" strokeWidth="0.6" />
          <rect x="114" y="28.2" width="38" height="11.5" rx="2" fill="url(#akWalnut)" stroke="#F59E0B" strokeWidth="0.7" />
          <path d="M119 31.8h22M119 35.2h18M119 37.8h12" stroke="#451A03" strokeWidth="0.95" opacity="0.72" />
          {[122, 129, 136].map((x) => (
            <rect key={x} x={x} y="27.2" width="3.5" height="2" rx="0.4" fill="#090D16" />
          ))}
          <rect x="148.5" y="27" width="4.5" height="13.5" rx="0.8" fill="url(#akSteel)" stroke="#94A3B8" strokeWidth="0.55" />
          {/* Front gas block + heavy steel barrel + cleaning rod */}
          <path d="M150 19.5 h7.5 v13 h-7.5 z" fill="url(#akSteel)" stroke="#94A3B8" strokeWidth="0.6" />
          <rect x="152" y="28.2" width="38.5" height="5.6" fill="url(#akSteel)" stroke="#CBD5E1" strokeWidth="0.5" />
          <line x1="154" y1="29.6" x2="189" y2="29.6" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.6" />
          <line x1="152" y1="36.2" x2="188.5" y2="36.2" stroke="#CBD5E1" strokeWidth="1.4" />
          {/* Front A-frame hooded sight post */}
          <path d="M174 15.5 h5.5 l2.2 13.5 h-9.9 l2.2 -13.5 z" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.65" />
          <rect x="175.8" y="17.2" width="2" height="6.2" fill="#090D16" />
          <circle cx="176.8" cy="21" r="0.9" fill="#FDE047" />
          {/* Iconic AKM slant muzzle brake */}
          <path d="M190.5 26.8 h11.5 l-3.2 8.4 h-8.3 z" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.7" />
          <line x1="192" y1="28.2" x2="200" y2="28.2" stroke="#64748B" strokeWidth="0.7" />
          {/* Curved ribbed 7.62×39mm magazine + brass top round */}
          <path d="M89.5 41.2 h18.5 c4.2 14 11.2 26 20.5 34.5 l-14.5 4 c-11.2-10-19.5-23.2-24.5-38.5 z" fill="url(#akBakelite)" stroke="#94A3B8" strokeWidth="0.9" />
          {[47.5, 54.5, 61.5, 68.5].map((y, i) => (
            <path key={y} d={`M${93 + i * 3.9} ${y} l13.2 -2.6`} stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
          ))}
          <rect x="92" y="42" width="14.5" height="2.6" rx="0.8" fill="url(#akBrass)" />
          <path d="M113 77.5 l13.5-3.6" stroke="#94A3B8" strokeWidth="1.2" />
          {/* Checkered walnut pistol grip + trigger guard */}
          <path d="M53.5 41.2 h13.5 l-6.2 26.5 h-13 l5.7 -26.5 z" fill="url(#akWalnut)" stroke="#D97706" strokeWidth="0.75" />
          {[47, 52, 57, 62].map((y, idx) => (
            <line key={y} x1={53 - idx * 1.1} y1={y} x2={64 - idx * 1.1} y2={y + 1} stroke="#451A03" strokeWidth="0.85" opacity="0.65" />
          ))}
          <path d="M70 41.2 h16.5 v10.5 c0 2.2-2 3.2-4.2 3.2 H70 z" fill="#06090F" stroke="#94A3B8" strokeWidth="1.4" />
          <path d="M77.5 41.2 c-1 4-2 7 0 9.5" stroke="#E2E8F0" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'shotgun':
      return (
        <svg viewBox="0 0 210 84" className={className} fill="none">
          <defs>
            <linearGradient id="m870Steel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="22%" stopColor="#64748B" />
              <stop offset="56%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#070B13" />
            </linearGradient>
            <linearGradient id="m870Wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="32%" stopColor="#9A3412" />
              <stop offset="72%" stopColor="#6C260B" />
              <stop offset="100%" stopColor="#351003" />
            </linearGradient>
            <linearGradient id="m870Red" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="45%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="m870Brass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="60%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <radialGradient id="m870Ground" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="105" cy="79" rx="90" ry="3.2" fill="url(#m870Ground)" />
          {/* Optional 2× EOTech Holo optic */}
          {showScope && (
            <g>
              <rect x="63" y="12.5" width="30" height="10.8" rx="2" fill="#0F172A" stroke="#FB7185" strokeWidth="0.95" />
              <rect x="67" y="14.6" width="22" height="6.6" rx="1" fill="#FB7185" fillOpacity="0.22" />
              <circle cx="78" cy="17.9" r="1.45" fill="#EF4444" />
              <circle cx="78" cy="17.9" r="3" stroke="#EF4444" strokeWidth="0.55" strokeOpacity="0.65" />
            </g>
          )}
          {/* Heavy hardwood stock + grain + ventilated rubber recoil pad */}
          <path d="M5 31.5 L54 25.5 V41.2 L12 58.5 L5 55.2 V31.5 Z" fill="url(#m870Wood)" stroke="#F59E0B" strokeWidth="0.65" />
          <path d="M11 38 C25 35 38 33 50 31.2 M12 45 C27 40.8 39 38.2 50 36.2 M13 51.5 C27 46 39 42.8 50 40.5" stroke="#3B1204" strokeWidth="1" opacity="0.72" />
          <path d="M11 33.8 C25 31.5 39 29.8 50 28.2" stroke="#FCD34D" strokeOpacity="0.35" strokeWidth="0.65" />
          <rect x="1.5" y="30.5" width="4.8" height="26.8" rx="1.5" fill="#18181B" stroke="#64748B" strokeWidth="0.7" />
          {[35, 41, 47, 53].map((y) => (
            <line key={y} x1="2.2" y1={y} x2="5.4" y2={y} stroke="#3F3F46" strokeWidth="0.8" />
          ))}
          {/* Receiver + polished bolt + brass shell edge + cross-pins */}
          <rect x="54" y="22.8" width="52" height="18.4" rx="1.8" fill="url(#m870Steel)" stroke="#CBD5E1" strokeWidth="0.85" />
          <rect x="55" y="24" width="50" height="1.8" rx="0.5" fill="#F8FAFC" fillOpacity="0.38" />
          <rect x="69.5" y="26.8" width="23" height="7.4" rx="1" fill="#070B13" stroke="#94A3B8" strokeWidth="0.65" />
          <rect x="72" y="27.8" width="15" height="5.2" rx="0.5" fill="#CBD5E1" opacity="0.88" />
          <rect x="85.5" y="28.4" width="5.2" height="4" rx="0.5" fill="url(#m870Brass)" />
          <circle cx="96.5" cy="36.2" r="1.35" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.5" />
          <circle cx="62" cy="27" r="1.2" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.4" />
          {/* Side-saddle shell holder + 4 detailed 12-gauge shells */}
          <rect x="56" y="34.5" width="30.5" height="9.2" rx="1.2" fill="#0F172A" stroke="#475569" strokeWidth="0.6" />
          {[58, 65.2, 72.4, 79.6].map((x) => (
            <g key={x}>
              <rect x={x} y="33.5" width="5.2" height="13.8" rx="0.9" fill="url(#m870Red)" stroke="#7F1D1D" strokeWidth="0.5" />
              <rect x={x} y="43.5" width="5.2" height="3.8" rx="0.4" fill="url(#m870Brass)" />
              <line x1={x + 1.2} y1="34.8" x2={x + 1.2} y2="42.2" stroke="#FCA5A5" strokeOpacity="0.65" strokeWidth="0.65" />
            </g>
          ))}
          {/* Heavy tactical barrel + ventilated perforated heat shield */}
          <rect x="106" y="23.2" width="90" height="7.8" fill="url(#m870Steel)" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="108" y1="24.6" x2="194" y2="24.6" stroke="#FFFFFF" strokeOpacity="0.42" strokeWidth="0.7" />
          {[114, 121.5, 129, 136.5, 144, 151.5, 159].map((x) => (
            <circle key={x} cx={x} cy="27.2" r="1.45" fill="#070B13" stroke="#475569" strokeWidth="0.35" />
          ))}
          {/* Under-barrel extended magazine tube + steel barrel clamp + sling loop */}
          <rect x="106" y="32" width="77" height="6.4" rx="1.2" fill="url(#m870Steel)" stroke="#94A3B8" strokeWidth="0.65" />
          <rect x="176" y="22.8" width="4.4" height="16.4" rx="0.8" fill="#334155" stroke="#CBD5E1" strokeWidth="0.6" />
          <circle cx="178.2" cy="31" r="1.2" fill="#E2E8F0" />
          {/* Dual chrome action bars + ribbed walnut pump forend */}
          <rect x="106" y="33.5" width="22" height="1.8" fill="#E2E8F0" opacity="0.85" />
          <rect x="106" y="36.2" width="22" height="1.4" fill="#94A3B8" opacity="0.7" />
          <rect x="122" y="30.8" width="40" height="12" rx="2.8" fill="url(#m870Wood)" stroke="#F59E0B" strokeWidth="0.75" />
          {[127, 132, 137, 142, 147, 152, 157].map((x) => (
            <g key={x}>
              <line x1={x} y1="32.2" x2={x} y2="41.4" stroke="#351003" strokeWidth="1.6" />
              <line x1={x + 1} y1="32.4" x2={x + 1} y2="41.2" stroke="#F59E0B" strokeWidth="0.4" opacity="0.35" />
            </g>
          ))}
          {/* Toothed breacher muzzle choke + bright red fiber-optic front bead */}
          <path d="M196 22.2 h10.5 l2.2 1.2 v7.8 l-2.2 1.2 H196 z" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.7" />
          {[204, 207.2].map((x) => (
            <g key={x}>
              <line x1={x - 1} y1="23.8" x2={x} y2="23.8" stroke="#E2E8F0" strokeWidth="1.3" />
              <line x1={x - 1} y1="30.6" x2={x} y2="30.6" stroke="#E2E8F0" strokeWidth="1.3" />
            </g>
          ))}
          <rect x="188" y="18.6" width="4.4" height="4.8" rx="0.6" fill="#EF4444" stroke="#FCA5A5" strokeWidth="0.4" />
          {/* Trigger guard + steel trigger + red safety */}
          <path d="M58 41.2 h16.5 v10.5 c0 2.2-2 3.2-5 3.2 H58 z" fill="#06090F" stroke="#94A3B8" strokeWidth="1.4" />
          <path d="M66.2 41.2 c-1 4-2 6.5 0 9.4" stroke="#E2E8F0" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="56" cy="43.8" r="1.3" fill="#EF4444" />
        </svg>
      );

    case 'smg':
      return (
        <svg viewBox="0 0 190 84" className={className} fill="none">
          <defs>
            <linearGradient id="mp5Metal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="22%" stopColor="#475569" />
              <stop offset="60%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#070B13" />
            </linearGradient>
            <linearGradient id="mp5Polymer" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="50%" stopColor="#151B26" />
              <stop offset="100%" stopColor="#070A10" />
            </linearGradient>
            <linearGradient id="mp5Brass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="65%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <radialGradient id="mp5Ground" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="96" cy="79" rx="82" ry="3.2" fill="url(#mp5Ground)" />
          {/* Optional 3× Tactical optic */}
          {showScope && (
            <g>
              <rect x="64" y="16.8" width="22" height="5" rx="1" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.65" />
              <rect x="57" y="8.5" width="37" height="9.4" rx="2" fill="#0F172A" stroke="#60A5FA" strokeWidth="0.95" />
              <rect x="91.5" y="10.2" width="3.4" height="6" rx="0.5" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.4" />
              <rect x="70" y="6.3" width="10" height="2.4" rx="0.6" fill="#475569" stroke="#CBD5E1" strokeWidth="0.4" />
              <line x1="60" y1="11" x2="89" y2="11" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="0.6" />
            </g>
          )}
          {/* Collapsible steel wire stock + textured rubber buttpad */}
          <rect x="8" y="28.5" width="32" height="3.2" rx="0.6" fill="url(#mp5Metal)" stroke="#64748B" strokeWidth="0.4" />
          <rect x="8" y="33.8" width="32" height="3.2" rx="0.6" fill="#334155" />
          <rect x="3.5" y="23.5" width="6.2" height="24.8" rx="1.6" fill="#18181B" stroke="#94A3B8" strokeWidth="0.75" />
          {/* Upper & lower stamped receiver + weld bands + takedown pins */}
          <rect x="40" y="20.8" width="76" height="19.4" rx="2.2" fill="url(#mp5Metal)" stroke="#CBD5E1" strokeWidth="0.85" />
          <rect x="41.5" y="22.1" width="73" height="1.8" rx="0.5" fill="#F8FAFC" fillOpacity="0.4" />
          <line x1="68" y1="21.5" x2="68" y2="39.5" stroke="#64748B" strokeWidth="1.2" />
          <line x1="90" y1="21.5" x2="90" y2="39.5" stroke="#0F172A" strokeWidth="0.9" />
          <circle cx="46" cy="26" r="1.2" fill="#E2E8F0" />
          <circle cx="46" cy="35" r="1.2" fill="#E2E8F0" />
          <circle cx="110" cy="35" r="1.2" fill="#E2E8F0" />
          {/* Ejection port + roller-delayed bolt + brass 9mm edge */}
          <rect x="73.5" y="23.8" width="23" height="6.2" rx="0.9" fill="#070B13" stroke="#94A3B8" strokeWidth="0.65" />
          <rect x="75.5" y="24.8" width="14.5" height="4.2" rx="0.4" fill="#CBD5E1" opacity="0.8" />
          <rect x="88.5" y="25.3" width="4.8" height="3.2" rx="0.4" fill="url(#mp5Brass)" />
          {/* Iconic HK cocking tube + locking notch + pivoting slap handle */}
          <rect x="108" y="21.5" width="27" height="5.4" rx="1.2" fill="url(#mp5Metal)" stroke="#94A3B8" strokeWidth="0.7" />
          <circle cx="129.5" cy="19.5" r="2.6" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.65" />
          <circle cx="129.5" cy="19.5" r="1" fill="#475569" />
          {/* Rotary drum rear sight + hooded front sight post */}
          <rect x="49.5" y="16.5" width="9" height="4.8" rx="1" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.65" />
          <circle cx="52.2" cy="18.9" r="0.9" fill="#070B13" />
          <circle cx="55.8" cy="18.9" r="0.9" fill="#070B13" />
          <path d="M134 14.5 h6.5 l2 10.5 h-10.5 z" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.7" />
          <circle cx="137.2" cy="18.3" r="1.45" fill="#60A5FA" />
          {/* Wide tropical polymer handguard + milled tactical suppressor */}
          <rect x="116" y="26.8" width="28.5" height="13.5" rx="2.4" fill="url(#mp5Polymer)" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="121" y="29.6" width="18" height="2.6" rx="0.7" fill="#070B13" />
          <rect x="121" y="34" width="18" height="2.2" rx="0.7" fill="#070B13" />
          <rect x="144.5" y="26.2" width="39" height="10.6" rx="2.2" fill="url(#mp5Metal)" stroke="#94A3B8" strokeWidth="0.85" />
          <line x1="146.5" y1="27.8" x2="181.5" y2="27.8" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="0.75" />
          {[150, 156, 162, 168, 174, 179].map((x) => (
            <line key={x} x1={x} y1="27" x2={x} y2="36" stroke="#0F172A" strokeWidth="1" opacity="0.75" />
          ))}
          {/* Curved 9mm translucent/steel magazine + visible brass rounds */}
          <path d="M91.5 40.2 h13 c3.2 12 5.2 22 4.2 36 h-13 c1.2-13-0.8-24-4.2-36 z" fill="url(#mp5Polymer)" stroke="#94A3B8" strokeWidth="0.85" />
          {[42.2, 47.5, 52.8].map((y, i) => (
            <rect key={y} x={94 + i * 1.1} y={y} width="8.5" height="2.2" rx="0.6" fill="url(#mp5Brass)" opacity={0.95 - i * 0.2} />
          ))}
          <rect x="94.8" y="73.2" width="14.5" height="3.6" rx="0.7" fill="#334155" stroke="#94A3B8" strokeWidth="0.55" />
          {/* Contoured grip housing + ambidextrous red/white selector icons */}
          <path d="M52 40.2 h14 l-6 27 h-14 l6-27 z" fill="url(#mp5Polymer)" stroke="#94A3B8" strokeWidth="0.85" />
          <path d="M68 40.2 h15 v9.2 c0 2-2 3.2-4 3.2 H68 z" fill="#06090F" stroke="#94A3B8" strokeWidth="1.4" />
          <path d="M75.5 40.2 c-1 4-2 7 0 8.8" stroke="#E2E8F0" strokeWidth="2" strokeLinecap="round" />
          <circle cx="57.5" cy="36" r="1.4" fill="#EF4444" />
          <circle cx="62" cy="36" r="1.4" fill="#FFFFFF" />
        </svg>
      );

    case 'lmg':
      return (
        <svg viewBox="0 0 220 84" className={className} fill="none">
          <defs>
            <linearGradient id="lmgSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="22%" stopColor="#475569" />
              <stop offset="60%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#070B13" />
            </linearGradient>
            <linearGradient id="lmgAmmo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#65A30D" />
              <stop offset="48%" stopColor="#3F6212" />
              <stop offset="100%" stopColor="#1A2E05" />
            </linearGradient>
            <linearGradient id="lmgBrass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <radialGradient id="lmgGround" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="79" rx="95" ry="3.2" fill="url(#lmgGround)" />
          {/* Optional 4× ACOG optic on top feed tray rail */}
          {showScope && (
            <g>
              <rect x="63" y="12.5" width="33" height="8.5" rx="1.8" fill="#0F172A" stroke="#F59E0B" strokeWidth="0.95" />
              <rect x="67" y="10.2" width="19" height="2.4" rx="0.6" fill="#EF4444" />
              <rect x="94.5" y="14.2" width="3.2" height="5.2" rx="0.5" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.4" />
            </g>
          )}
          {/* Heavy tactical LMG buttstock + folding shoulder strut */}
          <path d="M5 26.8 L42 24.8 V44.2 L10 52.5 L5 49.2 V26.8 Z" fill="url(#lmgSteel)" stroke="#94A3B8" strokeWidth="0.85" />
          <rect x="1.5" y="25.8" width="4.4" height="25.5" rx="1.1" fill="#090D16" stroke="#64748B" strokeWidth="0.7" />
          <path d="M10 26.8 h23 v-3.2 h-19 z" fill="#475569" stroke="#94A3B8" strokeWidth="0.4" />
          {/* Heavy stamped receiver + hinged top feed cover + Picatinny rail teeth */}
          <rect x="42" y="20.8" width="76" height="22.4" rx="2" fill="url(#lmgSteel)" stroke="#CBD5E1" strokeWidth="0.9" />
          <rect x="43.5" y="22.2" width="73" height="1.8" fill="#F8FAFC" fillOpacity="0.34" />
          <rect x="45.5" y="18.8" width="53" height="3.2" fill="#475569" stroke="#94A3B8" strokeWidth="0.4" />
          {[49, 55, 61, 67, 73, 79, 85, 91].map((x) => (
            <rect key={x} x={x} y="17.5" width="3.6" height="2.2" rx="0.3" fill="#CBD5E1" />
          ))}
          {[48, 56, 111].map((x) => (
            <circle key={x} cx={x} cy="39" r="1.15" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.4" />
          ))}
          {/* Folding quick-change barrel carry handle */}
          <path d="M104 20.8 V10.8 H126 V20.8" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="108" y="8.8" width="14" height="4.2" rx="1.3" fill="#18181B" stroke="#CBD5E1" strokeWidth="0.6" />
          {/* Ventilated heat shield shroud + cooling slots */}
          <rect x="118" y="21.8" width="48" height="14.4" rx="1.8" fill="url(#lmgSteel)" stroke="#CBD5E1" strokeWidth="0.75" />
          <line x1="120" y1="23.2" x2="164" y2="23.2" stroke="#FFFFFF" strokeOpacity="0.36" strokeWidth="0.7" />
          {[124, 134, 144, 154].map((x) => (
            <rect key={x} x={x} y="25.5" width="6.6" height="6.2" rx="1.1" fill="#070B13" stroke="#475569" strokeWidth="0.4" />
          ))}
          {/* Heavy fluted machine-gun barrel + slotted birdcage flash hider */}
          <rect x="166" y="25.8" width="36" height="6.8" fill="url(#lmgSteel)" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="168" y1="27.8" x2="200" y2="27.8" stroke="#070B13" strokeWidth="1" />
          <rect x="200" y="23.8" width="13.5" height="10.8" rx="1.1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
          <line x1="204.5" y1="25.8" x2="204.5" y2="32.6" stroke="#64748B" strokeWidth="1.1" />
          <line x1="209" y1="25.8" x2="209" y2="32.6" stroke="#64748B" strokeWidth="1.1" />
          {/* Heavy deployed front bipod legs + rubber feet */}
          <path d="M168 36 L157.5 68.5 M174 36 L184.5 68.5" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="157.5" cy="68.5" r="2.4" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          <circle cx="184.5" cy="68.5" r="2.4" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          {/* 100-round OD green SAW ammo drum + stencil ribs */}
          <rect x="77.5" y="43" width="35" height="28.5" rx="2.6" fill="url(#lmgAmmo)" stroke="#A3E635" strokeWidth="0.95" strokeOpacity="0.85" />
          <rect x="81.5" y="48.5" width="27" height="17.5" rx="1.2" fill="none" stroke="#1A2E05" strokeWidth="1.3" />
          <rect x="84.5" y="54.5" width="21" height="4.4" rx="0.6" fill="#FACC15" opacity="0.78" />
          <line x1="86" y1="62" x2="104" y2="62" stroke="#D9F99D" strokeOpacity="0.45" strokeWidth="0.9" />
          {/* Linked 5.56mm brass belt with copper tips & black M27 disintegrating links */}
          {[81.5, 86.7, 91.9, 97.1, 102.3].map((x) => (
            <g key={x}>
              <rect x={x} y="31.8" width="4" height="11.4" rx="0.6" fill="url(#lmgBrass)" />
              <path d={`M${x} 31.8 l2-3.6 l2 3.6 z`} fill="#F97316" />
              <rect x={x - 0.6} y="35.2" width="5.2" height="2.4" rx="0.4" fill="#18181B" stroke="#475569" strokeWidth="0.3" />
            </g>
          ))}
          {/* Grip & trigger guard */}
          <path d="M48 43.2 h13 l-6 26 h-12 l5-26 z" fill="#111827" stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M63 43.2 h14 v10 c0 2-2 3-4 3 H63 z" fill="#06090F" stroke="#94A3B8" strokeWidth="1.4" />
          <path d="M70 43.2 c-1 4-2 7 0 8.6" stroke="#E2E8F0" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'm24':
      return (
        <svg viewBox="0 0 220 84" className={className} fill="none">
          <defs>
            <linearGradient id="m24Stock" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="28%" stopColor="#475569" />
              <stop offset="68%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#090E19" />
            </linearGradient>
            <linearGradient id="m24Lens" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="45%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
            <linearGradient id="m24Brass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#CA8A04" />
            </linearGradient>
            <radialGradient id="m24Ground" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="79" rx="94" ry="3.2" fill="url(#m24Ground)" />
          {/* Precision adjustable cheek riser, recoil pad & composite chassis */}
          <path d="M4 31.8 H48 V48.2 L36 53.5 H4 V31.8 Z" fill="url(#m24Stock)" stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M12 26.5 H36 V31.8 H12 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.7" />
          <circle cx="18" cy="38.2" r="1.4" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.4" />
          <circle cx="30" cy="38.2" r="1.4" fill="#E2E8F0" stroke="#0F172A" strokeWidth="0.4" />
          <rect x="1.5" y="30.8" width="3.8" height="22.8" rx="1" fill="#090D16" stroke="#64748B" strokeWidth="0.6" />
          <path d="M48 30.8 H122 V46.2 H48 Z" fill="url(#m24Stock)" stroke="#CBD5E1" strokeWidth="0.75" />
          <rect x="50" y="32.2" width="70" height="1.8" fill="#FFFFFF" fillOpacity="0.32" />
          {/* Built-in 6× Marksman scope + dual rings + elevation/parallax turrets + sapphire glass */}
          <rect x="52" y="12.8" width="60" height="10.4" rx="2.6" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.95" />
          <line x1="54" y1="15.2" x2="110" y2="15.2" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="0.7" />
          <rect x="43.5" y="10.8" width="10.5" height="14.4" rx="1.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="110" y="10.2" width="12.5" height="15.6" rx="1.6" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="121.8" y="11.6" width="3.2" height="12.8" rx="0.6" fill="url(#m24Lens)" />
          <rect x="77.5" y="7.8" width="10" height="5" rx="1" fill="#334155" stroke="#CBD5E1" strokeWidth="0.65" />
          <rect x="79.5" y="6.4" width="6" height="1.6" rx="0.4" fill="#E2E8F0" />
          <circle cx="82.5" cy="18" r="3" fill="#475569" stroke="#E2E8F0" strokeWidth="0.6" />
          <rect x="65.5" y="23.2" width="5.5" height="7.6" fill="#475569" stroke="#94A3B8" strokeWidth="0.4" />
          <rect x="95.5" y="23.2" width="5.5" height="7.6" fill="#475569" stroke="#94A3B8" strokeWidth="0.4" />
          {/* Free-floating spiral-fluted barrel + dual-port muzzle brake */}
          <rect x="122" y="31.8" width="76" height="5.8" fill="url(#m24Stock)" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="128" y1="34.8" x2="193" y2="34.8" stroke="#070B13" strokeWidth="1.3" />
          <line x1="128" y1="33.1" x2="193" y2="33.1" stroke="#FFFFFF" strokeOpacity="0.42" strokeWidth="0.6" />
          <rect x="196" y="29.8" width="16.5" height="9.8" rx="1.2" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="200.8" y="31.8" width="3.2" height="5.8" fill="#334155" />
          <rect x="206.2" y="31.8" width="3.2" height="5.8" fill="#334155" />
          {/* Chambered brass 7.62 edge + oversized swept bolt handle */}
          <rect x="78" y="31.8" width="11.5" height="2.6" rx="0.5" fill="url(#m24Brass)" />
          <path d="M74.5 34 L69 40.5" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="69" cy="40.5" r="3.2" fill="#F8FAFC" stroke="#475569" strokeWidth="0.7" />
          {/* Detachable 5-round steel box magazine */}
          <rect x="82" y="46.2" width="16.5" height="14.2" rx="1.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="84.5" y="57.2" width="11.5" height="2.2" fill="#64748B" />
          {/* Pistol grip & trigger guard */}
          <path d="M52 46.2 h12.5 l-5.2 20.5 h-11 l3.7-20.5 z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M65.5 46.2 h15 v8.2 c0 2-2 3-4 3 H65.5 z" fill="#06090F" stroke="#94A3B8" strokeWidth="1.35" />
          <path d="M72.5 46.2 c-1 4-2 6 0 8" stroke="#E2E8F0" strokeWidth="1.9" strokeLinecap="round" />
          {/* Compact front bipod + rubber feet */}
          <path d="M148 37.8 L139.5 62.5 M154 37.8 L162.5 62.5" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="137" y="61" width="5.4" height="3" rx="0.8" fill="#0F172A" stroke="#64748B" strokeWidth="0.5" />
          <rect x="159.5" y="61" width="5.4" height="3" rx="0.8" fill="#0F172A" stroke="#64748B" strokeWidth="0.5" />
        </svg>
      );

    case 'sniper':
      return (
        <svg viewBox="0 0 220 84" className={className} fill="none">
          <defs>
            <linearGradient id="awpGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.88" />
              <stop offset="28%" stopColor="#15803D" />
              <stop offset="72%" stopColor="#14532D" />
              <stop offset="100%" stopColor="#052E16" />
            </linearGradient>
            <linearGradient id="awpSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="30%" stopColor="#64748B" />
              <stop offset="75%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#070B13" />
            </linearGradient>
            <linearGradient id="awpLens" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="45%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
            <radialGradient id="awpGround" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#4ADE80" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="79" rx="95" ry="3.2" fill="url(#awpGround)" />
          {/* Iconic OD green Accuracy International thumbhole chassis */}
          <path d="M4 29.8 H48 V48.2 L36 53.5 H4 V29.8 Z" fill="url(#awpGreen)" stroke="#86EFAC" strokeOpacity="0.7" strokeWidth="0.9" />
          <path d="M12 26.5 H36 V29.8 H12 Z" fill="#18181B" stroke="#94A3B8" strokeWidth="0.65" />
          <rect x="1.5" y="28.8" width="4.2" height="24.5" rx="1.1" fill="#090D16" stroke="#64748B" strokeWidth="0.7" />
          <ellipse cx="28" cy="40.2" rx="8.2" ry="5.2" fill="#070B13" stroke="#4ADE80" strokeOpacity="0.6" strokeWidth="1" />
          <rect x="48" y="29.8" width="76" height="16.4" rx="1.8" fill="url(#awpGreen)" stroke="#CBD5E1" strokeWidth="0.8" />
          <line x1="50" y1="31.5" x2="122" y2="31.5" stroke="#BBF7D0" strokeOpacity="0.38" strokeWidth="0.7" />
          {[56, 70, 108, 118].map((x) => (
            <circle key={x} cx={x} cy="42" r="1.1" fill="#0F172A" stroke="#86EFAC" strokeWidth="0.45" />
          ))}
          {/* Heavy stainless receiver housing */}
          <rect x="64" y="26.8" width="48" height="7.4" rx="1.1" fill="url(#awpSteel)" stroke="#E2E8F0" strokeWidth="0.7" />
          {/* Built-in 8× high-power sniper scope + sunshade + turrets + multi-coated glass */}
          <rect x="50" y="11.8" width="68" height="11.4" rx="2.6" fill="#0F172A" stroke="#7DD3FC" strokeWidth="1.05" />
          <line x1="52" y1="14.2" x2="116" y2="14.2" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="0.7" />
          <rect x="40.5" y="9.8" width="11.5" height="15.4" rx="1.6" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="116" y="8.8" width="15.5" height="17.4" rx="1.6" fill="#1E293B" stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="130.5" y="10.6" width="3.8" height="13.8" rx="0.7" fill="url(#awpLens)" />
          <rect x="78" y="6.2" width="11" height="5.6" rx="1" fill="#475569" stroke="#E2E8F0" strokeWidth="0.7" />
          <circle cx="83.5" cy="17.5" r="3.2" fill="#64748B" stroke="#E2E8F0" strokeWidth="0.7" />
          <rect x="66" y="23.2" width="5.5" height="5.8" fill="#64748B" stroke="#CBD5E1" strokeWidth="0.4" />
          <rect x="96" y="23.2" width="5.5" height="5.8" fill="#64748B" stroke="#CBD5E1" strokeWidth="0.4" />
          {/* Long .338 Lapua spiral-fluted barrel + dual-chamber muzzle brake */}
          <rect x="124" y="31.2" width="76" height="6.6" fill="url(#awpSteel)" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="130" y1="34.5" x2="195" y2="34.5" stroke="#070B13" strokeWidth="1.5" />
          <line x1="130" y1="32.6" x2="195" y2="32.6" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.6" />
          <rect x="198" y="28.2" width="17.5" height="12.6" rx="1.3" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.85" />
          <rect x="202.8" y="30.8" width="3.6" height="7.4" fill="#334155" />
          <rect x="209.2" y="30.8" width="3.6" height="7.4" fill="#334155" />
          {/* Stainless bolt handle & oversized knob */}
          <path d="M74.5 33 L68 40.2" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="68" cy="40.2" r="3.4" fill="#FFFFFF" stroke="#475569" strokeWidth="0.7" />
          {/* 5-round .338 steel magazine */}
          <rect x="80" y="46.2" width="18.5" height="17.4" rx="1.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.85" />
          <rect x="83" y="60.4" width="12.5" height="2.6" fill="#64748B" />
          {/* Pistol grip & trigger guard */}
          <path d="M50 46.2 h13 l-5.2 22 h-11 l3.2-22 z" fill="url(#awpGreen)" stroke="#86EFAC" strokeOpacity="0.55" strokeWidth="0.8" />
          <path d="M64 46.2 h15 v8.2 c0 2-2 3-4 3 H64 z" fill="#06090F" stroke="#94A3B8" strokeWidth="1.35" />
          <path d="M71 46.2 c-1 4-2 6 0 8" stroke="#E2E8F0" strokeWidth="1.9" strokeLinecap="round" />
          {/* Heavy folding sniper bipod */}
          <path d="M144 40 L133.5 68.5 M152 40 L162.5 68.5" stroke="#E2E8F0" strokeWidth="2.3" strokeLinecap="round" />
          <rect x="130.5" y="66.5" width="6.2" height="3.2" rx="1" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.5" />
          <rect x="159.2" y="66.5" width="6.2" height="3.2" rx="1" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.5" />
        </svg>
      );
  }
};

interface FirstPersonGunProps {
  weaponId: PvpWeaponId;
  recoilKickPx: number;
  recoilRotDeg: number;
  firing: boolean;
  reloading: boolean;
  swayX: number;
  muzzleColor: string;
  muzzleScale: number;
}

/**
 * First-person weapon viewmodel rendered at bottom-center-right above controls
 * with realistic metallic gradients, barrel flash, recoil kick, and reload tilt.
 */
export const FirstPersonWeapon: React.FC<FirstPersonGunProps> = ({
  weaponId,
  recoilKickPx,
  recoilRotDeg,
  firing,
  reloading,
  swayX,
  muzzleColor,
  muzzleScale,
}) => {
  const tx = swayX * -10 + (firing ? 4 : 0);
  const ty = reloading ? 46 : firing ? recoilKickPx * 0.55 : 0;
  const rot = reloading ? -28 : firing ? recoilRotDeg : swayX * 2.5;
  const scale = firing ? 1.04 : 1;

  return (
    <div
      style={{
        transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${scale})`,
      }}
      className={`pointer-events-none relative origin-bottom-right select-none ${
        firing
          ? 'transition-transform duration-75 ease-out'
          : reloading
          ? 'transition-transform duration-300 ease-in-out'
          : 'transition-transform duration-150 ease-out'
      }`}
    >
      {/* Dynamic Muzzle Flash Starburst */}
      {firing && (
        <div
          style={{
            transform: `scale(${muzzleScale})`,
            filter: `drop-shadow(0 0 18px ${muzzleColor})`,
          }}
          className="absolute -left-6 -top-8 z-20 flex h-16 w-16 items-center justify-center"
        >
          <svg viewBox="0 0 80 80" className="h-full w-full">
            <path
              d="M40 2 L47 28 L74 14 L54 36 L78 44 L52 49 L64 74 L40 54 L18 72 L28 47 L2 42 L28 34 L12 10 L35 28 Z"
              fill={muzzleColor}
            />
            <circle cx="40" cy="40" r="11" fill="#FFFFFF" />
          </svg>
        </div>
      )}

      {/* Detailed Metallic First-Person Weapon */}
      {weaponId === 'pistol' && (
        <svg viewBox="0 0 180 120" className="h-24 w-36 sm:h-28 sm:w-44 drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]">
          <defs>
            <linearGradient id="fpPistolTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="45%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <path d="M18 32 L134 52 L144 74 L24 46 Z" fill="url(#fpPistolTop)" stroke="#CBD5E1" strokeWidth="1" />
          <path d="M14 28 L108 44 L106 58 L12 40 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M24 34 L34 36" stroke="#F5B942" strokeWidth="2.4" />
          <path d="M88 46 L98 48" stroke="#F5B942" strokeWidth="2.4" />
          <ellipse cx="14" cy="34" rx="4" ry="5" fill="#020617" stroke="#64748B" strokeWidth="1.2" />
          <path d="M98 56 L160 74 L178 120 L118 120 L92 72 Z" fill="#0F172A" stroke="#475569" strokeWidth="1.2" />
          <path d="M114 78 L150 88 M116 88 L152 98 M118 98 L154 108" stroke="#334155" strokeWidth="2.5" />
        </svg>
      )}

      {weaponId === 'rifle' && (
        <svg viewBox="0 0 230 130" className="h-28 w-44 sm:h-32 sm:w-56 drop-shadow-[0_12px_24px_rgba(0,0,0,0.88)]">
          <defs>
            <linearGradient id="akWood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="55%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#451A03" />
            </linearGradient>
            <linearGradient id="akMetal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#64748B" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <path d="M8 24 L82 40 L80 48 L6 31 Z" fill="url(#akMetal)" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M16 14 L24 16 L22 28 L14 26 Z" fill="#1E293B" />
          <path d="M62 32 L126 48 L118 70 L56 50 Z" fill="url(#akWood)" stroke="#D97706" strokeWidth="0.9" />
          <path d="M118 46 L202 68 L192 98 L110 72 Z" fill="url(#akMetal)" stroke="#94A3B8" strokeWidth="1" />
          <path d="M110 72 L134 78 L126 128 L98 128 Z" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
          <path d="M164 86 L226 104 L228 130 L166 130 Z" fill="url(#akWood)" stroke="#B45309" strokeWidth="1" />
          <path d="M138 56 L176 66" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )}

      {weaponId === 'shotgun' && (
        <svg viewBox="0 0 230 130" className="h-28 w-44 sm:h-32 sm:w-56 drop-shadow-[0_12px_24px_rgba(0,0,0,0.9)]">
          <path d="M6 26 L132 56 L128 66 L4 36 Z" fill="#475569" stroke="#CBD5E1" strokeWidth="1" />
          <path d="M12 36 L112 60 L108 72 L8 46 Z" fill="#1E293B" />
          <path d="M46 38 L104 52 L98 76 L40 60 Z" fill="#7C2D12" stroke="#D97706" strokeWidth="1" />
          <path d="M56 42 L51 62 M66 44 L61 64 M76 47 L71 67 M86 50 L81 70" stroke="#451A03" strokeWidth="2.6" />
          <path d="M126 54 L208 74 L198 106 L116 82 Z" fill="#334155" stroke="#94A3B8" strokeWidth="1.2" />
          <path d="M138 66 L166 74 L162 82 L134 74 Z" fill="#DC2626" />
          <path d="M174 96 L228 112 L228 130 L170 130 Z" fill="#451A03" stroke="#92400E" strokeWidth="1" />
          <circle cx="14" cy="24" r="3" fill="#EF4444" />
        </svg>
      )}

      {weaponId === 'smg' && (
        <svg viewBox="0 0 200 120" className="h-24 w-40 sm:h-28 sm:w-48 drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]">
          <path d="M6 30 L64 44 L62 56 L4 42 Z" fill="#0F172A" stroke="#64748B" strokeWidth="1" />
          <path d="M58 38 L168 62 L160 88 L52 62 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" />
          <rect x="86" y="28" width="46" height="16" rx="2" transform="rotate(12 86 28)" fill="#0F172A" stroke="#60A5FA" strokeWidth="1.2" />
          <circle cx="106" cy="40" r="3" fill="#EF4444" />
          <path d="M98 72 L116 76 L112 120 L92 120 Z" fill="#0F172A" stroke="#64748B" strokeWidth="1" />
          <path d="M148 82 L198 94 L198 120 L144 120 Z" fill="#0F172A" stroke="#475569" strokeWidth="1" />
        </svg>
      )}

      {weaponId === 'sniper' && (
        <svg viewBox="0 0 250 130" className="h-28 w-48 sm:h-32 sm:w-60 drop-shadow-[0_12px_26px_rgba(0,0,0,0.92)]">
          <path d="M4 26 L132 56 L130 64 L2 33 Z" fill="#334155" stroke="#CBD5E1" strokeWidth="0.9" />
          <path d="M2 24 L20 28 L18 39 L0 35 Z" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M88 26 L176 46 L172 60 L84 40 Z" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.3" />
          <ellipse cx="86" cy="33" rx="6" ry="8" fill="#0284C7" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1" />
          <path d="M126 56 L220 78 L210 106 L118 82 Z" fill="#14532D" stroke="#4ADE80" strokeOpacity="0.35" strokeWidth="1" />
          <circle cx="152" cy="70" r="5" fill="#E2E8F0" stroke="#475569" strokeWidth="1.2" />
          <path d="M174 96 L246 114 L248 130 L170 130 Z" fill="#14532D" stroke="#475569" strokeWidth="1" />
        </svg>
      )}
    </div>
  );
};
