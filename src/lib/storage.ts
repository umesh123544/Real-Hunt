import {
  AvatarId,
  GameSettings,
  MatchResult,
  PlayerProfile,
} from '../types/game';

const PROFILE_KEY = 'real_hunt_player_profile_v1';
const SETTINGS_KEY = 'real_hunt_settings_v1';
const HISTORY_KEY = 'real_hunt_match_history_v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultProfile(username = ''): PlayerProfile {
  return {
    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    username,
    avatarId: AvatarId.Explorer,
    totalCoins: 0,
    totalScore: 0,
    victories: 0,
    matchesPlayed: 0,
    treasuresCollected: 0,
    bestScore: 0,
    bestCombo: 0,
    dailyCollectedToday: 0,
    dailyGoalDate: todayIsoDate(),
    createdAt: new Date().toISOString(),
  };
}

export const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: true,
  musicEnabled: false,
  vibrationEnabled: true,
  preferredFacing: 'environment',
  reducedEffects: false,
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
    return parsed;
  } catch {
    return null;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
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
