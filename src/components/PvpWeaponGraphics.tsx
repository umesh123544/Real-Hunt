import React from 'react';
import { PvpWeaponId } from '../lib/pvpWeapons';

interface WeaponGraphicProps {
  weaponId: PvpWeaponId;
  className?: string;
}

/**
 * Clean detailed side-profile silhouettes for Armory selector cards.
 */
export const WeaponIconSvg: React.FC<WeaponGraphicProps> = ({ weaponId, className = 'h-10 w-24' }) => {
  switch (weaponId) {
    case 'pistol':
      return (
        <svg viewBox="0 0 120 60" className={className} fill="none">
          <defs>
            <linearGradient id="pistolSlide" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <path d="M22 16h66v10H22z" rx="2" fill="url(#pistolSlide)" stroke="#CBD5E1" strokeWidth="0.8" />
          <path d="M88 18h10v6H88z" fill="#475569" />
          <path d="M26 26h58v5H26z" fill="#1E293B" />
          <path d="M30 31h14l-7 23H23l7-23z" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />
          <path d="M44 31h14c0 6-3 9-10 9h-4v-9z" stroke="#64748B" strokeWidth="1.8" fill="none" />
          <path d="M48 31l1 5" stroke="#94A3B8" strokeWidth="1.6" />
          <rect x="28" y="13" width="4" height="3" fill="#F5B942" />
          <rect x="81" y="13" width="3" height="3" fill="#F5B942" />
          <path d="M28 18v6M32 18v6M36 18v6M40 18v6" stroke="#64748B" strokeWidth="1" />
        </svg>
      );
    case 'rifle':
      return (
        <svg viewBox="0 0 150 60" className={className} fill="none">
          <path d="M4 23l22-3v13L8 39 4 37V23z" fill="#7C2D12" stroke="#B45309" strokeWidth="0.8" />
          <path d="M26 19h52v12H26z" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="78" y="20" width="26" height="9" rx="1" fill="#92400E" stroke="#D97706" strokeWidth="0.7" />
          <rect x="78" y="16" width="22" height="4" fill="#475569" />
          <rect x="104" y="21" width="34" height="4.5" fill="#475569" />
          <path d="M138 19h7v8h-7z" fill="#1E293B" />
          <path d="M126 14h4v7h-4z" fill="#64748B" />
          <path d="M62 31h12c3 10 8 18 13 23l-9 3c-7-7-12-15-16-26z" fill="#1E293B" stroke="#64748B" strokeWidth="0.9" />
          <path d="M36 31h9l-4 17h-9l4-17z" fill="#78350F" stroke="#B45309" strokeWidth="0.7" />
          <path d="M48 31h10v6H48z" stroke="#64748B" strokeWidth="1.5" />
          <rect x="36" y="22" width="18" height="3" fill="#64748B" />
        </svg>
      );
    case 'shotgun':
      return (
        <svg viewBox="0 0 150 60" className={className} fill="none">
          <path d="M4 25l28-4v10L8 42l-4-2V25z" fill="#451A03" stroke="#92400E" strokeWidth="0.8" />
          <rect x="32" y="19" width="42" height="12" rx="1" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="74" y="19" width="66" height="5.5" fill="#475569" stroke="#CBD5E1" strokeWidth="0.6" />
          <rect x="74" y="25.5" width="48" height="4.5" fill="#1E293B" />
          <rect x="86" y="25" width="26" height="8" rx="1.5" fill="#7C2D12" stroke="#D97706" strokeWidth="0.8" />
          <path d="M90 26v6M94 26v6M98 26v6M102 26v6M106 26v6" stroke="#451A03" strokeWidth="1" />
          <rect x="136" y="16" width="3" height="3" fill="#EF4444" />
          <path d="M40 31h12v6H40z" stroke="#64748B" strokeWidth="1.5" />
          <rect x="52" y="23" width="14" height="4" fill="#DC2626" opacity="0.85" />
        </svg>
      );
    case 'smg':
      return (
        <svg viewBox="0 0 140 60" className={className} fill="none">
          <rect x="6" y="20" width="22" height="3.5" fill="#64748B" />
          <rect x="4" y="18" width="4" height="15" rx="1" fill="#1E293B" />
          <rect x="28" y="17" width="54" height="13" rx="1.5" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="82" y="19" width="24" height="9" fill="#1E293B" stroke="#64748B" strokeWidth="0.7" />
          <rect x="106" y="21" width="22" height="5" fill="#475569" />
          <rect x="114" y="20" width="18" height="7" rx="1" fill="#0F172A" stroke="#64748B" strokeWidth="0.7" />
          <path d="M64 30h8c2 8 3 16 2 24h-7c0-8-1-16-3-24z" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.7" />
          <path d="M36 30h10l-4 20h-9l3-20z" fill="#0F172A" stroke="#64748B" strokeWidth="0.8" />
          <rect x="46" y="13" width="18" height="4" fill="#1E293B" stroke="#60A5FA" strokeWidth="0.6" />
          <path d="M47 30h10v6H47z" stroke="#64748B" strokeWidth="1.5" />
        </svg>
      );
    case 'lmg':
      return (
        <svg viewBox="0 0 165 60" className={className} fill="none">
          {/* Heavy stock */}
          <path d="M4 22l26-2v12L10 38l-6-2V22z" fill="#1E293B" stroke="#64748B" strokeWidth="0.8" />
          {/* Receiver & top feed cover */}
          <rect x="30" y="16" width="56" height="14" rx="1.5" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="34" y="13" width="38" height="3.5" fill="#475569" />
          {/* Carry handle */}
          <path d="M62 13V8h18v5" stroke="#94A3B8" strokeWidth="1.6" />
          {/* Vented heavy barrel + shroud */}
          <rect x="86" y="18" width="36" height="8" rx="1" fill="#475569" stroke="#CBD5E1" strokeWidth="0.6" />
          <path d="M92 20h4v4h-4zM100 20h4v4h-4zM108 20h4v4h-4z" fill="#0F172A" />
          <rect x="122" y="20" width="30" height="4.5" fill="#334155" />
          <rect x="150" y="18.5" width="9" height="7.5" rx="1" fill="#0F172A" stroke="#64748B" strokeWidth="0.7" />
          {/* Front bipod legs */}
          <path d="M126 26l-6 20M131 26l6 20" stroke="#64748B" strokeWidth="1.8" />
          {/* 100-round ammo drum box */}
          <rect x="58" y="30" width="24" height="20" rx="2" fill="#3F6212" stroke="#84CC16" strokeWidth="0.7" strokeOpacity="0.65" />
          {/* Visible brass ammo belt feeding in */}
          <path d="M64 30v-6M68 30v-6M72 30v-6M76 30v-6" stroke="#F5B942" strokeWidth="2.2" />
          {/* Pistol grip */}
          <path d="M36 30h9l-4 18h-8l3-18z" fill="#0F172A" stroke="#64748B" strokeWidth="0.8" />
          <path d="M46 30h10v6H46z" stroke="#64748B" strokeWidth="1.5" />
        </svg>
      );
    case 'm24':
      return (
        <svg viewBox="0 0 160 60" className={className} fill="none">
          {/* Tactical desert/matte stock */}
          <path d="M4 23h30v12l-6 4H4V23z" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M34 22h50v11H34z" fill="#475569" stroke="#CBD5E1" strokeWidth="0.7" />
          {/* Mounted 6x scope */}
          <rect x="40" y="11" width="42" height="7" rx="2" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.9" />
          <rect x="35" y="10" width="6" height="9" rx="1" fill="#1E293B" />
          <rect x="81" y="10" width="7" height="9" rx="1" fill="#1E293B" />
          <rect x="52" y="18" width="3" height="4" fill="#64748B" />
          <rect x="69" y="18" width="3" height="4" fill="#64748B" />
          {/* Free-floating barrel & muzzle brake */}
          <rect x="84" y="23" width="58" height="4.2" fill="#334155" stroke="#CBD5E1" strokeWidth="0.6" />
          <rect x="142" y="21.8" width="11" height="6.8" rx="1" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          {/* Bolt handle & magazine */}
          <circle cx="48" cy="25" r="2.2" fill="#F8FAFC" />
          <rect x="58" y="33" width="12" height="10" rx="1" fill="#0F172A" stroke="#64748B" strokeWidth="0.8" />
          <path d="M38 33h8l-3 14h-7l2-14z" fill="#1E293B" stroke="#64748B" strokeWidth="0.8" />
          {/* Compact bipod */}
          <path d="M108 27l-4 14M112 27l4 14" stroke="#64748B" strokeWidth="1.5" />
        </svg>
      );
    case 'sniper':
      return (
        <svg viewBox="0 0 160 60" className={className} fill="none">
          <path d="M4 22h28v13l-6 4H4V22z" fill="#14532D" stroke="#4ADE80" strokeOpacity="0.4" strokeWidth="0.8" />
          <rect x="32" y="22" width="54" height="11" rx="1" fill="#166534" stroke="#94A3B8" strokeWidth="0.7" />
          <rect x="42" y="12" width="38" height="7" rx="2" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.8" />
          <rect x="37" y="11" width="6" height="9" rx="1" fill="#1E293B" />
          <rect x="79" y="11" width="6" height="9" rx="1" fill="#1E293B" />
          <rect x="52" y="19" width="3" height="3" fill="#64748B" />
          <rect x="68" y="19" width="3" height="3" fill="#64748B" />
          <rect x="86" y="23" width="58" height="4.5" fill="#475569" stroke="#CBD5E1" strokeWidth="0.6" />
          <rect x="144" y="21.5" width="11" height="7.5" rx="1" fill="#0F172A" stroke="#94A3B8" strokeWidth="0.7" />
          <path d="M106 29l-5 16M110 29l5 16" stroke="#475569" strokeWidth="1.6" />
          <rect x="56" y="33" width="12" height="13" fill="#0F172A" stroke="#64748B" strokeWidth="0.8" />
          <path d="M36 33h8l-3 15h-8l3-15z" fill="#14532D" stroke="#64748B" strokeWidth="0.8" />
          <circle cx="51" cy="24" r="2.2" fill="#E2E8F0" />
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
