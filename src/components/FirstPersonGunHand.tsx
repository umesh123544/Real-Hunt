import { useEffect, useMemo, useRef, useState } from 'react';
import { PvpWeaponId, PvpWeaponSpec } from '../lib/pvpWeapons';

interface FirstPersonGunHandProps {
  weapon: PvpWeaponSpec;
  ammo: number;
  reloading: boolean;
  reloadKey: number;
  firing: boolean;
  fireCount: number;
  aimXPct: number;
  aimYPct: number;
  targetLocked?: boolean;
}

interface WeaponViewAsset {
  src: string;
  muzzleLeftPct: number;
  muzzleTopPct: number;
  shellLeftPct: number;
  shellTopPct: number;
  wrapperClass: string;
  pivotOrigin: string;
  flashScale: number;
  imgFilter?: string;
}

const WEAPON_ASSETS: Record<PvpWeaponId, WeaponViewAsset> = {
  pistol: {
    src: '/assets/weapons/fp_pistol.webp',
    muzzleLeftPct: 48,
    muzzleTopPct: 43,
    shellLeftPct: 58,
    shellTopPct: 44,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[10%] z-[22] w-[260px] overflow-visible select-none sm:right-[16%] sm:w-[340px] md:w-[395px]',
    pivotOrigin: '60% 96%',
    flashScale: 0.78,
  },
  smg: {
    src: '/assets/weapons/fp_smg.webp',
    muzzleLeftPct: 8,
    muzzleTopPct: 24,
    shellLeftPct: 54,
    shellTopPct: 38,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[-2%] z-[22] w-[320px] overflow-visible select-none sm:right-0 sm:w-[440px] md:w-[520px]',
    pivotOrigin: '80% 96%',
    flashScale: 0.85,
  },
  rifle: {
    src: '/assets/weapons/fp_rifle.webp',
    muzzleLeftPct: 4,
    muzzleTopPct: 22,
    shellLeftPct: 46,
    shellTopPct: 36,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[-3%] z-[22] w-[345px] overflow-visible select-none sm:right-0 sm:w-[475px] md:w-[560px]',
    pivotOrigin: '82% 96%',
    flashScale: 1.08,
  },
  shotgun: {
    src: '/assets/weapons/fp_shotgun.webp',
    muzzleLeftPct: 3,
    muzzleTopPct: 22,
    shellLeftPct: 52,
    shellTopPct: 38,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[-3%] z-[22] w-[355px] overflow-visible select-none sm:right-0 sm:w-[490px] md:w-[575px]',
    pivotOrigin: '82% 96%',
    flashScale: 1.25,
  },
  lmg: {
    src: '/assets/weapons/fp_lmg.webp',
    muzzleLeftPct: 4,
    muzzleTopPct: 27,
    shellLeftPct: 52,
    shellTopPct: 34,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[-3%] z-[22] w-[355px] overflow-visible select-none sm:right-0 sm:w-[490px] md:w-[575px]',
    pivotOrigin: '82% 96%',
    flashScale: 1.15,
  },
  m24: {
    src: '/assets/weapons/fp_sniper.webp',
    muzzleLeftPct: 6,
    muzzleTopPct: 27,
    shellLeftPct: 52,
    shellTopPct: 42,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[-3%] z-[22] w-[345px] overflow-visible select-none sm:right-0 sm:w-[475px] md:w-[560px]',
    pivotOrigin: '80% 96%',
    flashScale: 1.18,
  },
  sniper: {
    src: '/assets/weapons/fp_sniper.webp',
    muzzleLeftPct: 6,
    muzzleTopPct: 27,
    shellLeftPct: 52,
    shellTopPct: 42,
    wrapperClass:
      'pointer-events-none fixed bottom-0 right-[-3%] z-[22] w-[350px] overflow-visible select-none sm:right-0 sm:w-[485px] md:w-[570px]',
    pivotOrigin: '80% 96%',
    flashScale: 1.32,
    imgFilter: 'hue-rotate(18deg) saturate(1.16) contrast(1.06)',
  },
};

