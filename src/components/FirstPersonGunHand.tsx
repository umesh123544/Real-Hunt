import React, { useMemo } from 'react';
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
}

const WEAPON_STYLE: Record<
  PvpWeaponId,
  {
    receiverTop: string;
    receiverSide: string;
    receiverEdge: string;
    handguardFill: string;
    handguardAccent: string;
    magColor: string;
    magStripe: string;
    sightType: 'holo' | 'iron' | 'scope';
    barrelLen: number;
    barrelColor: string;
  }
> = {
  pistol: {
    receiverTop: '#475569',
    receiverSide: '#1E293B',
    receiverEdge: '#94A3B8',
    handguardFill: '#0F172A',
    handguardAccent: '#F5B942',
    magColor: '#1E293B',
    magStripe: '#38BDF8',
    sightType: 'iron',
    barrelLen: 0,
    barrelColor: '#334155',
  },
  smg: {
    receiverTop: '#334155',
    receiverSide: '#111827',
    receiverEdge: '#64748B',
    handguardFill: '#1E293B',
    handguardAccent: '#60A5FA',
    magColor: '#0F172A',
    magStripe: '#38BDF8',
    sightType: 'holo',
    barrelLen: 26,
    barrelColor: '#1F2937',
  },
  rifle: {
    receiverTop: '#3B4252',
    receiverSide: '#181C24',
    receiverEdge: '#7E8BA0',
    handguardFill: '#2A2F3A',
    handguardAccent: '#9A4A1C',
    magColor: '#161A22',
    magStripe: '#38BDF8',
    sightType: 'holo',
    barrelLen: 46,
    barrelColor: '#252B36',
  },
  lmg: {
    receiverTop: '#363E4D',
    receiverSide: '#161B24',
    receiverEdge: '#808CA3',
    handguardFill: '#262C36',
    handguardAccent: '#F5B942',
    magColor: '#365314',
    magStripe: '#FACC15',
    sightType: 'holo',
    barrelLen: 52,
    barrelColor: '#334155',
  },
  shotgun: {
    receiverTop: '#475569',
    receiverSide: '#1C222E',
    receiverEdge: '#94A3B8',
    handguardFill: '#6B2A14',
    handguardAccent: '#DC2626',
    magColor: '#7F1D1D',
    magStripe: '#FCA5A5',
    sightType: 'holo',
    barrelLen: 54,
    barrelColor: '#334155',
  },
  m24: {
    receiverTop: '#4B5563',
    receiverSide: '#1F2937',
    receiverEdge: '#9CA3AF',
    handguardFill: '#374151',
    handguardAccent: '#38BDF8',
    magColor: '#111827',
    magStripe: '#38BDF8',
    sightType: 'scope',
    barrelLen: 66,
    barrelColor: '#334155',
  },
  sniper: {
    receiverTop: '#2D4F38',
    receiverSide: '#122619',
    receiverEdge: '#6EE7B7',
    handguardFill: '#1B3826',
    handguardAccent: '#38BDF8',
    magColor: '#0F172A',
    magStripe: '#38BDF8',
    sightType: 'scope',
    barrelLen: 74,
    barrelColor: '#334155',
  },
};

/**
 * First-person tactical armored arm, gloved hands, and detailed 3D-perspective
 * firearm rendered over the live camera. Features:
 *  - Brushed metallic armored left support forearm & tactical glove (swings down
 *    to swap the magazine with a bright blue pull-tab and rack the bolt on reload)
 *  - Dark matte gunmetal receiver with Picatinny top rail, ejection port & vents
 *  - Holographic red-dot optic with live glowing LOW AMMO / RELOAD frame readout
 *  - Weapon-specific silhouette accents for all 7 weapons
 *  - Recoil kickback, muzzle flash starburst & spinning brass shell ejection
 */
