export type ZombieKind = 'walker' | 'runner' | 'brute' | 'bloater' | 'crawler';

export type BossVariant =
  | 'butcher'
  | 'venom_titan'
  | 'iron_juggernaut'
  | 'dread_reaper'
  | 'apex_overlord';

export interface BossDefinition {
  variant: BossVariant;
  name: string;
  title: string;
  baseKind: Exclude<ZombieKind, 'crawler'>;
  scaleMult: number;
  baseHp: number;
  attackDmg: number;
  attackCooldownMs: number;
  speed: number;
  coinReward: number;
  accentHex: string;
  glowHex: string;
  badgeClass: string;
  barClass: string;
  bloodTone: 'crimson' | 'toxic';
}

export interface ZombieLevelPlan {
  level: number;
  name: string;
  zoneTag: string;
  queue: ZombieKind[];
  spawnIntervalMs: number;
  maxAlive: number;
  hpScale: number;
  speedScale: number;
  dmgScale: number;
  boss: BossDefinition;
  levelClearBonus: number;
}

const BOSS_ROSTER: BossDefinition[] = [
  {
    variant: 'butcher',
    name: 'THE BUTCHER',
    title: 'LEVEL 1 BOSS · SLAUGHTER FIEND',
    baseKind: 'brute',
    scaleMult: 1.38,
    baseHp: 560,
    attackDmg: 22,
    attackCooldownMs: 1450,
    speed: 0.036,
    coinReward: 160,
    accentHex: '#F97316',
    glowHex: '#EF4444',
    badgeClass: 'bg-[#EA580C]/95 text-white border-[#FED7AA]/60',
    barClass: 'from-[#DC2626] via-[#F97316] to-[#FBBF24]',
    bloodTone: 'crimson',
  },
  {
    variant: 'venom_titan',
    name: 'VENOM TITAN',
    title: 'LEVEL 2 BOSS · TOXIC ABOMINATION',
    baseKind: 'bloater',
    scaleMult: 1.48,
    baseHp: 880,
    attackDmg: 26,
    attackCooldownMs: 1550,
    speed: 0.038,
    coinReward: 240,
    accentHex: '#A3E635',
    glowHex: '#65A30D',
    badgeClass: 'bg-[#84CC16]/95 text-[#090E04] border-[#ECFCCB]/70',
    barClass: 'from-[#4D7C0F] via-[#84CC16] to-[#D9F99D]',
    bloodTone: 'toxic',
  },
  {
    variant: 'iron_juggernaut',
    name: 'IRON JUGGERNAUT',
    title: 'LEVEL 3 BOSS · ARMORED WARLORD',
    baseKind: 'brute',
    scaleMult: 1.56,
    baseHp: 1260,
    attackDmg: 30,
    attackCooldownMs: 1380,
    speed: 0.044,
    coinReward: 340,
    accentHex: '#38BDF8',
    glowHex: '#0EA5E9',
    badgeClass: 'bg-[#0284C7]/95 text-white border-[#BAE6FD]/70',
    barClass: 'from-[#0369A1] via-[#38BDF8] to-[#E0F2FE]',
    bloodTone: 'crimson',
  },
  {
    variant: 'dread_reaper',
    name: 'DREAD REAPER',
    title: 'LEVEL 4 BOSS · CRIMSON NIGHTMARE',
    baseKind: 'runner',
    scaleMult: 1.62,
    baseHp: 1680,
    attackDmg: 34,
    attackCooldownMs: 1220,
    speed: 0.056,
    coinReward: 460,
    accentHex: '#E879F9',
    glowHex: '#C026D3',
    badgeClass: 'bg-[#A21CAF]/95 text-white border-[#F5D0FE]/70',
    barClass: 'from-[#701A75] via-[#D946EF] to-[#F5D0FE]',
    bloodTone: 'crimson',
  },
  {
    variant: 'apex_overlord',
    name: 'APEX OVERLORD',
    title: 'LEVEL 5 BOSS · DOOMSDAY KING',
    baseKind: 'brute',
    scaleMult: 1.72,
    baseHp: 2250,
    attackDmg: 40,
    attackCooldownMs: 1180,
    speed: 0.054,
    coinReward: 650,
    accentHex: '#FFD066',
    glowHex: '#F59E0B',
    badgeClass: 'bg-[#D97706]/95 text-[#110800] border-[#FEF08A]/80',
    barClass: 'from-[#B91C1C] via-[#F59E0B] to-[#FEF08A]',
    bloodTone: 'crimson',
  },
];

