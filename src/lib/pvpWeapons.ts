export type PvpWeaponId = 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'lmg' | 'sniper';

export interface PvpWeaponSpec {
  id: PvpWeaponId;
  name: string;
  shortName: string;
  category: string;
  caliber: string;
  price: number; // 0 = Free starter weapon
  fireModeLabel: string;
  magSize: number;
  reloadMs: number;
  fireIntervalMs: number;
  auto: boolean;
  damage: number;
  critDamage: number;
  pellets: number;
  spreadPx: number;
  recoilKickPx: number;
  recoilRotDeg: number;
  shakeIntensity: number;
  aimTolerancePx: number;
  holoLockPct: number;
  holoCritPct: number;
  tracerColor: string;
  tracerGlow: string;
  tracerWidthPx: number;
  muzzleColor: string;
  muzzleScale: number;
  shellColor: string;
  accentColor: string;
  statDamage: number; // 0-100 bar
  statFireRate: number; // 0-100 bar
  statAccuracy: number; // 0-100 bar
  statRange: number; // 0-100 bar
  description: string;
}

export const PVP_WEAPON_ORDER: PvpWeaponId[] = [
  'pistol',
  'smg',
  'shotgun',
  'rifle',
  'lmg',
  'sniper',
];

export const PVP_WEAPONS: Record<PvpWeaponId, PvpWeaponSpec> = {
  pistol: {
    id: 'pistol',
    name: 'M9 Tactical',
    shortName: 'M9 Pistol',
    category: 'Sidearm',
    caliber: '9×19mm',
    price: 0,
    fireModeLabel: 'Semi · Tap',
    magSize: 12,
    reloadMs: 1150,
    fireIntervalMs: 210,
    auto: false,
    damage: 14,
    critDamage: 24,
    pellets: 1,
    spreadPx: 6,
    recoilKickPx: 14,
    recoilRotDeg: 7,
    shakeIntensity: 3,
    aimTolerancePx: 48,
    holoLockPct: 14,
    holoCritPct: 6,
    tracerColor: '#FFE599',
    tracerGlow: '#F59E0B',
    tracerWidthPx: 2.5,
    muzzleColor: '#FFD166',
    muzzleScale: 0.9,
    shellColor: '#EAB308',
    accentColor: '#F5B942',
    statDamage: 46,
    statFireRate: 62,
    statAccuracy: 78,
    statRange: 60,
    description: 'Free starter sidearm. Fast tap shots and crisp slide snap.',
  },
  smg: {
    id: 'smg',
    name: 'MP5 Rapid',
    shortName: 'MP5 SMG',
    category: 'Submachine Gun',
    caliber: '9mm +P',
    price: 250,
    fireModeLabel: 'Auto · Hold',
    magSize: 28,
    reloadMs: 1450,
    fireIntervalMs: 92,
    auto: true,
    damage: 9,
    critDamage: 15,
    pellets: 1,
    spreadPx: 18,
    recoilKickPx: 11,
    recoilRotDeg: 4.5,
    shakeIntensity: 3,
    aimTolerancePx: 50,
    holoLockPct: 15,
    holoCritPct: 5,
    tracerColor: '#FEF08A',
    tracerGlow: '#FACC15',
    tracerWidthPx: 2,
    muzzleColor: '#FDE047',
    muzzleScale: 0.85,
    shellColor: '#FACC15',
    accentColor: '#60A5FA',
    statDamage: 38,
    statFireRate: 96,
    statAccuracy: 64,
    statRange: 52,
    description: 'Hold finger to spray ultra-rapid 9mm automatic bursts.',
  },
  shotgun: {
    id: 'shotgun',
    name: 'M870 Breacher',
    shortName: 'M870',
    category: 'Pump Shotgun',
    caliber: '12 Gauge',
    price: 400,
    fireModeLabel: 'Pump · Tap',
    magSize: 6,
    reloadMs: 2100,
    fireIntervalMs: 680,
    auto: false,
    damage: 29,
    critDamage: 42,
    pellets: 6,
    spreadPx: 46,
    recoilKickPx: 34,
    recoilRotDeg: 13,
    shakeIntensity: 10,
    aimTolerancePx: 66,
    holoLockPct: 19,
    holoCritPct: 8,
    tracerColor: '#FED7AA',
    tracerGlow: '#EF4444',
    tracerWidthPx: 2,
    muzzleColor: '#FDBA74',
    muzzleScale: 1.75,
    shellColor: '#DC2626',
    accentColor: '#EF4444',
    statDamage: 94,
    statFireRate: 30,
    statAccuracy: 44,
    statRange: 36,
    description: 'Heavy 12-gauge spread blast with real pump-action rack.',
  },
  rifle: {
    id: 'rifle',
    name: 'AK-47 Assault',
    shortName: 'AK-47',
    category: 'Assault Rifle',
    caliber: '7.62×39mm',
    price: 550,
    fireModeLabel: 'Auto · Hold',
    magSize: 30,
    reloadMs: 1850,
    fireIntervalMs: 135,
    auto: true,
    damage: 14,
    critDamage: 24,
    pellets: 1,
    spreadPx: 12,
    recoilKickPx: 20,
    recoilRotDeg: 6.5,
    shakeIntensity: 5.5,
    aimTolerancePx: 46,
    holoLockPct: 13,
    holoCritPct: 5.5,
    tracerColor: '#FFF3C4',
    tracerGlow: '#F97316',
    tracerWidthPx: 3.5,
    muzzleColor: '#FB923C',
    muzzleScale: 1.25,
    shellColor: '#D97706',
    accentColor: '#FB923C',
    statDamage: 74,
    statFireRate: 78,
    statAccuracy: 74,
    statRange: 80,
    description: 'Iconic 7.62mm rifle. Hold to fire ferocious full-auto bark.',
  },
  lmg: {
    id: 'lmg',
    name: 'M249 Machine Gun',
    shortName: 'M249 MG',
    category: 'Machine Gun',
    caliber: '5.56 Belt',
    price: 850,
    fireModeLabel: 'Auto · 100 Rnd',
    magSize: 100,
    reloadMs: 2650,
    fireIntervalMs: 105,
    auto: true,
    damage: 11,
    critDamage: 19,
    pellets: 1,
    spreadPx: 22,
    recoilKickPx: 24,
    recoilRotDeg: 7,
    shakeIntensity: 6.5,
    aimTolerancePx: 54,
    holoLockPct: 16,
    holoCritPct: 6,
    tracerColor: '#FDE68A',
    tracerGlow: '#EF4444',
    tracerWidthPx: 3.2,
    muzzleColor: '#FB923C',
    muzzleScale: 1.45,
    shellColor: '#D97706',
    accentColor: '#F59E0B',
    statDamage: 62,
    statFireRate: 90,
    statAccuracy: 58,
    statRange: 76,
    description: 'Belt-fed heavy machine gun. Hold to unleash 100-round thunder.',
  },
  sniper: {
    id: 'sniper',
    name: 'AWP Longshot',
    shortName: 'AWP',
    category: 'Bolt Sniper',
    caliber: '.338 Lapua',
    price: 1100,
    fireModeLabel: 'Bolt · Tap',
    magSize: 5,
    reloadMs: 2250,
    fireIntervalMs: 1050,
    auto: false,
    damage: 48,
    critDamage: 74,
    pellets: 1,
    spreadPx: 1,
    recoilKickPx: 38,
    recoilRotDeg: 11,
    shakeIntensity: 12,
    aimTolerancePx: 38,
    holoLockPct: 11,
    holoCritPct: 6.5,
    tracerColor: '#FFFFFF',
    tracerGlow: '#38BDF8',
    tracerWidthPx: 4.5,
    muzzleColor: '#E0F2FE',
    muzzleScale: 1.55,
    shellColor: '#F59E0B',
    accentColor: '#38BDF8',
    statDamage: 100,
    statFireRate: 18,
    statAccuracy: 98,
    statRange: 100,
    description: 'Thunderous bolt-action shot with massive headshot damage.',
  },
};

export function isValidPvpWeaponId(value: unknown): value is PvpWeaponId {
  return (
    value === 'pistol' ||
    value === 'smg' ||
    value === 'shotgun' ||
    value === 'rifle' ||
    value === 'lmg' ||
    value === 'sniper'
  );
}
