import { TreasureKind } from '../types/game';
import { ActiveTreasureSpawn } from '../three/TreasureOverlayScene';

/**
 * Friend Battle fixed point values (Phase 4 specification).
 * Separate from solo Real Hunt values so solo Phase 2 stays unchanged.
 */
export const BATTLE_POINTS: Record<TreasureKind, number> = {
  [TreasureKind.Coin]: 10,
  [TreasureKind.Diamond]: 30,
  [TreasureKind.Key]: 50,
  [TreasureKind.Chest]: 100,
};

export const BATTLE_DURATION_SEC = 120;
export const BATTLE_TREASURE_COUNT = 24;
export const BATTLE_COMBO_WINDOW_MS = 8000;

export function getComboBonus(comboCount: number): number {
  if (comboCount === 3) return 10;
  if (comboCount === 5) return 25;
  if (comboCount === 10) return 50;
  return 0;
}

export interface BattleTreasureSpawn extends ActiveTreasureSpawn {
  points: number;
}

/** Deterministic PRNG (Mulberry32) so every phone generates the exact same spawns from one seed */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDeterministicSeed(): number {
  return Math.floor(Math.random() * 2_000_000_000) + 1;
}

/**
 * Generates a reproducible list of shared treasures from `treasureSeed`.
 * Every treasure receives a deterministic unique ID (`t_01` ... `t_24`).
 */
export function generateSeededTreasures(
  treasureSeed: number,
  count = BATTLE_TREASURE_COUNT
): BattleTreasureSpawn[] {
  const rng = mulberry32(treasureSeed);

  // Balanced distribution for 24 treasures:
  // 10 Gold Coins (10), 6 Diamonds (30), 5 Keys (50), 3 Chests (100)
  const pool: TreasureKind[] = [];
  const chestCount = Math.max(2, Math.round(count * 0.125));
  const keyCount = Math.max(3, Math.round(count * 0.21));
  const diamondCount = Math.max(4, Math.round(count * 0.25));
  const coinCount = Math.max(6, count - chestCount - keyCount - diamondCount);

  for (let i = 0; i < coinCount; i++) pool.push(TreasureKind.Coin);
  for (let i = 0; i < diamondCount; i++) pool.push(TreasureKind.Diamond);
  for (let i = 0; i < keyCount; i++) pool.push(TreasureKind.Key);
  for (let i = 0; i < chestCount; i++) pool.push(TreasureKind.Chest);

  // Deterministic Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.map((kind, idx) => {
    let azimuth: number;
    if (idx === 0) azimuth = 0;
    else if (idx === 1) azimuth = -0.42;
    else if (idx === 2) azimuth = 0.42;
    else {
      const baseAngle =
        ((idx - 2) / Math.max(1, pool.length - 2)) * Math.PI * 1.8 -
        Math.PI * 0.9;
      azimuth = baseAngle + (rng() - 0.5) * 0.18;
    }

    const elevation =
      idx === 0 ? 0.08 : Number(((rng() - 0.5) * 1.5).toFixed(3));
    const distance = Number(
      (idx < 3 ? 3.8 + idx * 0.35 : 3.5 + rng() * 2.9).toFixed(3)
    );

    const id = `t_${String(idx + 1).padStart(2, '0')}`;
    return {
      id,
      kind,
      points: BATTLE_POINTS[kind],
      azimuth: Number(azimuth.toFixed(4)),
      elevation,
      distance,
    };
  });
}
