export enum AppScreen {
  Splash = 'splash',
  Welcome = 'welcome',
  Setup = 'setup',
  Dashboard = 'dashboard',
  Modes = 'modes',
  CreateRoom = 'create-room',
  JoinRoom = 'join-room',
  Lobby = 'lobby',
  CameraPermission = 'camera-permission',
  CameraGame = 'camera-game',
  FriendBattle = 'friend-battle',
  HideSeek = 'hide-seek',
  PvpBattle = 'pvp-battle',
  ZombieBattle = 'zombie-battle',
  Scoreboard = 'scoreboard',
  Results = 'results',
  Profile = 'profile',
  Settings = 'settings',
  FirebaseGuide = 'firebase-guide',
}

export enum GameMode {
  RealHunt = 'real_hunt',
  HideSeek = 'hide_seek',
  FriendBattle = 'friend_battle',
  PvpBattle = 'pvp_battle',
}

export enum TreasureKind {
  Coin = 'coin',
  Diamond = 'diamond',
  Key = 'key',
  Chest = 'chest',
}

export enum DifficultyLevel {
  Casual = 'casual',
  Standard = 'standard',
  Intense = 'intense',
}

export enum AvatarId {
  Explorer = 'explorer',
  Phantom = 'phantom',
  Vanguard = 'vanguard',
  Seeker = 'seeker',
}

export interface PlayerProfile {
  id: string;
  username: string;
  avatarId: AvatarId;
  totalCoins: number;
  totalScore: number;
  victories: number;
  matchesPlayed: number;
  treasuresCollected: number;
  bestScore: number;
  bestCombo: number;
  dailyCollectedToday: number;
  dailyGoalDate: string;
  unlockedWeapons?: string[];
  equippedWeapon?: string;
  attachedScopes?: string[];
  photoUrl?: string;
  email?: string;
  authProvider?: 'google' | 'guest' | 'local';
  createdAt: string;
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  vibrationEnabled: boolean;
  preferredFacing: 'environment' | 'user';
  reducedEffects: boolean;
  showGunHand: boolean;
}

export interface TreasureCollectionCounts {
  coin: number;
  diamond: number;
  key: number;
  chest: number;
}

export interface MatchResult {
  id: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  score: number;
  coinsEarned: number;
  treasuresFound: number;
  totalTreasures: number;
  bestCombo: number;
  timeRemaining: number;
  durationSec: number;
  counts: TreasureCollectionCounts;
  usedLiveCamera: boolean;
  playedAt: string;
}

export interface LocalPreviewRoom {
  code: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  hostName: string;
  maxPlayers: number;
  selectedTreasure: TreasureKind;
  clueText: string;
  createdAt: string;
  isLocalPreview: true;
}

export interface ArCapabilityReport {
  isSecureContext: boolean;
  hasCameraApi: boolean;
  supportsWebXrAr: boolean;
  checkedWebXr: boolean;
  cameraCount: number;
  note: string;
}

export interface GameDifficultyConfig {
  id: DifficultyLevel;
  label: string;
  durationSec: number;
  treasureCount: number;
  scoreMultiplier: number;
  summary: string;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, GameDifficultyConfig> = {
  [DifficultyLevel.Casual]: {
    id: DifficultyLevel.Casual,
    label: 'Casual',
    durationSec: 60,
    treasureCount: 10,
    scoreMultiplier: 1,
    summary: '60s · 10 treasures · Relaxed pace',
  },
  [DifficultyLevel.Standard]: {
    id: DifficultyLevel.Standard,
    label: 'Standard',
    durationSec: 90,
    treasureCount: 15,
    scoreMultiplier: 1.25,
    summary: '90s · 15 treasures · Balanced challenge',
  },
  [DifficultyLevel.Intense]: {
    id: DifficultyLevel.Intense,
    label: 'Intense',
    durationSec: 120,
    treasureCount: 22,
    scoreMultiplier: 1.5,
    summary: '120s · 22 treasures · High reward',
  },
};

export const TREASURE_META: Record<
  TreasureKind,
  { label: string; points: number; coins: number; color: string; accent: string }
> = {
  [TreasureKind.Coin]: {
    label: 'Gold Coin',
    points: 100,
    coins: 25,
    color: '#F5B942',
    accent: '#FFD066',
  },
  [TreasureKind.Key]: {
    label: 'Vault Key',
    points: 175,
    coins: 45,
    color: '#A78BFA',
    accent: '#C4B5FD',
  },
  [TreasureKind.Diamond]: {
    label: 'Sapphire Gem',
    points: 250,
    coins: 70,
    color: '#60A5FA',
    accent: '#93C5FD',
  },
  [TreasureKind.Chest]: {
    label: 'Royal Chest',
    points: 500,
    coins: 150,
    color: '#FFD066',
    accent: '#F59E0B',
  },
};

export const GAME_IMAGES = {
  hero: '/src/assets/images/hero_real_hunt_keyart_1798007000102.jpg',
  modeRealHunt: '/src/assets/images/mode_real_hunt_1798006998215.jpg',
  modeHideSeek: '/src/assets/images/mode_hide_seek_1798007000084.jpg',
  modeFriendBattle: '/src/assets/images/mode_friend_battle_1798007000610.jpg',
  modePvpBattle: '/src/assets/images/mode_pvp_battle_hero_1798022158070.jpg',
  avatarDefault: '/src/assets/images/avatar_explorer_default_1798007000756.jpg',
} as const;
