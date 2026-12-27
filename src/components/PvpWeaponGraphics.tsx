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
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="22%" stopColor="#64748B" />
              <stop offset="58%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <linearGradient id="m9Frame" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3F4858" />
              <stop offset="55%" stopColor="#1E2533" />
              <stop offset="100%" stopColor="#0B0F19" />
            </linearGradient>
            <linearGradient id="m9Lens" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#064E3B" stopOpacity="0.3" />
            </linearGradient>
          </defs>
          {/* Optional 2× Red Dot reflex optic */}
          {showScope && (
            <g>
              <rect x="46" y="13" width="24" height="5" rx="1" fill="#1E293B" stroke="#64748B" strokeWidth="0.8" />
              <path d="M48 13 L50 4 H66 L68 13 Z" fill="#0F172A" stroke="#4ADE80" strokeWidth="0.9" />
              <rect x="51" y="5.5" width="14" height="6.5" rx="1" fill="url(#m9Lens)" />
              <circle cx="58" cy="8.8" r="1.4" fill="#EF4444" />
            </g>
          )}
          {/* Iron sights with luminous tritium dots */}
          <path d="M35 19h7v4h-7z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.6" />
          <circle cx="38.5" cy="20.6" r="1" fill="#FDE047" />
          <path d="M126 18h5v5h-5z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.6" />
          <circle cx="128.5" cy="19.6" r="1" fill="#4ADE80" />
          {/* Beveled steel slide with ejection port & serrations */}
          <path d="M32 23h103l3 3v11H32V23z" fill="url(#m9Slide)" stroke="#E2E8F0" strokeWidth="1" />
          <path d="M34 25h99" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1" />
          {/* Rear & front slide serrations */}
          {[38, 42, 46, 50, 54, 108, 112, 116].map((x) => (
            <line key={x} x1={x} y1="25" x2={x - 1.5} y2="35" stroke="#0F172A" strokeWidth="1.6" opacity="0.9" />
          ))}
          {/* Ejection port + exposed stainless barrel hood + brass round edge */}
          <rect x="74" y="22.5" width="22" height="7" rx="1" fill="#0B1120" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="76" y="23.5" width="16" height="4.8" rx="0.8" fill="#E2E8F0" opacity="0.85" />
          <rect x="88" y="24.2" width="5" height="3.2" rx="0.6" fill="#F5B942" />
          {/* Heat-blued threaded barrel & muzzle crown */}
          <rect x="138" y="25.5" width="14" height="6.5" rx="1" fill="#64748B" stroke="#E2E8F0" strokeWidth="0.8" />
          <rect x="150" y="24.5" width="5.5" height="8.5" rx="0.8" fill="#1E293B" stroke="#F5B942" strokeWidth="0.7" />
          {/* Hammer */}
          <path d="M32 25l-6-4-2 5 8 5v-6z" fill="#475569" stroke="#CBD5E1" strokeWidth="0.7" />
          {/* Receiver frame + under-barrel Picatinny rail */}
          <path d="M33 37h102l-2 9H86l-4 1h-26l-4 28H29l9-32-5-6z" fill="url(#m9Frame)" stroke="#64748B" strokeWidth="0.9" />
          {/* Picatinny rail teeth */}
          {[100, 107, 114, 121, 128].map((x) => (
            <rect key={x} x={x} y="46" width="4" height="2.4" fill="#334155" stroke="#64748B" strokeWidth="0.4" />
          ))}
          {/* Compact tactical weaponlight on lower rail */}
          <rect x="104" y="48.5" width="27" height="8" rx="1.6" fill="#0F172A" stroke="#64748B" strokeWidth="0.7" />
          <rect x="131" y="49.5" width="3" height="6" rx="0.5" fill="#38BDF8" opacity="0.85" />
          <circle cx="110" cy="52.5" r="1.4" fill="#EF4444" />
          {/* Trigger guard & curved steel trigger */}
          <path d="M62 46h25c0 9-4 13-14 13h-11v-13z" fill="#080B12" stroke="#64748B" strokeWidth="1.4" />
          <path d="M72 46c-1 4-2 7-1 10" stroke="#CBD5E1" strokeWidth="2.1" strokeLinecap="round" />
          {/* Checkered grip panel + brass magazine baseplate */}
          <path d="M40 48l12 2-7 22-11-2 6-22z" fill="#171C28" stroke="#475569" strokeWidth="0.8" />
          {[52, 56, 60, 64, 68].map((y, idx) => (
            <line key={y} x1={40 - idx * 1.4} y1={y} x2={50 - idx * 1.4} y2={y + 1.5} stroke="#475569" strokeWidth="0.9" />
          ))}
          <circle cx="44" cy="53" r="1.3" fill="#CBD5E1" />
          <circle cx="39" cy="67" r="1.3" fill="#CBD5E1" />
          <rect x="27" y="74" width="24" height="4.5" rx="1" fill="#0F172A" stroke="#F5B942" strokeWidth="0.7" />
          {/* Safety/takedown pins */}
          <circle cx="52" cy="40" r="1.6" fill="#94A3B8" />
          <circle cx="67" cy="41" r="1.2" fill="#CBD5E1" />
          <rect x="42" y="38.5" width="7" height="3" rx="0.6" fill="#EF4444" opacity="0.85" />
        </svg>
      );

    case 'rifle':
      return (
        <svg viewBox="0 0 210 84" className={className} fill="none">
          <defs>
            <linearGradient id="akSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="30%" stopColor="#3F4B5D" />
              <stop offset="70%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#090D16" />
            </linearGradient>
            <linearGradient id="akWalnut" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="32%" stopColor="#9A3412" />
              <stop offset="78%" stopColor="#6C260B" />
              <stop offset="100%" stopColor="#3B1305" />
            </linearGradient>
          </defs>
          {/* Optional 4× ACOG optic on side-rail dovetail */}
          {showScope && (
            <g>
              <rect x="66" y="16" width="22" height="6" rx="1" fill="#1E293B" stroke="#64748B" strokeWidth="0.7" />
              <path d="M58 10 h34 l4 2 v6 l-4 2 H58 l-3 -2 v-6 z" fill="#0F172A" stroke="#F59E0B" strokeWidth="0.9" />
              <rect x="63" y="8" width="22" height="2.4" rx="1" fill="#EF4444" />
              <rect x="92" y="12" width="3" height="6" fill="#38BDF8" opacity="0.7" />
            </g>
          )}
          {/* Laminated walnut buttstock + steel buttplate */}
          <path d="M4 30 L42 26 V42 L8 50 L4 47 V30 Z" fill="url(#akWalnut)" stroke="#D97706" strokeWidth="0.7" />
          <path d="M10 34 C22 33 32 32 40 31 M10 41 C22 39 32 37 40 36" stroke="#451A03" strokeWidth="1" opacity="0.65" />
          <rect x="2" y="29" width="3.5" height="20" rx="1" fill="#1E293B" stroke="#64748B" strokeWidth="0.6" />
          {/* Stamped steel receiver & ribbed dust cover */}
          <path d="M42 23 H114 V41 H42 Z" fill="url(#akSteel)" stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M44 25 H112" stroke="#F8FAFC" strokeOpacity="0.35" strokeWidth="0.8" />
          {/* Receiver dust cover ribs & rivets */}
          {[48, 56, 64, 72, 80].map((x) => (
            <line key={x} x1={x} y1="24" x2={x} y2="29" stroke="#0F172A" strokeWidth="1.2" opacity="0.7" />
          ))}
          <rect x="62" y="29" width="30" height="5" rx="0.8" fill="#64748B" stroke="#CBD5E1" strokeWidth="0.6" />
          <circle cx="88" cy="31.5" r="1.8" fill="#E2E8F0" />
          <rect x="46" y="34" width="16" height="2.4" rx="0.5" fill="#94A3B8" />
          <circle cx="48" cy="39" r="1.1" fill="#CBD5E1" />
          <circle cx="109" cy="39" r="1.1" fill="#CBD5E1" />
          {/* Gas tube + upper/lower wooden handguard */}
          <rect x="114" y="20" width="36" height="6.5" rx="1" fill="url(#akSteel)" stroke="#64748B" strokeWidth="0.6" />
          <rect x="114" y="22" width="34" height="5.5" rx="1" fill="url(#akWalnut)" stroke="#B45309" strokeWidth="0.6" />
          <rect x="114" y="28.5" width="38" height="11" rx="1.8" fill="url(#akWalnut)" stroke="#D97706" strokeWidth="0.8" />
          <path d="M120 33h18M120 36h14" stroke="#451A03" strokeWidth="1" opacity="0.7" />
          {/* Rear leaf sight + front gas block + steel barrel */}
          <rect x="108" y="18" width="12" height="5" fill="#1E293B" stroke="#64748B" strokeWidth="0.6" />
          <path d="M150 20 h7 v12 h-7 z" fill="#334155" stroke="#64748B" strokeWidth="0.6" />
          <rect x="152" y="28.5" width="38" height="5.2" fill="url(#akSteel)" stroke="#CBD5E1" strokeWidth="0.5" />
          {/* Cleaning rod under barrel */}
          <line x1="152" y1="36.2" x2="188" y2="36.2" stroke="#94A3B8" strokeWidth="1.3" />
          {/* Front A-frame sight post */}
          <path d="M174 16 h5 l2 13 h-9 l2 -13 z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.7" />
          <rect x="175.5" y="17.5" width="2" height="6" fill="#0F172A" />
          {/* Iconic slant muzzle brake */}
          <path d="M190 27 h11 l-3 8 h-8 z" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          {/* Curved ribbed 7.62 banana magazine + visible brass top round */}
          <path d="M90 41 h18 c4 14 11 26 20 34 l-14 4 c-11-10-19-23-24-38 z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" />
          {[48, 55, 62, 69].map((y, i) => (
            <path key={y} d={`M${93 + i * 3.8} ${y} l13 -2.5`} stroke="#64748B" strokeWidth="1.5" />
          ))}
          <rect x="92" y="42" width="14" height="2.4" rx="0.8" fill="#F5B942" />
          {/* Bakelite pistol grip + trigger guard */}
          <path d="M54 41 h13 l-6 26 h-13 l6 -26 z" fill="url(#akWalnut)" stroke="#B45309" strokeWidth="0.8" />
          <path d="M70 41 h16 v10 c0 2-2 3-4 3 h-12 z" fill="#090D16" stroke="#64748B" strokeWidth="1.4" />
          <path d="M77 41 c-1 4-2 7 0 9" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'shotgun':
      return (
        <svg viewBox="0 0 210 84" className={className} fill="none">
          <defs>
            <linearGradient id="m870Steel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="35%" stopColor="#334155" />
              <stop offset="100%" stopColor="#090D16" />
            </linearGradient>
            <linearGradient id="m870Wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="45%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#3B1204" />
            </linearGradient>
          </defs>
          {/* Optional 2× EOTech Holo optic */}
          {showScope && (
            <g>
              <rect x="64" y="13" width="28" height="10" rx="2" fill="#0F172A" stroke="#FB7185" strokeWidth="0.9" />
              <rect x="68" y="15" width="20" height="6" rx="1" fill="#FB7185" fillOpacity="0.22" />
              <circle cx="78" cy="18" r="1.4" fill="#EF4444" />
            </g>
          )}
          {/* Heavy hardwood stock + rubber recoil pad */}
          <path d="M5 32 L54 26 V41 L12 58 L5 55 V32 Z" fill="url(#m870Wood)" stroke="#D97706" strokeWidth="0.7" />
          <path d="M12 39 C26 36 38 34 50 32 M14 48 C28 43 38 40 50 38" stroke="#451A03" strokeWidth="1.1" opacity="0.7" />
          <rect x="2" y="31" width="4.5" height="26" rx="1.5" fill="#18181B" stroke="#52525B" strokeWidth="0.7" />
          {/* Steel receiver + ejection port + brass shell glint + cross-pins + 12ga side-saddle carrier */}
          <rect x="54" y="23" width="52" height="18" rx="1.5" fill="url(#m870Steel)" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M56 25 H104" stroke="#F8FAFC" strokeOpacity="0.4" strokeWidth="0.8" />
          <rect x="70" y="27" width="22" height="7" rx="1" fill="#090D16" stroke="#64748B" strokeWidth="0.6" />
          <rect x="73" y="28" width="14" height="5" fill="#CBD5E1" opacity="0.75" />
          <rect x="85" y="28.6" width="4.8" height="3.6" rx="0.5" fill="#F5B942" />
          <circle cx="96" cy="36" r="1.2" fill="#CBD5E1" />
          <circle cx="62" cy="27" r="1.1" fill="#CBD5E1" />
          {/* Side-saddle 4 red 12-gauge shells with brass rims */}
          {[58, 65, 72, 79].map((x) => (
            <g key={x}>
              <rect x={x} y="34" width="5" height="13" rx="0.8" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.5" />
              <rect x={x} y="43.5" width="5" height="3.5" rx="0.4" fill="#F5B942" />
            </g>
          ))}
          {/* Heavy tactical barrel + perforated heat shield + top highlight */}
          <rect x="106" y="23.5" width="90" height="7.5" fill="url(#m870Steel)" stroke="#CBD5E1" strokeWidth="0.6" />
          <path d="M108 24.8 H194" stroke="#E2E8F0" strokeOpacity="0.38" strokeWidth="0.7" />
          {[114, 121, 128, 135, 142, 149].map((x) => (
            <circle key={x} cx={x} cy="27" r="1.4" fill="#090D16" />
          ))}
          {/* Magazine tube under barrel + clamp bolt */}
          <rect x="106" y="32" width="76" height="6.2" rx="1" fill="#1E293B" stroke="#64748B" strokeWidth="0.7" />
          <rect x="176" y="23" width="4" height="16" rx="0.8" fill="#334155" stroke="#94A3B8" strokeWidth="0.6" />
          <circle cx="178" cy="31" r="1.1" fill="#CBD5E1" />
          {/* Ribbed walnut pump forend + action bars */}
          <rect x="106" y="34" width="22" height="2" fill="#CBD5E1" opacity="0.7" />
          <rect x="122" y="31" width="38" height="11.5" rx="2.5" fill="url(#m870Wood)" stroke="#D97706" strokeWidth="0.8" />
          {[127, 132, 137, 142, 147, 152, 156].map((x) => (
            <line key={x} x1={x} y1="32.5" x2={x} y2="41" stroke="#3B1204" strokeWidth="1.5" />
          ))}
          {/* Toothed breacher muzzle choke + bright fiber front bead */}
          <path d="M196 22.5 h10 l2 1 v7.5 l-2 1 h-10 z" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          <line x1="204" y1="24" x2="207" y2="24" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="204" y1="30" x2="207" y2="30" stroke="#CBD5E1" strokeWidth="1.2" />
          <rect x="188" y="19" width="4" height="4.5" fill="#EF4444" />
          {/* Trigger guard + steel trigger + red safety dot */}
          <path d="M58 41 h16 v10 c0 2-2 3-5 3 h-11 z" fill="#090D16" stroke="#64748B" strokeWidth="1.4" />
          <path d="M66 41 c-1 4-2 6 0 9" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
          <circle cx="56" cy="43.5" r="1.2" fill="#EF4444" />
        </svg>
      );

    case 'smg':
      return (
        <svg viewBox="0 0 190 84" className={className} fill="none">
          <defs>
            <linearGradient id="mp5Metal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="32%" stopColor="#334155" />
              <stop offset="100%" stopColor="#090D16" />
            </linearGradient>
          </defs>
          {/* Optional 3× Tactical optic */}
          {showScope && (
            <g>
              <rect x="64" y="17" width="22" height="5" rx="1" fill="#1E293B" stroke="#64748B" strokeWidth="0.6" />
              <rect x="57" y="9" width="36" height="9" rx="2" fill="#0F172A" stroke="#60A5FA" strokeWidth="0.9" />
              <rect x="91" y="10.5" width="3" height="6" fill="#38BDF8" opacity="0.8" />
              <rect x="70" y="6.8" width="10" height="2.4" rx="0.6" fill="#334155" />
            </g>
          )}
          {/* Collapsible steel wire stock + rubber buttpad */}
          <rect x="8" y="29" width="32" height="3.2" fill="#64748B" />
          <rect x="8" y="34" width="32" height="3.2" fill="#475569" />
          <rect x="4" y="24" width="6" height="24" rx="1.5" fill="#18181B" stroke="#64748B" strokeWidth="0.8" />
          {/* Upper & lower receiver + weld band rivets */}
          <rect x="40" y="21" width="76" height="19" rx="2" fill="url(#mp5Metal)" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M42 23 H114" stroke="#F8FAFC" strokeOpacity="0.42" strokeWidth="0.8" />
          <line x1="68" y1="22" x2="68" y2="39" stroke="#475569" strokeWidth="1" />
          <circle cx="46" cy="26" r="1.1" fill="#CBD5E1" />
          <circle cx="46" cy="35" r="1.1" fill="#CBD5E1" />
          {/* Ejection port + exposed brass round edge + HK cocking handle slot */}
          <rect x="74" y="24" width="22" height="6" rx="0.8" fill="#090D16" stroke="#64748B" strokeWidth="0.6" />
          <rect x="76" y="25" width="14" height="4" rx="0.4" fill="#CBD5E1" opacity="0.65" />
          <rect x="88" y="25.5" width="4.5" height="3" rx="0.4" fill="#F5B942" />
          <rect x="108" y="22" width="26" height="5" rx="1" fill="#1E293B" stroke="#64748B" strokeWidth="0.7" />
          <circle cx="129" cy="20" r="2.2" fill="#94A3B8" stroke="#0F172A" strokeWidth="0.6" />
          {/* Iconic MP5 drum rear sight apertures + hooded front sight */}
          <rect x="50" y="17" width="8" height="4.5" rx="1" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.6" />
          <circle cx="52.5" cy="19.2" r="0.8" fill="#090D16" />
          <circle cx="55.5" cy="19.2" r="0.8" fill="#090D16" />
          <path d="M134 15 h6 l2 10 h-10 z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.7" />
          <circle cx="137" cy="18.5" r="1.4" fill="#60A5FA" />
          {/* Polymer vented handguard + tactical suppressor */}
          <rect x="116" y="27" width="28" height="13" rx="2" fill="#171C28" stroke="#64748B" strokeWidth="0.8" />
          <rect x="122" y="30" width="16" height="2.4" rx="0.6" fill="#090D16" />
          <rect x="144" y="26.5" width="38" height="10" rx="2" fill="#0F172A" stroke="#64748B" strokeWidth="0.9" />
          <path d="M146 28 H180" stroke="#94A3B8" strokeOpacity="0.35" strokeWidth="0.7" />
          {[150, 156, 162, 168, 174].map((x) => (
            <line key={x} x1={x} y1="27.5" x2={x} y2="35.5" stroke="#334155" strokeWidth="1" />
          ))}
          {/* Curved 9mm stick magazine + witness brass top */}
          <path d="M92 40 h12 c3 12 5 22 4 36 h-12 c1-13-1-24-4-36 z" fill="#111827" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="93.5" y="42" width="9" height="2.2" rx="0.5" fill="#F5B942" />
          <rect x="95" y="73" width="14" height="3.5" rx="0.6" fill="#334155" stroke="#64748B" strokeWidth="0.5" />
          {/* Lower grip housing + ambidextrous selector marks */}
          <path d="M52 40 h14 l-6 27 h-14 l6-27 z" fill="#111827" stroke="#64748B" strokeWidth="0.9" />
          <path d="M68 40 h15 v9 c0 2-2 3-4 3 h-11 z" fill="#090D16" stroke="#64748B" strokeWidth="1.4" />
          <path d="M75 40 c-1 4-2 7 0 8.5" stroke="#CBD5E1" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="58" cy="36" r="1.3" fill="#EF4444" />
          <circle cx="62" cy="36" r="1.3" fill="#FFFFFF" />
        </svg>
      );

    case 'lmg':
      return (
        <svg viewBox="0 0 220 84" className={className} fill="none">
          <defs>
            <linearGradient id="lmgSteel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="35%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0B0F19" />
            </linearGradient>
            <linearGradient id="lmgAmmo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4D7C0F" />
              <stop offset="55%" stopColor="#365314" />
              <stop offset="100%" stopColor="#1A2E05" />
            </linearGradient>
          </defs>
          {/* Optional 4× ACOG optic on top feed tray rail */}
          {showScope && (
            <g>
              <rect x="64" y="13" width="32" height="8" rx="1.8" fill="#0F172A" stroke="#F59E0B" strokeWidth="0.9" />
              <rect x="68" y="10.8" width="18" height="2.4" rx="0.6" fill="#EF4444" />
              <rect x="94" y="14.5" width="3" height="5" fill="#38BDF8" opacity="0.7" />
            </g>
          )}
          {/* Heavy tactical LMG buttstock + shoulder rest */}
          <path d="M5 27 L42 25 V44 L10 52 L5 49 V27 Z" fill="#1E293B" stroke="#64748B" strokeWidth="0.9" />
          <rect x="2" y="26" width="4" height="25" rx="1" fill="#090D16" stroke="#64748B" strokeWidth="0.7" />
          <path d="M10 27 h22 v-3 h-18 z" fill="#334155" />
          {/* Heavy receiver + ribbed top feed cover + Picatinny rail */}
          <rect x="42" y="21" width="76" height="22" rx="1.8" fill="url(#lmgSteel)" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="46" y="19" width="52" height="3.2" fill="#475569" />
          {[50, 56, 62, 68, 74, 80, 86, 92].map((x) => (
            <rect key={x} x={x} y="17.8" width="3.4" height="2" fill="#94A3B8" />
          ))}
          {/* Folding carry handle */}
          <path d="M104 21 V11 H126 V21" stroke="#CBD5E1" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="108" y="9" width="14" height="4" rx="1.2" fill="#18181B" stroke="#94A3B8" strokeWidth="0.6" />
          {/* Ventilated barrel shroud + cooling slots */}
          <rect x="118" y="22" width="48" height="14" rx="1.5" fill="url(#lmgSteel)" stroke="#CBD5E1" strokeWidth="0.7" />
          {[124, 134, 144, 154].map((x) => (
            <rect key={x} x={x} y="25.5" width="6.5" height="6" rx="1" fill="#090D16" />
          ))}
          {/* Heavy fluted barrel + birdcage flash hider */}
          <rect x="166" y="26" width="36" height="6.5" fill="#475569" stroke="#CBD5E1" strokeWidth="0.6" />
          <rect x="200" y="24" width="13" height="10.5" rx="1" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.8" />
          <line x1="205" y1="26" x2="205" y2="32.5" stroke="#475569" strokeWidth="1" />
          <line x1="209" y1="26" x2="209" y2="32.5" stroke="#475569" strokeWidth="1" />
          {/* Front bipod legs + rubber feet */}
          <path d="M168 36 L158 68 M174 36 L184 68" stroke="#94A3B8" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="158" cy="68" r="2.2" fill="#0F172A" stroke="#64748B" strokeWidth="0.7" />
          <circle cx="184" cy="68" r="2.2" fill="#0F172A" stroke="#64748B" strokeWidth="0.7" />
          {/* 100-round OD green ammo box drum + stencil line */}
          <rect x="78" y="43" width="34" height="28" rx="2.5" fill="url(#lmgAmmo)" stroke="#A3E635" strokeWidth="0.95" strokeOpacity="0.8" />
          <rect x="82" y="49" width="26" height="16" rx="1" fill="none" stroke="#1A2E05" strokeWidth="1.2" />
          <rect x="85" y="55" width="20" height="4" rx="0.6" fill="#FACC15" opacity="0.72" />
          {/* Visible linked 5.56 brass cartridge belt */}
          {[82, 87, 92, 97, 102].map((x) => (
            <g key={x}>
              <rect x={x} y="32" width="3.8" height="11" rx="0.6" fill="#FCD34D" />
              <path d={`M${x} 32 l1.9-3.4 l1.9 3.4 z`} fill="#F97316" />
            </g>
          ))}
          {/* Pistol grip & trigger guard */}
          <path d="M48 43 h13 l-6 26 h-12 l5-26 z" fill="#111827" stroke="#64748B" strokeWidth="0.8" />
          <path d="M63 43 h14 v10 c0 2-2 3-4 3 h-10 z" fill="#090D16" stroke="#64748B" strokeWidth="1.4" />
          <path d="M70 43 c-1 4-2 7 0 8.5" stroke="#CBD5E1" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'm24':
      return (
        <svg viewBox="0 0 220 84" className={className} fill="none">
          <defs>
            <linearGradient id="m24Stock" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#64748B" />
              <stop offset="48%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <linearGradient id="m24Lens" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          {/* Precision adjustable cheek riser, recoil pad & matte tactical chassis stock */}
          <path d="M4 32 H48 V48 L36 53 H4 V32 Z" fill="url(#m24Stock)" stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M12 27 H36 V32 H12 Z" fill="#1E293B" stroke="#64748B" strokeWidth="0.7" />
          <circle cx="18" cy="38" r="1.2" fill="#CBD5E1" />
          <circle cx="30" cy="38" r="1.2" fill="#CBD5E1" />
          <rect x="2" y="31" width="3.5" height="22" rx="1" fill="#090D16" stroke="#475569" strokeWidth="0.5" />
          <path d="M48 31 H122 V46 H48 Z" fill="url(#m24Stock)" stroke="#CBD5E1" strokeWidth="0.7" />
          <path d="M50 32.8 H120" stroke="#F8FAFC" strokeOpacity="0.32" strokeWidth="0.7" />
          {/* Built-in 6× Marksman scope + dual rings + elevation/parallax turrets + crisp lens glint */}
          <rect x="52" y="13" width="60" height="10" rx="2.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.9" />
          <rect x="44" y="11" width="10" height="14" rx="1.5" fill="#1E293B" stroke="#64748B" strokeWidth="0.8" />
          <rect x="110" y="10.5" width="12" height="15" rx="1.5" fill="#1E293B" stroke="#64748B" strokeWidth="0.8" />
          <rect x="121.5" y="12" width="2.8" height="12" rx="0.6" fill="url(#m24Lens)" opacity="0.95" />
          <rect x="78" y="8" width="9" height="5" rx="1" fill="#334155" stroke="#94A3B8" strokeWidth="0.6" />
          <rect x="79.5" y="6.8" width="6" height="1.6" rx="0.4" fill="#CBD5E1" />
          <circle cx="82.5" cy="18" r="2.8" fill="#475569" stroke="#CBD5E1" strokeWidth="0.6" />
          <rect x="66" y="23" width="5" height="8" fill="#475569" />
          <rect x="96" y="23" width="5" height="8" fill="#475569" />
          {/* Free-floating fluted barrel + muzzle brake */}
          <rect x="122" y="32" width="76" height="5.5" fill="#334155" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="128" y1="34.8" x2="192" y2="34.8" stroke="#0F172A" strokeWidth="1.2" />
          <rect x="196" y="30" width="16" height="9.5" rx="1.2" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="201" y="32" width="3" height="5.5" fill="#334155" />
          <rect x="206" y="32" width="3" height="5.5" fill="#334155" />
          {/* Oversized tactical bolt handle + chambered brass glint */}
          <rect x="78" y="32" width="11" height="2.4" rx="0.5" fill="#F5B942" opacity="0.9" />
          <path d="M74 34 L69 40" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="69" cy="40" r="3" fill="#F8FAFC" stroke="#475569" strokeWidth="0.7" />
          {/* Detachable 5-round steel box magazine */}
          <rect x="82" y="46" width="16" height="14" rx="1" fill="#0F172A" stroke="#64748B" strokeWidth="0.8" />
          <rect x="84.5" y="57" width="11" height="2.2" fill="#475569" />
          {/* Pistol grip & trigger guard */}
          <path d="M52 46 h12 l-5 20 h-11 l4-20 z" fill="#1E293B" stroke="#64748B" strokeWidth="0.8" />
          <path d="M65 46 h15 v8 c0 2-2 3-4 3 h-11 z" fill="#090D16" stroke="#64748B" strokeWidth="1.3" />
          <path d="M72 46 c-1 4-2 6 0 8" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
          {/* Compact front bipod + rubber feet */}
          <path d="M148 38 L140 62 M154 38 L162 62" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <rect x="137.5" y="60.5" width="5" height="2.8" rx="0.8" fill="#0F172A" />
          <rect x="159.5" y="60.5" width="5" height="2.8" rx="0.8" fill="#0F172A" />
        </svg>
      );

    case 'sniper':
      return (
        <svg viewBox="0 0 220 84" className={className} fill="none">
          <defs>
            <linearGradient id="awpGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22C55E" stopOpacity="0.85" />
              <stop offset="40%" stopColor="#166534" />
              <stop offset="100%" stopColor="#052E16" />
            </linearGradient>
            <linearGradient id="awpLens" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          {/* Iconic OD green Accuracy International thumbhole chassis */}
          <path d="M4 30 H48 V48 L36 53 H4 V30 Z" fill="url(#awpGreen)" stroke="#86EFAC" strokeOpacity="0.65" strokeWidth="0.95" />
          <path d="M12 27 H36 V30 H12 Z" fill="#18181B" stroke="#94A3B8" strokeWidth="0.6" />
          <rect x="2" y="29" width="4" height="24" rx="1" fill="#090D16" stroke="#64748B" strokeWidth="0.7" />
          <ellipse cx="28" cy="40" rx="8" ry="5" fill="#090D16" stroke="#22C55E" strokeOpacity="0.55" strokeWidth="1" />
          <rect x="48" y="30" width="76" height="16" rx="1.6" fill="url(#awpGreen)" stroke="#CBD5E1" strokeWidth="0.8" />
          {/* Heavy stainless receiver housing */}
          <rect x="64" y="27" width="48" height="7" rx="1" fill="#475569" stroke="#E2E8F0" strokeWidth="0.7" />
          {/* Built-in 8× high-power sniper scope + sunshade + turrets */}
          <rect x="50" y="12" width="68" height="11" rx="2.5" fill="#0F172A" stroke="#7DD3FC" strokeWidth="1.1" />
          <rect x="41" y="10" width="11" height="15" rx="1.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="116" y="9" width="15" height="17" rx="1.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="130" y="11" width="3.5" height="13" rx="0.6" fill="url(#awpLens)" opacity="0.95" />
          <rect x="78" y="6.5" width="11" height="5.5" rx="1" fill="#475569" stroke="#E2E8F0" strokeWidth="0.7" />
          <circle cx="83.5" cy="17.5" r="3" fill="#64748B" stroke="#E2E8F0" strokeWidth="0.7" />
          <rect x="66" y="23" width="5" height="6" fill="#64748B" />
          <rect x="96" y="23" width="5" height="6" fill="#64748B" />
          {/* Long .338 Lapua fluted barrel + massive dual-chamber muzzle brake */}
          <rect x="124" y="31.5" width="76" height="6.2" fill="#475569" stroke="#CBD5E1" strokeWidth="0.6" />
          <line x1="130" y1="34.6" x2="195" y2="34.6" stroke="#0F172A" strokeWidth="1.4" />
          <rect x="198" y="28.5" width="17" height="12" rx="1.2" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="203" y="31" width="3.5" height="7" fill="#334155" />
          <rect x="209" y="31" width="3.5" height="7" fill="#334155" />
          {/* Bolt handle */}
          <path d="M74 33 L68 40" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="68" cy="40" r="3.2" fill="#FFFFFF" stroke="#475569" strokeWidth="0.7" />
          {/* 5-round .338 steel magazine */}
          <rect x="80" y="46" width="18" height="17" rx="1" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="83" y="60" width="12" height="2.5" fill="#475569" />
          {/* Pistol grip & trigger guard */}
          <path d="M50 46 h13 l-5 22 h-11 l3-22 z" fill="url(#awpGreen)" stroke="#64748B" strokeWidth="0.8" />
          <path d="M64 46 h15 v8 c0 2-2 3-4 3 h-11 z" fill="#090D16" stroke="#64748B" strokeWidth="1.3" />
          <path d="M71 46 c-1 4-2 6 0 8" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
          {/* Heavy folding sniper bipod */}
          <path d="M144 40 L134 68 M152 40 L162 68" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="131" y="66" width="6" height="3.2" rx="1" fill="#0F172A" />
          <rect x="159" y="66" width="6" height="3.2" rx="1" fill="#0F172A" />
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
