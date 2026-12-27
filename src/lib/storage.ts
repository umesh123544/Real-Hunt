import {
  AvatarId,
  GameSettings,
  MatchResult,
  PlayerProfile,
} from '../types/game';
import {
  PVP_WEAPONS,
  PvpWeaponId,
  isValidPvpWeaponId,
} from './pvpWeapons';

const PROFILE_KEY = 'real_hunt_player_profile_v1';
const SETTINGS_KEY = 'real_hunt_settings_v1';
const HISTORY_KEY = 'real_hunt_match_history_v1';
const LOADOUT_KEY = 'real_hunt_weapon_loadout_v1';
const STARTING_COINS = 300;

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getUnlockedWeapons(profile: PlayerProfile): PvpWeaponId[] {
  const list = new Set<PvpWeaponId>(['pistol']);
  if (Array.isArray(profile.unlockedWeapons)) {
    profile.unlockedWeapons.forEach((id) => {
      if (isValidPvpWeaponId(id)) list.add(id);
    });
  }
  return Array.from(list);
}

export function getEquippedWeapon(profile: PlayerProfile): PvpWeaponId {
  const unlocked = getUnlockedWeapons(profile);
  if (isValidPvpWeaponId(profile.equippedWeapon) && unlocked.includes(profile.equippedWeapon)) {
    return profile.equippedWeapon;
  }
  return unlocked[0] ?? 'pistol';
}

export function getWeaponLoadout(profile: PlayerProfile): [PvpWeaponId, PvpWeaponId] {
  const unlocked = getUnlockedWeapons(profile);
  const equipped = getEquippedWeapon(profile);
  let slot1: PvpWeaponId = equipped;
  let slot2: PvpWeaponId | null = null;

  try {
    const raw = localStorage.getItem(LOADOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length >= 2) {
        const a = parsed[0];
        const b = parsed[1];
        if (typeof a === 'string' && isValidPvpWeaponId(a) && unlocked.includes(a)) {
          slot1 = a;
        }
        if (typeof b === 'string' && isValidPvpWeaponId(b) && unlocked.includes(b)) {
          slot2 = b;
        }
      }
    }
  } catch {
    // ignore restricted storage
  }

  // Ensure primary matches unlocked equipped weapon if neither slot holds it
  if (slot1 !== equipped && slot2 !== equipped) {
    slot2 = slot1;
    slot1 = equipped;
  }

  if (!slot2 || slot2 === slot1) {
    const other = unlocked.find((id) => id !== slot1);
    slot2 = other ?? slot1;
  }

  return [slot1, slot2];
}

export function saveWeaponLoadout(
  slot1: PvpWeaponId,
  slot2: PvpWeaponId
): [PvpWeaponId, PvpWeaponId] {
  const safe: [PvpWeaponId, PvpWeaponId] = [slot1, slot2];
  try {
    localStorage.setItem(LOADOUT_KEY, JSON.stringify(safe));
  } catch {
    // ignore storage errors
  }
  return safe;
}

export function assignWeaponLoadoutSlot(
  profile: PlayerProfile,
  slot: 0 | 1,
  weaponId: PvpWeaponId
): [PvpWeaponId, PvpWeaponId] {
  const unlocked = getUnlockedWeapons(profile);
  const current = getWeaponLoadout(profile);
  if (!unlocked.includes(weaponId)) return current;
  const next: [PvpWeaponId, PvpWeaponId] = [current[0], current[1]];
  const otherSlot: 0 | 1 = slot === 0 ? 1 : 0;
  if (next[otherSlot] === weaponId && current[slot] !== weaponId) {
    // Clean swap when selecting the gun already seated in the other slot
    next[otherSlot] = current[slot];
  }
  next[slot] = weaponId;
  return saveWeaponLoadout(next[0], next[1]);
}

export function getAttachedScopes(profile: PlayerProfile): PvpWeaponId[] {
  const list = new Set<PvpWeaponId>();
  if (Array.isArray(profile.attachedScopes)) {
    profile.attachedScopes.forEach((id) => {
      if (isValidPvpWeaponId(id)) list.add(id);
    });
  }
  return Array.from(list);
}

export function hasScopeAttached(
  profile: PlayerProfile,
  weaponId: PvpWeaponId
): boolean {
  if (PVP_WEAPONS[weaponId].builtInScope) return true;
  return getAttachedScopes(profile).includes(weaponId);
}

export function getWeaponScopeMaxZoom(
  profile: PlayerProfile,
  weaponId: PvpWeaponId
): number {
  const spec = PVP_WEAPONS[weaponId];
  if (hasScopeAttached(profile, weaponId)) return spec.scopeMaxZoom;
  return 0;
}