const ALL_PRELOAD_SRCS = Array.from(
  new Set(Object.values(WEAPON_ASSETS).map((a) => a.src))
);

/**
 * Photorealistic CS-style first-person weapon & gloved hands viewmodel using
 * crisp transparent WebP renders derived from the user's reference screenshots.
 * Full gesture & camera tracking:
 *  - Exact atan2 barrel aiming + 3D perspective pitch/yaw (rotateX / rotateY / rotateZ)
 *  - Wide responsive drag translation + subtle swipe wrist lag
 *  - Relative mobile gyroscope camera tilt (deviceorientation, Android/Chrome)
 *  - Target-lock stabilization
 *  - Volumetric orange muzzle fireball, smoke plume, hot embers & dynamic warm light bounce
 */
export function FirstPersonGunHand({
  weapon,
  ammo,
  reloading,
  reloadKey,
  firing,
  fireCount,
  aimXPct,
  aimYPct,
  targetLocked = false,
}: FirstPersonGunHandProps) {
  const asset = WEAPON_ASSETS[weapon.id];
  const lowAmmoThreshold = Math.max(2, Math.ceil(weapon.magSize * 0.25));
  const isLowAmmo = !reloading && ammo > 0 && ammo <= lowAmmoThreshold;
  const isEmpty = !reloading && ammo <= 0;

  // Quietly preload all weapon cutouts so mid-match switching is instant
  useEffect(() => {
    ALL_PRELOAD_SRCS.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // Relative mobile camera tilt (gyroscope) — zero popups, safe no-op on desktop
  const [gyroOffset, setGyroOffset] = useState({ x: 0, y: 0 });
  const gyroBaseRef = useRef<{ beta: number; gamma: number } | null>(null);
  const gyroSmoothRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
    const hasAutoAccess =
      typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
        .requestPermission !== 'function';
    if (!hasAutoAccess) return;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      if (!gyroBaseRef.current) {
        gyroBaseRef.current = { beta: e.beta, gamma: e.gamma };
        return;
      }
      gyroBaseRef.current.beta += (e.beta - gyroBaseRef.current.beta) * 0.015;
      gyroBaseRef.current.gamma += (e.gamma - gyroBaseRef.current.gamma) * 0.015;

      const dGamma = Math.max(-18, Math.min(18, e.gamma - gyroBaseRef.current.gamma));
      const dBeta = Math.max(-16, Math.min(16, e.beta - gyroBaseRef.current.beta));

      const targetX = dGamma * 1.4;
      const targetY = dBeta * 1.1;
      const nextX = gyroSmoothRef.current.x + (targetX - gyroSmoothRef.current.x) * 0.28;
      const nextY = gyroSmoothRef.current.y + (targetY - gyroSmoothRef.current.y) * 0.28;
      if (
        Math.abs(nextX - gyroSmoothRef.current.x) > 0.15 ||
        Math.abs(nextY - gyroSmoothRef.current.y) > 0.15
      ) {
        gyroSmoothRef.current = { x: nextX, y: nextY };
        setGyroOffset({ x: nextX, y: nextY });
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => window.removeEventListener('deviceorientation', handleOrientation, true);
  }, []);

  // Swipe velocity wrist lag
  const prevAimRef = useRef({ x: aimXPct, y: aimYPct });
  const wristLag = useMemo(() => {
    const dx = aimXPct - prevAimRef.current.x;
    prevAimRef.current = { x: aimXPct, y: aimYPct };
    return Math.max(-6, Math.min(6, dx * 0.65));
  }, [aimXPct, aimYPct]);

  // Exact target vector kinematics: gun & hands visibly translate AND rotate right toward target!
  const aimKinematics = useMemo(() => {
    const nx = (aimXPct - 50) / 50; // -1..+1
    const ny = (aimYPct - 50) / 50; // -1..+1
    const lockDamp = targetLocked ? 0.92 : 1;

    const pivotX = weapon.id === 'pistol' ? 62 : 80;
    const pivotY = 98;
    const neutralAngle = Math.atan2(48 - pivotY, 50 - pivotX) * (180 / Math.PI);
    const targetAngle = Math.atan2(aimYPct - pivotY, aimXPct - pivotX) * (180 / Math.PI);
    const aimAngleZ = Math.max(-26, Math.min(24, (targetAngle - neutralAngle) * 0.78));

    const maxShiftX = weapon.id === 'pistol' ? 116 : 92;
    const maxShiftY = weapon.id === 'pistol' ? 58 : 48;
    const translateX = nx * maxShiftX * lockDamp + gyroOffset.x * 1.15;
    const translateY = ny * maxShiftY * lockDamp + gyroOffset.y * 0.9;

    const rotateY = nx * (weapon.id === 'pistol' ? 22 : 16) + gyroOffset.x * 0.35;
    const rotateX = -ny * (weapon.id === 'pistol' ? 15 : 12) - gyroOffset.y * 0.28;
    const rotateZ = aimAngleZ + wristLag * (targetLocked ? 0.45 : 1) + gyroOffset.x * 0.18;

    return { translateX, translateY, rotateX, rotateY, rotateZ };
  }, [aimXPct, aimYPct, gyroOffset.x, gyroOffset.y, targetLocked, weapon.id, wristLag]);

  // Crisp recoil kickback
  const recoilTx = firing ? Math.min(22, weapon.recoilKickPx * 0.56) : 0;
  const recoilTy = firing ? Math.min(18, weapon.recoilKickPx * 0.42) : 0;
  const recoilRot = firing ? Math.min(6.8, weapon.recoilRotDeg * 0.52) : 0;
  const recoilScale = firing ? 1.038 : 1;

  const reloadDurStyle = { animationDuration: `${weapon.reloadMs}ms` };
  const isSniper = weapon.id === 'sniper' || weapon.id === 'm24';

  // Build composite filter string for dynamic fire light bounce + grounding shadow
  const imgFilter = [
    asset.imgFilter ?? '',
    firing
      ? `brightness(1.22) contrast(1.06) drop-shadow(-14px 4px 26px ${
          isSniper ? 'rgba(186,230,253,0.68)' : 'rgba(251,146,60,0.72)'
        }) drop-shadow(0 18px 28px rgba(0,0,0,0.82))`
      : 'drop-shadow(0 18px 28px rgba(0,0,0,0.82))',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div aria-hidden="true" className={asset.wrapperClass}>
      <div
        style={{
          transformOrigin: asset.pivotOrigin,
          transform: `perspective(760px) translate3d(${aimKinematics.translateX + recoilTx}px, ${aimKinematics.translateY + recoilTy}px, 0) rotateX(${aimKinematics.rotateX}deg) rotateY(${aimKinematics.rotateY}deg) rotateZ(${aimKinematics.rotateZ + recoilRot}deg) scale(${recoilScale})`,
        }}
        className={`relative w-full will-change-transform ${
          firing
            ? 'transition-transform duration-[45ms] ease-out'
            : 'transition-transform duration-[70ms] ease-out'
        }`}
      >
        <div className={reloading ? 'w-full' : 'animate-fp-breath w-full'}>
          <div
            key={reloading ? `reload-${reloadKey}` : 'ready'}
            style={reloading ? reloadDurStyle : undefined}
            className={`relative w-full ${reloading ? 'animate-fp-gun-reload' : ''}`}
          >
            {/* Dynamic Volumetric Muzzle Flash + Propellant Smoke Plume + Hot Embers */}
            {firing && (
              <div
                key={`muzzle-${fireCount}`}
                style={{
                  left: `${asset.muzzleLeftPct}%`,
                  top: `${asset.muzzleTopPct}%`,
                  marginLeft: '-74px',
                  marginTop: '-70px',
                  transform: `scale(${asset.flashScale})`,
                }}
                className="animate-fp-muzzle pointer-events-none absolute z-30 h-[144px] w-[148px]"
              >
                <svg viewBox="0 0 160 150" className="h-full w-full overflow-visible">
                  <defs>
                    <radialGradient id="mfRealOuter" cx="55%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.98" />
                      <stop offset="28%" stopColor={isSniper ? '#BAE6FD' : '#FBBF24'} stopOpacity="0.92" />
                      <stop offset="56%" stopColor={isSniper ? '#38BDF8' : '#EA580C'} stopOpacity="0.64" />
                      <stop offset="82%" stopColor="#7C2D12" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#431407" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="mfRealSmoke" cx="42%" cy="52%" r="50%">
                      <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.46" />
                      <stop offset="55%" stopColor="#475569" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <ellipse cx="62" cy="76" rx="64" ry="42" fill="url(#mfRealSmoke)" />
                  <ellipse cx="44" cy="62" rx="46" ry="30" fill="url(#mfRealSmoke)" opacity="0.7" />
                  <circle cx="88" cy="74" r="56" fill="url(#mfRealOuter)" />
                  <path
                    d="M88 74 L74 12 L94 58 L138 30 L102 68 L156 72 L104 82 L134 118 L92 86 L72 138 L80 86 L18 82 L76 66 L36 34 Z"
                    fill={isSniper ? '#BAE6FD' : '#F59E0B'}
                    opacity="0.92"
                  />
                  <path
                    d="M88 74 L80 34 L94 64 L122 50 L98 72 L132 76 L96 80 L114 102 L90 82 L80 112 L84 80 L44 76 L80 68 L58 50 Z"
                    fill="#FFFBEB"
                  />
                  <circle cx="88" cy="74" r="13" fill="#FFFFFF" />
                  <circle cx="38" cy="48" r="2.2" fill="#FDE68A" />
                  <circle cx="24" cy="94" r="1.8" fill="#FB923C" />
                  <circle cx="128" cy="36" r="1.7" fill="#FEF08A" />
                  <circle cx="52" cy="116" r="1.6" fill="#F97316" />
                </svg>
              </div>
            )}

            {/* Spinning Ejected Brass / Red 12ga Shell Casing */}
            {firing && (
              <span
                key={`shell-${fireCount}`}
                style={{
                  left: `${asset.shellLeftPct}%`,
                  top: `${asset.shellTopPct}%`,
                  backgroundColor: weapon.shellColor,
                }}
                className="animate-shell-eject absolute z-20 block h-2 w-4 rounded-[2px] border border-black/50 shadow-[0_0_8px_rgba(245,185,66,0.65)]"
              />
            )}

            {/* Warm radial muzzle illumination bounce overlay across gun front when firing */}
            {firing && (
              <div
                style={{
                  left: `${asset.muzzleLeftPct}%`,
                  top: `${asset.muzzleTopPct}%`,
                  background: isSniper
                    ? 'radial-gradient(circle, rgba(186,230,253,0.45) 0%, rgba(56,189,248,0) 70%)'
                    : 'radial-gradient(circle, rgba(251,191,36,0.52) 0%, rgba(234,88,12,0.18) 38%, rgba(234,88,12,0) 72%)',
                }}
                className="pointer-events-none absolute z-[25] h-48 w-64 -translate-x-1/4 -translate-y-1/2 mix-blend-screen"
              />
            )}

            {/* Photorealistic transparent weapon & hands WebP cutout */}
            <img
              src={asset.src}
              alt=""
              draggable={false}
              decoding="async"
              style={{ filter: imgFilter }}
              className="pointer-events-none block h-auto w-full select-none object-contain transition-[filter] duration-[50ms]"
            />

            {/* Crisp low-ammo / reload micro indicator */}
            {(isLowAmmo || isEmpty || reloading) && (
              <div
                className={`pointer-events-none absolute right-[12%] top-[4%] z-30 rounded border bg-[#090C12]/88 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider shadow-lg ${
                  reloading
                    ? 'border-[#38BDF8] text-[#7DD3FC]'
                    : isEmpty
                    ? 'border-[#EF4444] text-[#FCA5A5]'
                    : 'border-[#FACC15] text-[#FDE047]'
                }`}
              >
                {reloading ? 'RELOAD' : isEmpty ? 'EMPTY' : 'LOW AMMO'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