export const FirstPersonGunHand: React.FC<FirstPersonGunHandProps> = ({
  weapon,
  ammo,
  reloading,
  reloadKey,
  firing,
  fireCount,
  aimXPct,
  aimYPct,
}) => {
  const style = WEAPON_STYLE[weapon.id];
  const lowAmmoThreshold = Math.max(2, Math.ceil(weapon.magSize * 0.25));
  const isLowAmmo = !reloading && ammo > 0 && ammo <= lowAmmoThreshold;
  const isEmpty = !reloading && ammo <= 0;

  // Smooth subtle aim parallax so the gun naturally tracks where you drag your reticle
  const swayX = useMemo(() => (aimXPct - 50) * 0.32, [aimXPct]);
  const swayY = useMemo(() => (aimYPct - 50) * 0.16, [aimYPct]);

  // Crisp kickback transform when firing
  const recoilTx = firing ? Math.min(20, weapon.recoilKickPx * 0.52) : 0;
  const recoilTy = firing ? Math.min(18, weapon.recoilKickPx * 0.44) : 0;
  const recoilRot = firing ? Math.min(6.5, weapon.recoilRotDeg * 0.55) : 0;
  const recoilScale = firing ? 1.03 : 1;

  // Muzzle coordinates per weapon inside the 520x300 viewBox
  const muzzlePos =
    weapon.id === 'pistol'
      ? { x: 170, y: 84 }
      : weapon.id === 'smg'
      ? { x: 144, y: 74 }
      : weapon.id === 'm24' || weapon.id === 'sniper'
      ? { x: 112, y: 66 }
      : { x: 126, y: 68 };

  const reloadDurStyle = { animationDuration: `${weapon.reloadMs}ms` };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-0 right-0 z-[22] h-[165px] w-[285px] overflow-visible select-none sm:h-[225px] sm:w-[390px] md:h-[260px] md:w-[450px]"
    >
      {/* Aim parallax + recoil wrapper (GPU transform only) */}
      <div
        style={{
          transform: `translate3d(${swayX + recoilTx}px, ${swayY + recoilTy}px, 0) rotate(${recoilRot}deg) scale(${recoilScale})`,
        }}
        className={`h-full w-full origin-[82%_90%] will-change-transform ${
          firing
            ? 'transition-transform duration-[55ms] ease-out'
            : 'transition-transform duration-150 ease-out'
        }`}
      >
        {/* Subtle breathing idle layer */}
        <div className={reloading ? 'h-full w-full' : 'animate-fp-breath h-full w-full'}>
          {/* Reload tilt container keyed by reloadKey so every reload restarts cleanly */}
          <div
            key={reloading ? `reload-${reloadKey}` : 'ready'}
            style={reloading ? reloadDurStyle : undefined}
            className={`relative h-full w-full ${reloading ? 'animate-fp-gun-reload' : ''}`}
          >
            {/* Dynamic Muzzle Flash Starburst */}
            {firing && (
              <div
                key={`muzzle-${fireCount}`}
                style={{
                  left: `${(muzzlePos.x / 520) * 100}%`,
                  top: `${(muzzlePos.y / 300) * 100}%`,
                  marginLeft: '-36px',
                  marginTop: '-36px',
                  filter: `drop-shadow(0 0 18px ${weapon.muzzleColor})`,
                }}
                className="animate-fp-muzzle absolute z-30 h-[72px] w-[72px]"
              >
                <svg viewBox="0 0 90 90" className="h-full w-full">
                  <path
                    d="M45 2 L53 31 L82 14 L59 41 L88 48 L57 54 L70 84 L45 60 L20 84 L32 54 L2 48 L30 41 L8 14 L37 31 Z"
                    fill={weapon.muzzleColor}
                    opacity="0.94"
                  />
                  <path
                    d="M45 18 L51 38 L70 28 L55 46 L72 52 L53 54 L59 72 L45 57 L31 72 L37 54 L18 52 L35 46 L20 28 L39 38 Z"
                    fill="#FFF7ED"
                  />
                  <circle cx="45" cy="45" r="10" fill="#FFFFFF" />
                </svg>
              </div>
            )}

            {/* Spinning Ejected Brass / Red Shell Casing */}
            {firing && (
              <span
                key={`shell-${fireCount}`}
                style={{
                  left: '64%',
                  top: '44%',
                  backgroundColor: weapon.shellColor,
                }}
                className="animate-shell-eject absolute z-20 block h-2 w-4 rounded-sm border border-black/40 shadow-[0_0_6px_rgba(245,185,66,0.5)]"
              />
            )}

            <svg
              viewBox="0 0 520 300"
              className="h-full w-full overflow-visible drop-shadow-[0_14px_24px_rgba(0,0,0,0.72)]"
              fill="none"
            >
              <defs>
                <linearGradient id="fpArmMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#E2E8F0" />
                  <stop offset="28%" stopColor="#94A3B8" />
                  <stop offset="56%" stopColor="#475569" />
                  <stop offset="82%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#0F172A" />
                </linearGradient>
                <linearGradient id="fpArmBlue" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="50%" stopColor="#0284C7" />
                  <stop offset="100%" stopColor="#0C4A6E" />
                </linearGradient>
                <linearGradient id="fpGlove" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="55%" stopColor="#181F2C" />
                  <stop offset="100%" stopColor="#090D14" />
                </linearGradient>
                <linearGradient id="fpGunTop" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#64748B" />
                  <stop offset="40%" stopColor={style.receiverTop} />
                  <stop offset="100%" stopColor={style.receiverSide} />
                </linearGradient>
                <linearGradient id="fpGunSide" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={style.receiverSide} />
                  <stop offset="100%" stopColor="#0A0E16" />
                </linearGradient>
                <linearGradient id="fpWood" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#B45309" />
                  <stop offset="50%" stopColor="#7C2D12" />
                  <stop offset="100%" stopColor="#451A03" />
                </linearGradient>
                <linearGradient id="fpHoloGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.28" />
                  <stop offset="50%" stopColor="#0EA5E9" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.24" />
                </linearGradient>
              </defs>

              {/* ====== LEFT ARM (Resting support arm — hidden while animating reload left hand) ====== */}
              {!reloading && (
                <g opacity="0.99">
                  {/* Metallic curved armored sleeve matching video look */}
                  <path
                    d="M118 296 C128 248 158 196 196 156 L228 168 C202 212 186 254 178 300 Z"
                    fill="url(#fpArmMetal)"
                    stroke="#0F172A"
                    strokeWidth="2"
                  />
                  {/* Sleek vertical specular highlight down armored forearm */}
                  <path
                    d="M138 292 C148 246 170 202 204 166"
                    stroke="#F8FAFC"
                    strokeOpacity="0.45"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  {/* Subtle amber/gold trim stripe along outer forearm */}
                  <path
                    d="M132 288 C142 246 164 206 194 172"
                    stroke="#F5B942"
                    strokeOpacity="0.65"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {/* Black ribbed wrist cuff */}
                  <path
                    d="M188 154 L232 170 L226 186 L181 170 Z"
                    fill="#111827"
                    stroke="#475569"
                    strokeWidth="1.2"
                  />
                  {/* Gloved left hand gripping the handguard underneath */}
                  <path
                    d="M196 144 C202 128 220 120 236 126 L246 148 L226 174 L190 162 Z"
                    fill="url(#fpGlove)"
                    stroke="#334155"
                    strokeWidth="1.2"
                  />
                  {/* Wrapped glove finger knuckles */}
                  <path
                    d="M206 138 C214 134 224 134 232 139 M204 147 C212 143 222 143 230 148"
                    stroke="#475569"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  {/* Thumb resting along side rail */}
                  <path
                    d="M198 142 C202 126 218 118 226 124 C228 130 220 138 212 144 Z"
                    fill="#263042"
                    stroke="#64748B"
                    strokeWidth="0.9"
                  />
                </g>
              )}

              {/* ====== DETACHABLE MAGAZINE (Drops & swaps during reload!) ====== */}
              <g
                style={reloading ? reloadDurStyle : undefined}
                className={reloading ? 'animate-fp-mag-reload' : ''}
              >
                {weapon.id === 'lmg' ? (
                  /* 100-round olive ammo box + brass belt */
                  <g>
                    <path
                      d="M258 178 L312 192 L302 268 L244 252 Z"
                      fill="#365314"
                      stroke="#84CC16"
                      strokeWidth="1.2"
                    />
                    <path d="M254 202 L306 216" stroke="#1A2E05" strokeWidth="3" />
                    <path d="M262 178 L272 152 M272 180 L282 155 M282 183 L292 158" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
                  </g>
                ) : weapon.id === 'pistol' ? (
                  <g>
                    <path
                      d="M292 180 L328 194 L344 268 L308 260 Z"
                      fill="#1E293B"
                      stroke="#64748B"
                      strokeWidth="1.1"
                    />
                    <rect x="308" y="250" width="32" height="8" rx="2" transform="rotate(14 308 250)" fill={style.magStripe} />
                  </g>
                ) : (
                  /* Curved tactical magazine with blue pull-tab (matching video!) */
                  <g>
                    <path
                      d="M248 164 L286 178 C294 208 308 232 326 254 L288 262 C268 238 254 206 248 164 Z"
                      fill={style.magColor}
                      stroke="#475569"
                      strokeWidth="1.4"
                    />
                    {/* Magazine grip ribs */}
                    <path
                      d="M258 192 L286 202 M266 214 L296 224 M276 234 L308 244"
                      stroke="#334155"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    {/* Signature blue tactical floorplate/pull-tab from video */}
                    <path
                      d="M286 258 L328 248 L332 260 L290 272 Z"
                      fill="#2563EB"
                      stroke="#93C5FD"
                      strokeWidth="1.1"
                    />
                  </g>
                )}
              </g>

              {/* ====== WEAPON BODY (Detailed 3/4 First-Person Angle) ====== */}
              {weapon.id === 'pistol' ? (
                <g>
                  {/* Sidearm barrel tip */}
                  <ellipse cx="174" cy="84" rx="7" ry="9" fill="#020617" stroke="#64748B" strokeWidth="2" />
                  {/* Heavy frame under slide */}
                  <path
                    d="M174 88 L378 148 L384 176 L178 112 Z"
                    fill="#111827"
                    stroke="#475569"
                    strokeWidth="1.4"
                  />
                  {/* Metallic chamfered slide (slides slightly back on fire) */}
                  <g
                    style={{
                      transform: firing ? 'translate3d(18px, 6px, 0)' : 'translate3d(0, 0, 0)',
                    }}
                    className="transition-transform duration-75"
                  >
                    <path
                      d="M168 74 L388 134 L382 158 L170 98 Z"
                      fill="url(#fpGunTop)"
                      stroke="#94A3B8"
                      strokeWidth="1.5"
                    />
                    {/* Ejection port cutout */}
                    <path d="M262 104 L302 115 L298 128 L258 117 Z" fill="#0F172A" stroke="#64748B" strokeWidth="1" />
                    {/* Slide rear serrations */}
                    {[0, 8, 16, 24].map((o) => (
                      <line key={o} x1={338 + o} y1={122 + o * 0.25} x2={334 + o} y2={140 + o * 0.25} stroke="#0F172A" strokeWidth="2.4" />
                    ))}
                    {/* Glowing tritium iron sights */}
                    <circle cx="192" cy="76" r="3.4" fill="#34D399" />
                    <circle cx="356" cy="118" r="3" fill="#FFD066" />
                    <circle cx="372" cy="123" r="3" fill="#FFD066" />
                  </g>
                </g>
              ) : (
                <g>
                  {/* Extended barrel / muzzle brake */}
                  <path
                    d={`M${muzzlePos.x} ${muzzlePos.y - 4} L${muzzlePos.x + style.barrelLen + 56} ${muzzlePos.y + 18 + style.barrelLen * 0.28} L${muzzlePos.x + style.barrelLen + 52} ${muzzlePos.y + 34 + style.barrelLen * 0.28} L${muzzlePos.x - 2} ${muzzlePos.y + 10} Z`}
                    fill={style.barrelColor}
                    stroke="#64748B"
                    strokeWidth="1.3"
                  />
                  {/* Muzzle bore shadow */}
                  <ellipse cx={muzzlePos.x} cy={muzzlePos.y + 2} rx="5.5" ry="7.5" fill="#020617" stroke="#94A3B8" strokeWidth="1.4" />

                  {/* Front sight post */}
                  <path
                    d={`M${muzzlePos.x + 28} ${muzzlePos.y + 4} L${muzzlePos.x + 36} ${muzzlePos.y - 12} L${muzzlePos.x + 42} ${muzzlePos.y + 8} Z`}
                    fill="#0F172A"
                    stroke="#64748B"
                    strokeWidth="1"
                  />

                  {/* Handguard / Forend (wood on AK-47 & shotgun, tactical rail on SMG/LMG/snipers) */}
                  <path
                    d="M174 84 L318 124 L306 168 L168 120 Z"
                    fill={weapon.id === 'rifle' || weapon.id === 'shotgun' ? 'url(#fpWood)' : style.handguardFill}
                    stroke={style.receiverEdge}
                    strokeWidth="1.4"
                  />
                  {/* Tactical handguard cooling slots / Picatinny side rail */}
                  <path
                    d="M192 104 L214 111 M226 114 L248 121 M260 124 L282 131"
                    stroke="#0A0E16"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M186 92 L298 125"
                    stroke={style.handguardAccent}
                    strokeOpacity="0.6"
                    strokeWidth="2.4"
                  />

                  {/* Shotgun red side-saddle 12ga shells visible on receiver */}
                  {weapon.id === 'shotgun' && (
                    <g>
                      {[0, 14, 28, 42].map((dx) => (
                        <g key={dx} transform={`translate(${dx}, ${dx * 0.3})`}>
                          <rect x="272" y="138" width="9" height="22" rx="2" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1" />
                          <rect x="272" y="155" width="9" height="6" rx="1" fill="#F5B942" />
                        </g>
                      ))}
                    </g>
                  )}

                  {/* Main Armored Receiver Body */}
                  <path
                    d="M276 110 L468 172 L456 238 L266 174 Z"
                    fill="url(#fpGunSide)"
                    stroke={style.receiverEdge}
                    strokeWidth="1.6"
                  />
                  {/* Top Beveled Receiver Plane */}
                  <path
                    d="M276 110 L328 96 L516 154 L468 172 Z"
                    fill="url(#fpGunTop)"
                    stroke="#94A3B8"
                    strokeWidth="1.3"
                  />

                  {/* Signature Picatinny top rail teeth extending from handguard to receiver */}
                  {Array.from({ length: 13 }).map((_, idx) => {
                    const t = idx / 12;
                    const x1 = 196 + t * 238;
                    const y1 = 80 + t * 72;
                    return (
                      <path
                        key={idx}
                        d={`M${x1} ${y1} L${x1 + 24} ${y1 - 8}`}
                        stroke="#1E293B"
                        strokeWidth="4.2"
                        strokeLinecap="square"
                      />
                    );
                  })}

                  {/* Ejection port + bolt carrier (flashes open when firing!) */}
                  <path
                    d="M322 140 L376 158 L372 178 L318 159 Z"
                    fill="#090C12"
                    stroke="#475569"
                    strokeWidth="1.2"
                  />
                  <path
                    d={firing ? 'M338 148 L374 160 L371 174 L335 162 Z' : 'M324 143 L360 155 L357 169 L321 157 Z'}
                    fill="#64748B"
                    stroke="#CBD5E1"
                    strokeWidth="0.9"
                  />

                  {/* Bolt handle knob for M24 / AWP */}
                  {(weapon.id === 'm24' || weapon.id === 'sniper') && (
                    <g>
                      <line x1="362" y1="158" x2="342" y2="178" stroke="#E2E8F0" strokeWidth="4" strokeLinecap="round" />
                      <circle cx="340" cy="180" r="6" fill="#F8FAFC" stroke="#334155" strokeWidth="1.5" />
                    </g>
                  )}

                  {/* Signature Blue / Gold side charging handle notch */}
                  <rect
                    x="306"
                    y="138"
                    width="12"
                    height="6"
                    rx="1.5"
                    transform="rotate(17 306 138)"
                    fill={weapon.accentColor}
                  />
                  {/* Screws & receiver rivets */}
                  <circle cx="300" cy="156" r="2.6" fill="#64748B" />
                  <circle cx="412" cy="196" r="2.6" fill="#64748B" />
                  <circle cx="436" cy="204" r="2.2" fill="#475569" />

                  {/* ====== MOUNTED HOLOGRAPHIC RED-DOT SIGHT (Matches video closely!) ====== */}
                  {style.sightType === 'holo' && (
                    <g>
                      {/* Optic base mount */}
                      <path
                        d="M312 104 L366 90 L422 110 L368 128 Z"
                        fill="#111827"
                        stroke="#64748B"
                        strokeWidth="1.4"
                      />
                      {/* Rear/outer protective hood arch */}
                      <path
                        d="M332 108 L336 62 C338 52 348 48 362 50 L402 64 C412 68 416 78 414 90 L410 118 Z"
                        fill="#1E293B"
                        stroke="#94A3B8"
                        strokeWidth="1.8"
                      />
                      {/* Glass sight window */}
                      <path
                        d="M342 102 L346 66 C348 59 354 57 362 59 L396 71 C402 74 404 80 403 87 L400 110 Z"
                        fill="url(#fpHoloGlass)"
                        stroke="#38BDF8"
                        strokeOpacity="0.45"
                        strokeWidth="1"
                      />
                      {/* Crisp holographic red-dot reticle */}
                      <circle cx="372" cy="84" r="10" stroke="#EF4444" strokeWidth="1.3" strokeOpacity="0.82" />
                      <circle cx="372" cy="84" r="2.8" fill="#FF3B30" />
                      <line x1="372" y1="69" x2="372" y2="75" stroke="#EF4444" strokeWidth="1.2" />
                      <line x1="372" y1="93" x2="372" y2="99" stroke="#EF4444" strokeWidth="1.2" />
                      <line x1="357" y1="84" x2="363" y2="84" stroke="#EF4444" strokeWidth="1.2" />
                      <line x1="381" y1="84" x2="387" y2="84" stroke="#EF4444" strokeWidth="1.2" />

                      {/* Live micro frame readout: LOW AMMO / RELOAD (exact video touch!) */}
                      {(isLowAmmo || isEmpty || reloading) && (
                        <g>
                          <rect x="348" y="106" width="52" height="12" rx="2" fill="#090C12" fillOpacity="0.9" />
                          <text
                            x="374"
                            y="115"
                            textAnchor="middle"
                            fontSize="7.4"
                            fontWeight="800"
                            letterSpacing="0.6"
                            fill={reloading ? '#38BDF8' : isEmpty ? '#EF4444' : '#FACC15'}
                            style={{ fontFamily: 'ui-monospace, monospace' }}
                          >
                            {reloading ? 'RELOAD' : isEmpty ? 'EMPTY' : 'LOW AMMO'}
                          </text>
                        </g>
                      )}
                    </g>
                  )}

                  {/* Mounted tactical scope tube for M24 / AWP */}
                  {style.sightType === 'scope' && (
                    <g>
                      <rect x="318" y="92" width="12" height="20" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
                      <rect x="374" y="108" width="12" height="20" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
                      <path
                        d="M276 58 L412 100 L402 126 L268 82 Z"
                        fill="#0F172A"
                        stroke="#475569"
                        strokeWidth="1.6"
                      />
                      <ellipse cx="407" cy="113" rx="11" ry="15" transform="rotate(17 407 113)" fill="#0284C7" fillOpacity="0.48" stroke="#7DD3FC" strokeWidth="1.6" />
                      <ellipse cx="272" cy="70" rx="10" ry="14" transform="rotate(17 272 70)" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.4" />
                    </g>
                  )}
                </g>
              )}

              {/* ====== RIGHT FIRING HAND & WRIST (Holding pistol grip in bottom-right) ====== */}
              <g>
                <path
                  d="M412 204 C432 206 456 218 472 246 L508 300 L402 300 C398 272 394 236 412 204 Z"
                  fill="url(#fpGlove)"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                {/* Knuckle armor plates */}
                <path
                  d="M422 222 L456 238 M420 242 L462 260"
                  stroke="#64748B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                {/* Index finger curving into trigger */}
                <path
                  d="M402 204 C384 198 370 198 362 204 C358 208 364 216 376 218 L404 222 Z"
                  fill="#1F2937"
                  stroke="#475569"
                  strokeWidth="1.2"
                />
                {/* Right cuff trim */}
                <path d="M446 286 L504 270 L516 298 L452 300 Z" fill="url(#fpArmMetal)" stroke="#0F172A" strokeWidth="1.4" />
              </g>

              {/* ====== ANIMATED LEFT RELOAD HAND (Swings in during reload to swap mag & rack bolt!) ====== */}
              {reloading && (
                <g
                  style={reloadDurStyle}
                  className="animate-fp-left-hand-reload"
                >
                  {/* Left metallic armored forearm coming from bottom-left */}
                  <path
                    d="M126 312 L222 184 L264 212 L182 324 Z"
                    fill="url(#fpArmMetal)"
                    stroke="#0F172A"
                    strokeWidth="2"
                  />
                  <path
                    d="M148 304 L232 194"
                    stroke="#F8FAFC"
                    strokeOpacity="0.45"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  {/* Blue tactical wrist band */}
                  <path
                    d="M214 182 L262 214 L250 230 L202 198 Z"
                    fill="url(#fpArmBlue)"
                    stroke="#0C4A6E"
                    strokeWidth="1.4"
                  />
                  {/* Left tactical glove gripping mag/charging handle */}
                  <path
                    d="M222 174 C232 152 256 146 276 160 L292 188 L266 216 L220 190 Z"
                    fill="url(#fpGlove)"
                    stroke="#64748B"
                    strokeWidth="1.4"
                  />
                  {/* Fresh blue-tab magazine highlight tip held by reload hand */}
                  <rect
                    x="252"
                    y="156"
                    width="18"
                    height="9"
                    rx="2"
                    transform="rotate(-18 252 156)"
                    fill="#38BDF8"
                    stroke="#BAE6FD"
                    strokeWidth="1"
                  />
                  <path
                    d="M240 166 L264 176 M236 178 L260 188"
                    stroke="#475569"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