const LEVEL_NAMES = [
  'Quarantine Street',
  'Toxic Sewer',
  'Iron Armory',
  'Crimson Crypt',
  'Doomsday Citadel',
  'Hellfire Breach',
  'Plague Sector',
  'Obsidian Gate',
];

const LEVEL_QUEUES: ZombieKind[][] = [
  // Level 1: immediate variety introducing all zombies before The Butcher
  ['walker', 'crawler', 'runner', 'walker', 'bloater', 'crawler', 'runner'],
  // Level 2: heavier toxic & crawler assault before Venom Titan
  ['bloater', 'crawler', 'runner', 'bloater', 'walker', 'brute', 'crawler', 'bloater'],
  // Level 3: armored brutes & rushers before Iron Juggernaut
  ['brute', 'runner', 'crawler', 'brute', 'bloater', 'runner', 'brute', 'crawler', 'bloater'],
  // Level 4: relentless fast & heavy mix before Dread Reaper
  ['runner', 'brute', 'crawler', 'bloater', 'runner', 'brute', 'runner', 'crawler', 'bloater', 'brute'],
  // Level 5+: full apocalypse horde before Apex Overlord
  ['bloater', 'brute', 'runner', 'crawler', 'brute', 'bloater', 'runner', 'crawler', 'brute', 'bloater', 'runner'],
];

const STORAGE_KEY = 'real_hunt_zombie_best_level_v1';

export function getSavedBestZombieLevel(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = Number(window.localStorage.getItem(STORAGE_KEY) || '1');
    return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
  } catch {
    return 1;
  }
}

export function saveBestZombieLevel(level: number): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = getSavedBestZombieLevel();
    if (level > prev) {
      window.localStorage.setItem(STORAGE_KEY, String(Math.floor(level)));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Generates escalating level plans forever (Levels 1-5 each introduce a brand-new
 * giant boss archetype; Levels 6+ cycle through stronger Tier II/III+ titan bosses).
 */
export function getZombieLevelPlan(level: number): ZombieLevelPlan {
  const safeLevel = Math.max(1, Math.floor(level));
  const bossIdx = (safeLevel - 1) % BOSS_ROSTER.length;
  const tier = Math.floor((safeLevel - 1) / BOSS_ROSTER.length);
  const templateBoss = BOSS_ROSTER[bossIdx];
  const tierMult = 1 + tier * 0.65;
  const tierLabel = tier > 0 ? ` MK-${tier + 1}` : '';

  const queueIdx = Math.min(safeLevel - 1, LEVEL_QUEUES.length - 1);
  const baseQueue = [...LEVEL_QUEUES[queueIdx]];
  if (safeLevel > LEVEL_QUEUES.length) {
    const extraCount = Math.min(6, safeLevel - LEVEL_QUEUES.length);
    const extras: ZombieKind[] = ['brute', 'bloater', 'runner', 'crawler'];
    for (let i = 0; i < extraCount; i++) {
      baseQueue.push(extras[(safeLevel + i) % extras.length]);
    }
  }

  return {
    level: safeLevel,
    name: `${LEVEL_NAMES[(safeLevel - 1) % LEVEL_NAMES.length]}${tier > 0 ? ` ${tier + 1}` : ''}`,
    zoneTag: `LVL ${safeLevel}`,
    queue: baseQueue,
    spawnIntervalMs: Math.max(1150, 3200 - (safeLevel - 1) * 480),
    maxAlive:
      safeLevel === 1 ? 1 : safeLevel <= 3 ? 2 : safeLevel === 4 ? 3 : safeLevel <= 6 ? 4 : 5,
    hpScale: 1 + (safeLevel - 1) * 0.22,
    speedScale: Number(Math.min(1.65, 0.52 + (safeLevel - 1) * 0.16).toFixed(2)),
    dmgScale: 1 + (safeLevel - 1) * 0.14,
    boss: {
      ...templateBoss,
      name: `${templateBoss.name}${tierLabel}`,
      title: `LEVEL ${safeLevel} BOSS · ${templateBoss.title.split('·')[1]?.trim() ?? 'TITAN'}`,
      scaleMult: Math.min(1.9, templateBoss.scaleMult + tier * 0.08),
      baseHp: Math.round(templateBoss.baseHp * tierMult),
      attackDmg: Math.round(templateBoss.attackDmg * (1 + tier * 0.25)),
      speed: Math.min(0.095, templateBoss.speed + tier * 0.008),
      coinReward: Math.round(templateBoss.coinReward * (1 + tier * 0.5)),
    },
    levelClearBonus: 140 + safeLevel * 60,
  };
}