function normalizeProfile(profile: PlayerProfile): PlayerProfile {
  const unlocked = getUnlockedWeapons(profile);
  const equipped = getEquippedWeapon({ ...profile, unlockedWeapons: unlocked });
  const attachedScopes = getAttachedScopes(profile);
  return {
    ...profile,
    totalCoins: Number.isFinite(profile.totalCoins) ? Math.max(0, profile.totalCoins) : STARTING_COINS,
    unlockedWeapons: unlocked,
    equippedWeapon: equipped,
    attachedScopes,
  };
}

export function createDefaultProfile(username = ''): PlayerProfile {
  return {
    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    username,
    avatarId: AvatarId.Explorer,
    totalCoins: STARTING_COINS,
    totalScore: 0,
    victories: 0,
    matchesPlayed: 0,
    treasuresCollected: 0,
    bestScore: 0,
    bestCombo: 0,
    dailyCollectedToday: 0,
    dailyGoalDate: todayIsoDate(),
    unlockedWeapons: ['pistol'],
    equippedWeapon: 'pistol',
    attachedScopes: [],
    createdAt: new Date().toISOString(),
  };
}

export function purchaseWeapon(
  profile: PlayerProfile,
  weaponId: PvpWeaponId
): { ok: boolean; profile: PlayerProfile; reason?: string } {
  const normalized = normalizeProfile(profile);
  const unlocked = getUnlockedWeapons(normalized);
  if (unlocked.includes(weaponId)) {
    const equippedNext: PlayerProfile = {
      ...normalized,
      equippedWeapon: weaponId,
    };
    saveProfile(equippedNext);
    return { ok: true, profile: equippedNext };
  }

  const spec = PVP_WEAPONS[weaponId];
  if (normalized.totalCoins < spec.price) {
    return {
      ok: false,
      profile: normalized,
      reason: `Need ${spec.price} coins (${spec.price - normalized.totalCoins} more).`,
    };
  }

  const next: PlayerProfile = {
    ...normalized,
    totalCoins: normalized.totalCoins - spec.price,
    unlockedWeapons: [...unlocked, weaponId],
    equippedWeapon: weaponId,
  };
  saveProfile(next);
  return { ok: true, profile: next };
}

export function purchaseScope(
  profile: PlayerProfile,
  weaponId: PvpWeaponId
): { ok: boolean; profile: PlayerProfile; reason?: string } {
  const normalized = normalizeProfile(profile);
  const spec = PVP_WEAPONS[weaponId];
  const scopes = getAttachedScopes(normalized);

  if (spec.builtInScope || scopes.includes(weaponId)) {
    return { ok: true, profile: normalized };
  }

  if (!getUnlockedWeapons(normalized).includes(weaponId)) {
    return {
      ok: false,
      profile: normalized,
      reason: 'Buy this gun first before attaching a scope.',
    };
  }

  if (normalized.totalCoins < spec.scopePrice) {
    return {
      ok: false,
      profile: normalized,
      reason: `Need ${spec.scopePrice} coins for scope.`,
    };
  }

  const next: PlayerProfile = {
    ...normalized,
    totalCoins: normalized.totalCoins - spec.scopePrice,
    attachedScopes: [...scopes, weaponId],
  };
  saveProfile(next);
  return { ok: true, profile: next };
}

export function equipWeapon(
  profile: PlayerProfile,
  weaponId: PvpWeaponId
): PlayerProfile {
  const normalized = normalizeProfile(profile);
  const unlocked = getUnlockedWeapons(normalized);
  if (!unlocked.includes(weaponId)) return normalized;
  const next: PlayerProfile = {
    ...normalized,
    equippedWeapon: weaponId,
  };
  saveProfile(next);
  return next;
}

export function awardPvpMatchCoins(
  profile: PlayerProfile,
  coins: number,
  won: boolean
): PlayerProfile {
  const normalized = normalizeProfile(profile);
  const next: PlayerProfile = {
    ...normalized,
    totalCoins: normalized.totalCoins + Math.max(0, Math.round(coins)),
    victories: normalized.victories + (won ? 1 : 0),
    matchesPlayed: normalized.matchesPlayed + 1,
  };
  saveProfile(next);
  return next;
}

export const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: true,
  musicEnabled: false,
  vibrationEnabled: true,
  preferredFacing: 'environment',
  reducedEffects: false,
  showGunHand: true,
};

export function loadProfile(): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerProfile;
    if (!parsed || typeof parsed.username !== 'string') return null;

    if (parsed.dailyGoalDate !== todayIsoDate()) {
      parsed.dailyCollectedToday = 0;
      parsed.dailyGoalDate = todayIsoDate();
    }
    return normalizeProfile(parsed);
  } catch {
    return null;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(normalizeProfile(profile)));
  } catch {
    // ignore storage quota errors in restricted webviews
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadMatchHistory(): MatchResult[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MatchResult[];
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveMatchResult(result: MatchResult): MatchResult[] {
  const updated = [result, ...loadMatchHistory()].slice(0, 20);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function clearLocalData(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // ignore
  }
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
