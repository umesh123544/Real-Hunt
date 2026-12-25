import { useMemo } from 'react';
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

/**
 * Photorealistic CS-style first-person weapon & stitched tactical glove viewmodel.
 * Built around the 4 user reference images:
 *  - Pistol (M9): true two-handed rear 3/4 view with matte worn slide, white-dot rear notch
 *    sight, stitched black leather tactical gloves & peeking thumbs/fingers.
 *  - SMG (MP5/UMP): diagonal polymer receiver with vertical foregrip, perforated shroud,
 *    rear iron sight & straight mag pulled straight out by bare-wrist leather reload glove.
 *  - AK-47 (rifle): stamped riveted steel dust cover, rear leaf sight, real wood-grain
 *    handguard, gas tube, front sight ears & curved ribbed magazine.
 *  - M24/AWP (scoped): olive-drab/gunmetal tactical body + oversized cylindrical ACOG/sniper
 *    optic tube with recessed coated glass lens & adjustment turrets.
 *  - M249 (lmg) & M870 (shotgun): belt-fed box ammo / red 12ga side-saddle shells.
 *  - Firing: volumetric golden-orange muzzle fireball, smoke plume, hot embers & real
 *    amber dynamic rim-light reflection washing across the entire weapon & gloved hands.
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
}: FirstPersonGunHandProps) {
  const lowAmmoThreshold = Math.max(2, Math.ceil(weapon.magSize * 0.25));
  const isLowAmmo = !reloading && ammo > 0 && ammo <= lowAmmoThreshold;
  const isEmpty = !reloading && ammo <= 0;

  // Natural smooth aim parallax sway
  const swayX = useMemo(() => (aimXPct - 50) * 0.34, [aimXPct]);
  const swayY = useMemo(() => (aimYPct - 50) * 0.18, [aimYPct]);

  // Recoil kickback
  const recoilTx = firing ? Math.min(22, weapon.recoilKickPx * 0.54) : 0;
  const recoilTy = firing ? Math.min(18, weapon.recoilKickPx * 0.44) : 0;
  const recoilRot = firing ? Math.min(6.8, weapon.recoilRotDeg * 0.54) : 0;
  const recoilScale = firing ? 1.035 : 1;

  // Muzzle tip coordinates inside the 560x320 viewBox
  const muzzlePos = useMemo(() => {
    switch (weapon.id) {
      case 'pistol':
        return { x: 248, y: 120 };
      case 'smg':
        return { x: 162, y: 74 };
      case 'rifle':
        return { x: 118, y: 72 };
      case 'lmg':
        return { x: 112, y: 76 };
      case 'shotgun':
        return { x: 108, y: 80 };
      case 'm24':
      case 'sniper':
        return { x: 102, y: 92 };
    }
  }, [weapon.id]);

  // Stance anchor: pistol sits slightly more centered like Image 3; rifles sit bottom-right like Images 1, 2, 4
  const wrapperClass =
    weapon.id === 'pistol'
      ? 'pointer-events-none fixed bottom-0 right-[8%] z-[22] h-[185px] w-[300px] overflow-visible select-none sm:right-[10%] sm:h-[245px] sm:w-[395px] md:h-[280px] md:w-[450px]'
      : 'pointer-events-none fixed bottom-0 right-0 z-[22] h-[190px] w-[320px] overflow-visible select-none sm:h-[255px] sm:w-[435px] md:h-[295px] md:w-[505px]';

  const reloadDurStyle = { animationDuration: `${weapon.reloadMs}ms` };

  // Dynamic fire illumination intensity matching Image 4
  const flashLightOpacity = firing
    ? weapon.id === 'sniper' || weapon.id === 'shotgun'
      ? 0.92
      : weapon.id === 'rifle' || weapon.id === 'lmg'
      ? 0.85
      : 0.65
    : 0;

  return (
    <div aria-hidden="true" className={wrapperClass}>
      <div
        style={{
          transform: `translate3d(${swayX + recoilTx}px, ${swayY + recoilTy}px, 0) rotate(${recoilRot}deg) scale(${recoilScale})`,
        }}
        className={`h-full w-full origin-[78%_92%] will-change-transform ${
          firing
            ? 'transition-transform duration-[48ms] ease-out'
            : 'transition-transform duration-150 ease-out'
        }`}
      >
        <div className={reloading ? 'h-full w-full' : 'animate-fp-breath h-full w-full'}>
          <div
            key={reloading ? `reload-${reloadKey}` : 'ready'}
            style={reloading ? reloadDurStyle : undefined}
            className={`relative h-full w-full ${reloading ? 'animate-fp-gun-reload' : ''}`}
          >
            {/* === VOLUMETRIC MUZZLE FIREBALL, SMOKE PLUME & HOT EMBERS (Image 4 style) === */}
            {firing && (
              <div
                key={`muzzle-${fireCount}`}
                style={{
                  left: `${(muzzlePos.x / 560) * 100}%`,
                  top: `${(muzzlePos.y / 320) * 100}%`,
                  marginLeft: '-70px',
                  marginTop: '-64px',
                }}
                className="animate-fp-muzzle pointer-events-none absolute z-30 h-[132px] w-[140px]"
              >
                <svg viewBox="0 0 160 150" className="h-full w-full overflow-visible">
                  <defs>
                    <radialGradient id="mfOuter" cx="55%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.98" />
                      <stop offset="28%" stopColor="#FBBF24" stopOpacity="0.9" />
                      <stop offset="56%" stopColor="#EA580C" stopOpacity="0.62" />
                      <stop offset="82%" stopColor="#7C2D12" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#431407" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="mfSmoke" cx="42%" cy="52%" r="50%">
                      <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.48" />
                      <stop offset="55%" stopColor="#475569" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  {/* Soft trailing propellant smoke cloud */}
                  <ellipse cx="62" cy="76" rx="64" ry="42" fill="url(#mfSmoke)" />
                  <ellipse cx="44" cy="64" rx="46" ry="30" fill="url(#mfSmoke)" opacity="0.7" />
                  {/* Wide radial fireball aura */}
                  <circle cx="88" cy="74" r="56" fill="url(#mfOuter)" />
                  {/* Jagged high-pressure flame tongues */}
                  <path
                    d="M88 74 L74 12 L94 58 L138 30 L102 68 L156 72 L104 82 L134 118 L92 86 L72 138 L80 86 L18 82 L76 66 L36 34 Z"
                    fill={weapon.id === 'sniper' || weapon.id === 'm24' ? '#BAE6FD' : '#F59E0B'}
                    opacity="0.9"
                  />
                  <path
                    d="M88 74 L80 34 L94 64 L122 50 L98 72 L132 76 L96 80 L114 102 L90 82 L80 112 L84 80 L44 76 L80 68 L58 50 Z"
                    fill="#FFFBEB"
                  />
                  <circle cx="88" cy="74" r="13" fill="#FFFFFF" />
                  {/* Flying incandescent powder embers */}
                  <circle cx="38" cy="48" r="2.2" fill="#FDE68A" />
                  <circle cx="24" cy="94" r="1.8" fill="#FB923C" />
                  <circle cx="128" cy="36" r="1.7" fill="#FEF08A" />
                  <circle cx="52" cy="116" r="1.6" fill="#F97316" />
                  <rect x="64" y="102" width="4" height="2" rx="1" transform="rotate(34 64 102)" fill="#1F2937" opacity="0.75" />
                </svg>
              </div>
            )}

            {/* === SPINNING EJECTED BRASS / RED SHOTGUN SHELL CASING === */}
            {firing && weapon.id !== 'pistol' && (
              <span
                key={`shell-${fireCount}`}
                style={{
                  left: '64%',
                  top: '44%',
                  backgroundColor: weapon.shellColor,
                }}
                className="animate-shell-eject absolute z-20 block h-2 w-4 rounded-[2px] border border-black/50 shadow-[0_0_8px_rgba(245,185,66,0.65)]"
              />
            )}

            <svg
              viewBox="0 0 560 320"
              className="h-full w-full overflow-visible drop-shadow-[0_18px_28px_rgba(0,0,0,0.82)]"
              fill="none"
            >
              <defs>
                {/* Procedural micro-grain metallic & leather wear texture */}
                <filter id="fpMetalTex" x="0%" y="0%" width="100%" height="100%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" seed="11" result="noise" />
                  <feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.52  0 0 0 0 0.56  0 0 0 0.16 0" in="noise" result="tinted" />
                  <feComposite operator="atop" in="tinted" in2="SourceGraphic" />
                </filter>

                <filter id="fpLeatherTex" x="0%" y="0%" width="100%" height="100%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="4" result="lnoise" />
                  <feColorMatrix type="matrix" values="0 0 0 0 0.14  0 0 0 0 0.14  0 0 0 0 0.15  0 0 0 0.24 0" in="lnoise" result="ltint" />
                  <feComposite operator="atop" in="ltint" in2="SourceGraphic" />
                </filter>

                {/* Weathered parkerized gunmetal */}
                <linearGradient id="fpSteelTop" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#858E9A" />
                  <stop offset="28%" stopColor="#4A515C" />
                  <stop offset="62%" stopColor="#262B34" />
                  <stop offset="100%" stopColor="#14181F" />
                </linearGradient>
                <linearGradient id="fpSteelDark" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#353B45" />
                  <stop offset="42%" stopColor="#1B1F26" />
                  <stop offset="100%" stopColor="#090B0E" />
                </linearGradient>
                <linearGradient id="fpSteelEdge" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.65" />
                  <stop offset="50%" stopColor="#94A3B8" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#475569" stopOpacity="0.08" />
                </linearGradient>

                {/* Olive-drab polymer stock (Image 1 AUG / scoped rifle look) */}
                <linearGradient id="fpOliveStock" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#6D6B4F" />
                  <stop offset="45%" stopColor="#4C4B34" />
                  <stop offset="85%" stopColor="#2D2E1E" />
                  <stop offset="100%" stopColor="#1A1B11" />
                </linearGradient>

                {/* Realistic varnished AK / M870 laminated walnut wood grain */}
                <linearGradient id="fpWoodMain" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#C97034" />
                  <stop offset="32%" stopColor="#9C471E" />
                  <stop offset="68%" stopColor="#6A2B10" />
                  <stop offset="100%" stopColor="#3B1506" />
                </linearGradient>

                {/* Realistic warm skin wrist & finger tone (Images 2 & 3) */}
                <linearGradient id="fpSkin" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#E6B89A" />
                  <stop offset="52%" stopColor="#C99272" />
                  <stop offset="100%" stopColor="#9A664B" />
                </linearGradient>

                {/* Stitched black leather tactical glove (Images 2, 3, 4) */}
                <linearGradient id="fpLeather" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#44484E" />
                  <stop offset="28%" stopColor="#25282D" />
                  <stop offset="68%" stopColor="#15171A" />
                  <stop offset="100%" stopColor="#090A0C" />
                </linearGradient>

                {/* Camo/olive tactical glove for scoped rifle (Image 1) */}
                <linearGradient id="fpCamoGlove" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#9E916F" />
                  <stop offset="48%" stopColor="#6E6348" />
                  <stop offset="100%" stopColor="#3A3424" />
                </linearGradient>

                {/* Dynamic muzzle flash reflection wash across weapon (Image 4!) */}
                <linearGradient id="fpFlashWash" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
                  <stop offset="32%" stopColor="#F97316" stopOpacity="0.72" />
                  <stop offset="72%" stopColor="#B45309" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#7C2D12" stopOpacity="0" />
                </linearGradient>

                {/* Optic coated glass lens */}
                <radialGradient id="fpOpticLens" cx="42%" cy="38%" r="58%">
                  <stop offset="0%" stopColor="#1E293B" />
                  <stop offset="45%" stopColor="#0F172A" />
                  <stop offset="78%" stopColor="#3B2314" />
                  <stop offset="100%" stopColor="#020617" />
                </radialGradient>
              </defs>

              {/* Subtle low-ammo status pip near bottom-right when empty/low */}
              {(isLowAmmo || isEmpty || reloading) && (
                <g opacity="0.92">
                  <rect
                    x="412"
                    y="12"
                    width="82"
                    height="19"
                    rx="4"
                    fill="#090C12"
                    fillOpacity="0.86"
                    stroke={reloading ? '#38BDF8' : isEmpty ? '#EF4444' : '#FACC15'}
                    strokeWidth="1.2"
                  />
                  <text
                    x="453"
                    y="25"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    letterSpacing="0.8"
                    fill={reloading ? '#7DD3FC' : isEmpty ? '#FCA5A5' : '#FDE047'}
                    style={{ fontFamily: 'ui-monospace, monospace' }}
                  >
                    {reloading ? 'RELOAD' : isEmpty ? 'EMPTY' : 'LOW AMMO'}
                  </text>
                </g>
              )}

              {/* ======================================================================== */}
              {/* 1. PISTOL — CS:GO P250 TWO-HANDED REAR 3/4 VIEW (EXACT IMAGE 3 STANCE!) */}
              {/* ======================================================================== */}
              {weapon.id === 'pistol' && (
                <g>
                  {/* Rear support hand wrist & leather sleeve entering from bottom-left */}
                  <g filter="url(#fpLeatherTex)">
                    <path
                      d="M178 320 C196 270 220 228 242 204 L288 228 C268 266 254 294 246 320 Z"
                      fill="url(#fpLeather)"
                      stroke="#0A0B0D"
                      strokeWidth="2"
                    />
                    {/* Stitched seam creases across left glove wrist */}
                    <path d="M196 286 L246 302 M208 260 L258 278 M224 236 L272 254" stroke="#3F444C" strokeWidth="1.6" strokeLinecap="round" />
                  </g>

                  {/* Left thumb skin tip peeking beside frame */}
                  <path
                    d="M224 196 C230 180 246 174 256 184 L262 204 L234 214 Z"
                    fill="url(#fpSkin)"
                    stroke="#7C4F38"
                    strokeWidth="1.2"
                  />
                  {/* Nail specular highlight */}
                  <ellipse cx="238" cy="186" rx="4.5" ry="3.2" transform="rotate(-18 238 186)" fill="#F3D5C1" opacity="0.6" />

                  {/* Right strong-hand arm sleeve entering from bottom-right */}
                  <g filter="url(#fpLeatherTex)">
                    <path
                      d="M352 320 C346 270 330 228 310 198 L254 206 C268 248 278 286 284 320 Z"
                      fill="url(#fpLeather)"
                      stroke="#0A0B0D"
                      strokeWidth="2"
                    />
                  </g>

                  {/* Pistol detachable magazine (slides down cleanly during reload) */}
                  <g style={reloading ? reloadDurStyle : undefined} className={reloading ? 'animate-fp-mag-reload' : ''}>
                    <path
                      d="M262 214 L302 222 L292 292 L252 282 Z"
                      fill="#1B1F25"
                      stroke="#475569"
                      strokeWidth="1.2"
                    />
                    <rect x="252" y="276" width="40" height="8" rx="2" transform="rotate(14 252 276)" fill="#0F172A" stroke="#64748B" strokeWidth="1" />
                  </g>

                  {/* Pistol polymer lower frame & rail */}
                  <path
                    d="M236 128 L296 146 L306 184 L240 162 Z"
                    fill="#191C22"
                    stroke="#3B4252"
                    strokeWidth="1.4"
                    filter="url(#fpMetalTex)"
                  />

                  {/* Slide — snaps straight backward toward camera on fire! */}
                  <g
                    style={{
                      transform: firing ? 'translate3d(10px, 14px, 0) scale(1.04)' : 'translate3d(0, 0, 0)',
                    }}
                    className="transition-transform duration-[45ms] ease-out"
                  >
                    {/* Left beveled side of parkerized worn steel slide */}
                    <path
                      d="M232 108 L266 116 L264 156 L232 146 Z"
                      fill="url(#fpSteelDark)"
                      stroke="#64748B"
                      strokeWidth="1.4"
                      filter="url(#fpMetalTex)"
                    />
                    {/* Top flat chamfered slide plane angling forward */}
                    <path
                      d="M232 108 L280 100 L314 114 L266 126 Z"
                      fill="url(#fpSteelTop)"
                      stroke="#94A3B8"
                      strokeWidth="1.4"
                      filter="url(#fpMetalTex)"
                    />
                    {/* Rear slide backplate facing shooter (exact Image 3 silhouette!) */}
                    <path
                      d="M266 126 L314 114 L318 158 L264 166 Z"
                      fill="#232832"
                      stroke="#64748B"
                      strokeWidth="1.5"
                      filter="url(#fpMetalTex)"
                    />
                    {/* Rear serrations on left edge */}
                    {[0, 6, 12, 18].map((o) => (
                      <line key={o} x1={236 + o * 0.5} y1={115 + o * 0.2} x2={236 + o * 0.5} y2={140 + o * 0.2} stroke="#0B0D11" strokeWidth="2" />
                    ))}
                    {/* Striker backplate recess */}
                    <rect x="280" y="132" width="22" height="18" rx="2" fill="#12151B" stroke="#475569" strokeWidth="1" />
                    {/* Recessed rear iron notch sight + glowing crisp white/tritium dots */}
                    <path d="M270 118 L281 115 L283 122 L294 119 L294 112 L308 109 L310 120 L272 128 Z" fill="#11141A" stroke="#64748B" strokeWidth="1" />
                    <circle cx="277" cy="121" r="2.2" fill="#E2E8F0" />
                    <circle cx="301" cy="115" r="2.2" fill="#E2E8F0" />
                    <circle cx="288" cy="111" r="2.2" fill="#34D399" />

                    {/* Worn metal edge highlights */}
                    <path d="M234 109 L279 101" stroke="#E2E8F0" strokeOpacity="0.45" strokeWidth="1.3" />
                    <path d="M266 127 L313 115" stroke="#E2E8F0" strokeOpacity="0.32" strokeWidth="1.2" />

                    {/* Dynamic amber muzzle-flash reflection on steel slide! */}
                    {firing && (
                      <path
                        d="M232 108 L280 100 L314 114 L318 158 L264 166 L232 146 Z"
                        fill="url(#fpFlashWash)"
                        opacity={flashLightOpacity * 0.65}
                      />
                    )}
                  </g>

                  {/* Left gloved fingers wrapped OVER right grip (exact Image 3 layered leather!) */}
                  <g filter="url(#fpLeatherTex)">
                    {/* Knuckle guard plate */}
                    <path
                      d="M214 218 C222 192 246 184 270 198 L284 226 C268 258 242 268 214 246 Z"
                      fill="url(#fpLeather)"
                      stroke="#475569"
                      strokeWidth="1.3"
                    />
                    {/* Articulated stitched finger ridges */}
                    <path d="M226 210 C240 202 256 202 272 212" stroke="#525866" strokeWidth="2.1" strokeLinecap="round" />
                    <path d="M222 226 C236 218 254 218 270 228" stroke="#090B0E" strokeWidth="2.4" strokeLinecap="round" />
                    <path d="M226 240 C240 234 256 234 268 242" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
                    {/* Right thumb leather-wrapped cuff resting against lower rear */}
                    <path
                      d="M286 204 C308 190 330 200 342 228 L354 320 L276 320 C272 278 274 234 286 204 Z"
                      fill="url(#fpLeather)"
                      stroke="#3F444C"
                      strokeWidth="1.5"
                    />
                    <path d="M298 228 L334 238 M296 254 L340 264 M294 282 L346 292" stroke="#090A0C" strokeWidth="2.2" strokeLinecap="round" />
                    <path d="M300 226 L332 234 M298 252 L338 260" stroke="#64748B" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
                  </g>
                </g>
              )}

              {/* ======================================================================== */}
              {/* 2. SMG (MP5/UMP) — CS 1.6 TACTICAL FOREGRIP + MID-RELOAD STYLE (IMAGE 2!) */}
              {/* ======================================================================== */}
              {weapon.id === 'smg' && (
                <g>
                  {/* Support arm with BARE SKIN WRIST + BLACK LEATHER FINGERLESS GLOVE when resting */}
                  {!reloading && (
                    <g>
                      <path
                        d="M150 320 C166 266 196 218 226 178 L254 196 C234 238 218 278 206 320 Z"
                        fill="url(#fpSkin)"
                        stroke="#7C4F38"
                        strokeWidth="1.6"
                      />
                      {/* Wrist tendon shading */}
                      <path d="M174 308 C188 264 210 224 236 190" stroke="#F3D5C1" strokeOpacity="0.38" strokeWidth="5" strokeLinecap="round" />
                      {/* Black stitched glove cuff */}
                      <path d="M214 176 L262 204 L250 224 L202 196 Z" fill="#181B20" stroke="#4B5563" strokeWidth="1.4" />
                      <path
                        d="M218 164 C228 144 248 142 262 154 L274 178 L250 206 L212 184 Z"
                        fill="url(#fpLeather)"
                        stroke="#4B5563"
                        strokeWidth="1.3"
                        filter="url(#fpLeatherTex)"
                      />
                      <path d="M230 158 C240 154 250 156 258 164 M226 170 C236 166 246 168 254 176" stroke="#64748B" strokeWidth="1.6" strokeLinecap="round" />
                    </g>
                  )}

                  {/* Vertical ribbed foregrip (exact Image 2 feature!) */}
                  <path d="M226 122 L248 128 L230 184 L206 176 Z" fill="#16191F" stroke="#475569" strokeWidth="1.3" filter="url(#fpMetalTex)" />
                  {[0, 9, 18, 27, 36].map((o) => (
                    <line key={o} x1={222 - o * 0.3} y1={132 + o} x2={242 - o * 0.3} y2={138 + o} stroke="#07090C" strokeWidth="2.8" />
                  ))}

                  {/* Straight tactical SMG magazine (Image 2 straight mag!) */}
                  <g style={reloading ? reloadDurStyle : undefined} className={reloading ? 'animate-fp-mag-reload' : ''}>
                    <path d="M268 156 L306 170 L282 268 L244 256 Z" fill="#1C2026" stroke="#4B5563" strokeWidth="1.5" filter="url(#fpMetalTex)" />
                    <path d="M276 172 L258 248 M288 176 L270 252" stroke="#090B0E" strokeWidth="2.5" />
                    <path d="M244 252 L284 264 L281 274 L241 262 Z" fill="#334155" stroke="#64748B" strokeWidth="1" />
                  </g>

                  {/* Barrel tip & suppressor thread */}
                  <path d="M162 72 L202 84 L196 98 L156 86 Z" fill="#232832" stroke="#64748B" strokeWidth="1.4" />
                  <ellipse cx="159" cy="79" rx="4.5" ry="6.5" fill="#030508" stroke="#94A3B8" strokeWidth="1.3" />

                  {/* Front sight hood */}
                  <path d="M194 74 L204 54 L216 58 L210 80 Z" fill="#181C22" stroke="#64748B" strokeWidth="1.3" />

                  {/* Polymer upper & perforated cooling slots (exact Image 2 detail!) */}
                  <path
                    d="M198 76 L456 160 L444 224 L186 128 Z"
                    fill="url(#fpSteelDark)"
                    stroke="#64748B"
                    strokeWidth="1.6"
                    filter="url(#fpMetalTex)"
                  />
                  {/* Beveled top receiver plane */}
                  <path
                    d="M198 76 L236 66 L502 150 L456 160 Z"
                    fill="url(#fpSteelTop)"
                    stroke="#94A3B8"
                    strokeWidth="1.3"
                    filter="url(#fpMetalTex)"
                  />
                  {/* Perforated cooling vents */}
                  {[0, 22, 44].map((dx) => (
                    <rect
                      key={dx}
                      x={216 + dx}
                      y={96 + dx * 0.34}
                      width="14"
                      height="6"
                      rx="2"
                      transform={`rotate(18 ${216 + dx} ${96 + dx * 0.34})`}
                      fill="#07090C"
                      stroke="#475569"
                      strokeWidth="0.9"
                    />
                  ))}
                  {/* Full Picatinny top rail teeth */}
                  {Array.from({ length: 14 }).map((_, i) => {
                    const t = i / 13;
                    return (
                      <path
                        key={i}
                        d={`M${218 + t * 226} ${76 + t * 72} L${240 + t * 226} ${70 + t * 72}`}
                        stroke="#11151B"
                        strokeWidth="4.4"
                      />
                    );
                  })}
                  {/* Recessed ejection port + bolt carrier */}
                  <path d="M312 132 L364 148 L360 170 L308 152 Z" fill="#090C11" stroke="#525866" strokeWidth="1.2" />
                  <path d={firing ? 'M328 139 L362 150 L359 166 L325 155 Z' : 'M314 135 L348 146 L345 162 L311 151 Z'} fill="#64748B" stroke="#CBD5E1" strokeWidth="0.9" />
                  {/* Heavy rear iron sight drum */}
                  <path d="M402 128 L442 140 L432 162 L392 148 Z" fill="#1E232B" stroke="#94A3B8" strokeWidth="1.4" />
                  <circle cx="424" cy="144" r="5" fill="#07090C" stroke="#94A3B8" strokeWidth="1.2" />

                  {/* Dynamic muzzle flash reflection on SMG */}
                  {firing && (
                    <path
                      d="M198 76 L236 66 L502 150 L456 160 L444 224 L186 128 Z"
                      fill="url(#fpFlashWash)"
                      opacity={flashLightOpacity * 0.52}
                    />
                  )}
                </g>
              )}

              {/* ======================================================================== */}
              {/* 3. AK-47 ASSAULT RIFLE — CS2 WOOD + STAMPED STEEL FIRE GLOW (IMAGE 4!)   */}
              {/* ======================================================================== */}
              {weapon.id === 'rifle' && (
                <g>
                  {/* Support arm gripping wood handguard */}
                  {!reloading && (
                    <g>
                      <path
                        d="M142 320 C162 258 192 206 226 164 L264 184 C236 228 214 274 200 320 Z"
                        fill="url(#fpLeather)"
                        stroke="#090B0E"
                        strokeWidth="2"
                        filter="url(#fpLeatherTex)"
                      />
                      <path
                        d="M206 146 C214 128 238 122 256 134 L266 162 L236 188 L198 166 Z"
                        fill="url(#fpLeather)"
                        stroke="#4B5563"
                        strokeWidth="1.4"
                        filter="url(#fpLeatherTex)"
                      />
                      <path d="M218 142 C230 136 244 138 254 146 M214 154 C228 148 242 150 252 158" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
                    </g>
                  )}

                  {/* Iconic curved ribbed AK-47 magazine */}
                  <g style={reloading ? reloadDurStyle : undefined} className={reloading ? 'animate-fp-mag-reload' : ''}>
                    <path
                      d="M254 152 L294 166 C304 202 324 236 346 266 L302 276 C278 242 260 202 254 152 Z"
                      fill="#1B1F25"
                      stroke="#525866"
                      strokeWidth="1.5"
                      filter="url(#fpMetalTex)"
                    />
                    <path d="M266 182 L296 192 M276 208 L308 220 M288 236 L322 248" stroke="#090B0E" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M298 268 L348 256 L352 268 L302 282 Z" fill="#3F444C" stroke="#94A3B8" strokeWidth="1" />
                  </g>

                  {/* Slant muzzle brake + chrome barrel */}
                  <path d="M114 70 L182 90 L176 106 L108 84 Z" fill="#2A3038" stroke="#94A3B8" strokeWidth="1.3" />
                  <ellipse cx="111" cy="77" rx="5" ry="7" fill="#05070A" stroke="#CBD5E1" strokeWidth="1.4" />
                  {/* Iconic AK front sight ears & glowing orange muzzle highlight */}
                  <path d="M140 76 L148 44 L162 48 L158 82 Z" fill="#1D2229" stroke="#94A3B8" strokeWidth="1.4" />
                  <rect x="149" y="54" width="3.5" height="22" fill="#0B0D10" />
                  {/* Upper gas tube */}
                  <path d="M174 72 L276 104 L270 120 L168 88 Z" fill="#2E343D" stroke="#64748B" strokeWidth="1.2" />

                  {/* Laminated Walnut WOOD HANDGUARD with warm grain striations (Image 4!) */}
                  <path
                    d="M176 88 L302 128 L290 172 L166 124 Z"
                    fill="url(#fpWoodMain)"
                    stroke="#3B1506"
                    strokeWidth="1.6"
                  />
                  {/* Wood grain curves */}
                  <path
                    d="M182 100 C216 112 250 122 292 138 M178 112 C214 126 248 136 288 152 M176 120 C212 136 246 146 284 162"
                    stroke="#451A03"
                    strokeOpacity="0.52"
                    strokeWidth="2.1"
                    fill="none"
                  />
                  {/* Handguard ferrule cooling slots */}
                  <path d="M210 108 L228 114 M242 118 L260 124" stroke="#240D04" strokeWidth="5" strokeLinecap="round" />

                  {/* Main stamped steel receiver & lower edge rivets */}
                  <path
                    d="M276 116 L496 186 L484 248 L266 174 Z"
                    fill="url(#fpSteelDark)"
                    stroke="#64748B"
                    strokeWidth="1.6"
                    filter="url(#fpMetalTex)"
                  />
                  {/* Iconic ribbed stamped steel dust cover curving toward camera */}
                  <path
                    d="M282 114 L328 100 L534 164 L496 186 Z"
                    fill="url(#fpSteelTop)"
                    stroke="#94A3B8"
                    strokeWidth="1.5"
                    filter="url(#fpMetalTex)"
                  />
                  {/* Dust cover stiffening ribs */}
                  <path d="M312 112 L506 174 M324 106 L518 168" stroke="#11151B" strokeOpacity="0.65" strokeWidth="2.6" />
                  {/* Receiver rivets */}
                  {[296, 314, 412, 434, 466].map((rx, idx) => (
                    <circle key={rx} cx={rx} cy={156 + idx * 14} r="2.6" fill="#94A3B8" stroke="#11151B" strokeWidth="0.9" />
                  ))}
                  {/* Tangent rear leaf sight block */}
                  <path d="M284 108 L322 96 L342 104 L302 118 Z" fill="#181C22" stroke="#94A3B8" strokeWidth="1.3" />
                  <path d="M300 104 L328 96" stroke="#CBD5E1" strokeWidth="1.6" />
                  {/* Bolt carrier & curved charging handle */}
                  <path
                    d={firing ? 'M348 152 L392 166 L389 182 L345 168 Z' : 'M332 146 L376 160 L373 176 L329 162 Z'}
                    fill="#94A3B8"
                    stroke="#1E293B"
                    strokeWidth="1.2"
                  />
                  <path d={firing ? 'M356 160 L342 166' : 'M340 154 L326 160'} stroke="#E2E8F0" strokeWidth="5" strokeLinecap="round" />

                  {/* Signature golden-orange dynamic muzzle flash illumination washing AK-47 (Image 4!) */}
                  {firing && (
                    <g opacity={flashLightOpacity}>
                      <path
                        d="M140 76 L148 44 L162 48 L158 82 Z"
                        fill="url(#fpFlashWash)"
                      />
                      <path
                        d="M176 88 L302 128 L290 172 L166 124 Z"
                        fill="url(#fpFlashWash)"
                        opacity="0.72"
                      />
                      <path
                        d="M282 114 L328 100 L534 164 L496 186 L484 248 L266 174 Z"
                        fill="url(#fpFlashWash)"
                        opacity="0.62"
                      />
                    </g>
                  )}
                </g>
              )}

              {/* ======================================================================== */}
              {/* 4. M249 LMG — BELT-FED HEAVY BOX + BRASS CARTRIDGE LINKS                 */}
              {/* ======================================================================== */}
              {weapon.id === 'lmg' && (
                <g>
                  {!reloading && (
                    <path
                      d="M148 320 C168 258 198 206 232 168 L268 186 C238 228 216 274 202 320 Z"
                      fill="url(#fpLeather)"
                      stroke="#090B0E"
                      strokeWidth="2"
                      filter="url(#fpLeatherTex)"
                    />
                  )}
                  {/* 100-round olive ammo box + gleaming brass belt */}
                  <g style={reloading ? reloadDurStyle : undefined} className={reloading ? 'animate-fp-mag-reload' : ''}>
                    <path d="M254 176 L320 196 L306 278 L238 258 Z" fill="#365314" stroke="#84CC16" strokeWidth="1.4" filter="url(#fpMetalTex)" />
                    <path d="M248 206 L312 226" stroke="#1A2E05" strokeWidth="3.5" />
                    {[0, 12, 24, 36].map((o) => (
                      <g key={o}>
                        <path d={`M${262 + o} ${176 + o * 0.25} L${272 + o} ${142 + o * 0.25}`} stroke="#FACC15" strokeWidth="5.2" strokeLinecap="round" />
                        <path d={`M${260 + o} ${160 + o * 0.25} L${272 + o} ${163 + o * 0.25}`} stroke="#B45309" strokeWidth="2.4" />
                      </g>
                    ))}
                  </g>
                  {/* Heavy fluted barrel + perforated shroud */}
                  <path d="M108 72 L222 108 L216 124 L102 88 Z" fill="#2A3038" stroke="#64748B" strokeWidth="1.4" />
                  <path d="M174 86 L314 130 L302 174 L166 124 Z" fill="url(#fpSteelDark)" stroke="#64748B" strokeWidth="1.5" filter="url(#fpMetalTex)" />
                  {[0, 22, 44, 66].map((dx) => (
                    <circle key={dx} cx={196 + dx} cy={112 + dx * 0.34} r="5.5" fill="#07090C" stroke="#475569" strokeWidth="1" />
                  ))}
                  {/* Main hinged top-feed cover & Picatinny rail */}
                  <path d="M276 112 L506 184 L492 248 L266 174 Z" fill="url(#fpSteelDark)" stroke="#94A3B8" strokeWidth="1.6" filter="url(#fpMetalTex)" />
                  <path d="M276 112 L334 94 L544 162 L506 184 Z" fill="url(#fpSteelTop)" stroke="#CBD5E1" strokeWidth="1.5" filter="url(#fpMetalTex)" />
                  {Array.from({ length: 12 }).map((_, i) => {
                    const t = i / 11;
                    return <path key={i} d={`M${302 + t * 184} ${108 + t * 58} L${326 + t * 184} ${100 + t * 58}`} stroke="#11151B" strokeWidth="4.6" />;
                  })}
                  {firing && (
                    <path d="M174 86 L334 94 L544 162 L492 248 L166 124 Z" fill="url(#fpFlashWash)" opacity={flashLightOpacity * 0.56} />
                  )}
                </g>
              )}

              {/* ======================================================================== */}
              {/* 5. M870 SHOTGUN — PUMP WOOD FOREND + RED 12GA SIDE-SADDLE SHELLS         */}
              {/* ======================================================================== */}
              {weapon.id === 'shotgun' && (
                <g>
                  {!reloading && (
                    <path
                      d="M142 320 C162 260 192 210 226 170 L262 190 C236 232 214 276 198 320 Z"
                      fill="url(#fpLeather)"
                      stroke="#090B0E"
                      strokeWidth="2"
                      filter="url(#fpLeatherTex)"
                    />
                  )}
                  {/* Twin barrel + magazine tube */}
                  <path d="M104 74 L286 130 L282 146 L100 90 Z" fill="#2A3038" stroke="#94A3B8" strokeWidth="1.5" />
                  <path d="M114 94 L274 146 L270 160 L110 108 Z" fill="#181C22" stroke="#64748B" strokeWidth="1.2" />
                  {/* Ribbed walnut pump forend */}
                  <path d="M168 96 L284 134 L272 174 L158 132 Z" fill="url(#fpWoodMain)" stroke="#3B1506" strokeWidth="1.6" />
                  {[0, 14, 28, 42, 56, 70].map((o) => (
                    <line key={o} x1={174 + o} y1={104 + o * 0.34} x2={166 + o} y2={136 + o * 0.34} stroke="#3B1506" strokeWidth="2.8" />
                  ))}
                  {/* Receiver + 4 high-detail 12-gauge red/brass shells on side-saddle */}
                  <path d="M272 120 L506 192 L494 252 L262 178 Z" fill="url(#fpSteelDark)" stroke="#94A3B8" strokeWidth="1.6" filter="url(#fpMetalTex)" />
                  <path d="M272 120 L328 104 L542 172 L506 192 Z" fill="url(#fpSteelTop)" stroke="#CBD5E1" strokeWidth="1.5" />
                  {[0, 16, 32, 48].map((dx) => (
                    <g key={dx} transform={`translate(${dx}, ${dx * 0.3})`}>
                      <rect x="292" y="152" width="11" height="26" rx="2" fill="#DC2626" stroke="#450A0A" strokeWidth="1.2" />
                      <rect x="292" y="171" width="11" height="7" rx="1" fill="#F5B942" stroke="#92400E" strokeWidth="0.9" />
                    </g>
                  ))}
                  {firing && (
                    <path d="M168 96 L328 104 L542 172 L494 252 L158 132 Z" fill="url(#fpFlashWash)" opacity={flashLightOpacity * 0.72} />
                  )}
                </g>
              )}

              {/* ======================================================================== */}
              {/* 6. M24 / AWP SCOPED RIFLE — OLIVE BULLPUP + MASSIVE ACOG OPTIC (IMAGE 1!)*/}
              {/* ======================================================================== */}
              {(weapon.id === 'm24' || weapon.id === 'sniper') && (
                <g>
                  {/* Olive/camo tactical glove gripping forend (Image 1!) */}
                  {!reloading && (
                    <g>
                      <path
                        d="M210 320 C216 276 232 234 252 204 L298 220 C282 258 272 292 268 320 Z"
                        fill="url(#fpCamoGlove)"
                        stroke="#252116"
                        strokeWidth="1.8"
                        filter="url(#fpLeatherTex)"
                      />
                      <path d="M226 244 L274 260 M220 272 L270 288" stroke="#3A3424" strokeWidth="2.4" strokeLinecap="round" />
                      <path d="M242 202 C252 184 274 178 292 190 L300 218 L266 230 Z" fill="url(#fpCamoGlove)" stroke="#4A4532" strokeWidth="1.3" />
                    </g>
                  )}

                  {/* Heavy fluted barrel + precision brake */}
                  <path d="M98 86 L236 130 L228 148 L92 104 Z" fill="#232830" stroke="#94A3B8" strokeWidth="1.4" />
                  <ellipse cx="95" cy="95" rx="6" ry="9" fill="#030508" stroke="#CBD5E1" strokeWidth="1.5" />

                  {/* Olive-drab / AWP green polymer chassis body (exact Image 1 palette!) */}
                  <path
                    d="M172 118 L528 232 L516 306 L164 176 Z"
                    fill={weapon.id === 'sniper' ? '#2F4838' : 'url(#fpOliveStock)'}
                    stroke="#1D2016"
                    strokeWidth="2"
                    filter="url(#fpMetalTex)"
                  />
                  {/* Upper anodized gunmetal rail chassis */}
                  <path
                    d="M180 110 L228 96 L552 202 L528 232 Z"
                    fill="url(#fpSteelTop)"
                    stroke="#94A3B8"
                    strokeWidth="1.4"
                  />
                  {Array.from({ length: 12 }).map((_, i) => {
                    const t = i / 11;
                    return <path key={i} d={`M${202 + t * 218} ${108 + t * 70} L${224 + t * 218} ${100 + t * 70}`} stroke="#0E1217" strokeWidth="4.4" />;
                  })}
                  {/* Precision bolt handle knob */}
                  <line x1="398" y1="204" x2="372" y2="230" stroke="#E2E8F0" strokeWidth="5" strokeLinecap="round" />
                  <circle cx="368" cy="234" r="7.5" fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.6" />

                  {/* Detachable steel sniper mag */}
                  <g style={reloading ? reloadDurStyle : undefined} className={reloading ? 'animate-fp-mag-reload' : ''}>
                    <path d="M294 218 L342 234 L330 296 L282 280 Z" fill="#181C22" stroke="#64748B" strokeWidth="1.4" />
                  </g>

                  {/* === MASSIVE PHOTOREALISTIC ACOG / SNIPER OPTIC TUBE (IMAGE 1 CENTERPIECE!) === */}
                  <g>
                    {/* Heavy machined mount clamps */}
                    <rect x="294" y="136" width="24" height="32" rx="2" fill="#181C22" stroke="#64748B" strokeWidth="1.3" />
                    <rect x="372" y="160" width="24" height="34" rx="2" fill="#181C22" stroke="#64748B" strokeWidth="1.3" />
                    {/* Tapered main optic body */}
                    <path
                      d="M254 88 L434 142 L416 202 L238 142 Z"
                      fill="url(#fpSteelDark)"
                      stroke="#64748B"
                      strokeWidth="1.8"
                      filter="url(#fpMetalTex)"
                    />
                    {/* Top amber/fiber-optic tube strip (exact Image 1 ACOG red-orange highlight!) */}
                    <path d="M286 90 L388 122 L384 130 L282 98 Z" fill="#C2410C" stroke="#FB923C" strokeWidth="1" />
                    {/* Windage / elevation anodized turrets */}
                    <rect x="328" y="102" width="26" height="16" rx="4" transform="rotate(17 328 102)" fill="#2D333B" stroke="#94A3B8" strokeWidth="1.2" />
                    <rect x="396" y="134" width="16" height="22" rx="4" transform="rotate(17 396 134)" fill="#2D333B" stroke="#94A3B8" strokeWidth="1.2" />
                    {/* Huge recessed rear ocular bezel facing player (Image 1!) */}
                    <ellipse cx="426" cy="172" rx="28" ry="34" transform="rotate(17 426 172)" fill="#1C2026" stroke="#94A3B8" strokeWidth="2.2" />
                    <ellipse cx="429" cy="173" rx="21" ry="26" transform="rotate(17 429 173)" fill="url(#fpOpticLens)" stroke="#090B0E" strokeWidth="2" />
                    {/* Crisp lens reflection glint */}
                    <path d="M418 158 C426 150 438 154 442 164" stroke="#93C5FD" strokeOpacity="0.45" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                  </g>

                  {firing && (
                    <path d="M180 110 L228 96 L552 202 L516 306 L164 176 Z" fill="url(#fpFlashWash)" opacity={flashLightOpacity * 0.45} />
                  )}
                </g>
              )}

              {/* === RIGHT STRONG-HAND STITCHED BLACK LEATHER GLOVE (ALL LONG GUNS) === */}
              {weapon.id !== 'pistol' && (
                <g filter="url(#fpLeatherTex)">
                  <path
                    d="M446 218 C468 220 494 236 512 268 L544 320 L428 320 C422 286 424 246 446 218 Z"
                    fill="url(#fpLeather)"
                    stroke="#3F444C"
                    strokeWidth="1.6"
                  />
                  {/* Articulated knuckle armor creases */}
                  <path d="M454 242 L494 260 M450 264 L498 284" stroke="#090A0C" strokeWidth="2.8" strokeLinecap="round" />
                  <path d="M456 240 L492 256 M452 262 L496 280" stroke="#64748B" strokeOpacity="0.38" strokeWidth="1.3" strokeLinecap="round" />
                  {/* Trigger index finger */}
                  <path
                    d="M430 218 C406 210 390 212 380 220 C376 226 382 234 398 236 L432 240 Z"
                    fill="url(#fpLeather)"
                    stroke="#4B5563"
                    strokeWidth="1.3"
                  />
                </g>
              )}

              {/* === ANIMATED LEFT RELOAD HAND — BARE SKIN WRIST + LEATHER GLOVE (IMAGE 2!) === */}
              {reloading && (
                <g style={reloadDurStyle} className="animate-fp-left-hand-reload">
                  {/* Real-skin forearm wrist coming up underneath */}
                  <path
                    d="M118 324 L214 196 L258 224 L178 336 Z"
                    fill="url(#fpSkin)"
                    stroke="#7C4F38"
                    strokeWidth="1.8"
                  />
                  <path d="M142 314 L224 208" stroke="#F3D5C1" strokeOpacity="0.4" strokeWidth="5" strokeLinecap="round" />
                  {/* Stitched black fingerless tactical glove cuff */}
                  <path
                    d="M206 194 L256 226 L242 246 L192 214 Z"
                    fill="#16191F"
                    stroke="#4B5563"
                    strokeWidth="1.6"
                  />
                  <path d="M214 204 L246 224 M206 214 L238 234" stroke="#3F444C" strokeWidth="1.5" strokeDasharray="3 3" />
                  {/* Leather palm & wrapped fingers holding the fresh straight/curved magazine */}
                  <path
                    d="M216 184 C228 160 256 154 278 168 L294 200 L264 228 L212 200 Z"
                    fill="url(#fpLeather)"
                    stroke="#64748B"
                    strokeWidth="1.5"
                    filter="url(#fpLeatherTex)"
                  />
                  {/* Bare skin thumb tip peeking out over the glove */}
                  <path d="M242 162 C250 150 264 150 270 160 L262 174 L240 172 Z" fill="url(#fpSkin)" stroke="#7C4F38" strokeWidth="1.2" />
                  <path d="M234 176 L262 188 M230 190 L258 202" stroke="#525866" strokeWidth="2.2" strokeLinecap="round" />
                </g>
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
