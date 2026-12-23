import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Coins,
  Copy,
  Check,
  Compass,
  Play,
  Plus,
  Settings,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DIFFICULTY_CONFIGS,
  DifficultyLevel,
  GAME_IMAGES,
  GameMode,
  LocalPreviewRoom,
  PlayerProfile,
  TREASURE_META,
  TreasureKind,
} from '../types/game';
import { RealHuntLogo } from './RealHuntLogo';
import { GameArtwork } from './GameArtwork';
import { AvatarBadge } from './AvatarBadge';
import { soundEngine } from '../lib/audio';
import { generateRoomCode } from '../lib/storage';
import { LandscapeFullscreenButton } from './LandscapeGuard';

const DAILY_GOAL = 12;

/* 4. Main Game Dashboard */
export const DashboardScreen: React.FC<{
  profile: PlayerProfile;
  firebaseLabel: string;
  onPlayNow: (mode: GameMode) => void;
  onOpenModes: () => void;
  onOpenScoreboard: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenCreateRoom: (mode: GameMode) => void;
  onOpenJoinRoom: () => void;
  onOpenGuide: () => void;
}> = ({
  profile,
  firebaseLabel,
  onPlayNow,
  onOpenModes,
  onOpenScoreboard,
  onOpenSettings,
  onOpenProfile,
  onOpenCreateRoom,
  onOpenJoinRoom,
  onOpenGuide,
}) => {
  const dailyProgress = Math.min(100, Math.round((profile.dailyCollectedToday / DAILY_GOAL) * 100));

  return (
    <div className="mx-auto w-full max-w-6xl landscape-shell pb-16 sm:pb-8">
      {/* Top compact header */}
      <header className="flex items-center justify-between gap-3 border-b border-white/8 pb-2.5">
        <RealHuntLogo size="sm" />
        <div className="flex items-center gap-2">
          <LandscapeFullscreenButton className="!h-9 !w-9" />
          <button
            onClick={() => {
              soundEngine.playTap();
              onOpenSettings();
            }}
            aria-label="Open settings"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-[#CBD2E6] transition-colors hover:border-white/25 hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              soundEngine.playTap();
              onOpenProfile();
            }}
            className="flex min-h-[36px] items-center gap-2 rounded-xl border border-white/10 bg-[#121521] py-0.5 pl-1 pr-2.5 text-left transition-colors hover:border-white/25"
          >
            <AvatarBadge avatarId={profile.avatarId} size="sm" className="!h-7 !w-7" />
            <span className="max-w-[110px] truncate text-xs font-semibold text-white">
              {profile.username}
            </span>
          </button>
        </div>
      </header>

      {/* Main Landscape Grid (2-column command hub on phone landscape + desktop) */}
      <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-12 sm:gap-4">
        {/* Left / Primary Column */}
        <div className="flex flex-col gap-3.5 sm:col-span-8">
          {/* Hero Play Now Banner */}
          <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#111420]">
            <GameArtwork
              src={GAME_IMAGES.hero}
              alt="REAL HUNT golden chest and diamond key art"
              className="absolute inset-0 h-full w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#08090F]/95 via-[#08090F]/72 to-[#08090F]/30" />

            <div className="relative z-10 flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-end sm:p-5">
              <div>
                <p className="text-[11px] font-medium text-[#FFD066]">
                  Welcome back, {profile.username} · {firebaseLabel}
                </p>
                <h1 className="mt-1 font-display text-2xl font-extrabold leading-tight text-white [text-wrap:balance] sm:text-3xl">
                  Ready for Your Next Hunt?
                </h1>
                <p className="mt-1 max-w-md text-xs text-[#CBD2E6]">
                  Open your mobile camera in landscape mode to spot and collect 3D treasures.
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playTap();
                    onPlayNow(GameMode.RealHunt);
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F5B942] px-6 text-sm font-bold text-[#08090F] transition-colors hover:bg-[#FFD066] active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play Now</span>
                </button>
                <button
                  onClick={() => {
                    soundEngine.playTap();
                    onOpenModes();
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/16 bg-[#0B0D16]/80 px-5 text-sm font-semibold text-white transition-colors hover:border-white/35 whitespace-nowrap shrink-0"
                >
                  <span>Choose Mode</span>
                </button>
              </div>
            </div>
          </section>

          {/* Compact Player Stats Strip */}
          <section className="grid grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#111420] p-4">
              <div className="flex items-center gap-2 text-xs text-[#9CA6C2]">
                <Coins className="h-4 w-4 text-[#F5B942]" />
                <span>Coins</span>
              </div>
              <div className="mt-1.5 font-display text-2xl font-bold text-[#FFD066] tabular-nums">
                {profile.totalCoins.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#111420] p-4">
              <div className="flex items-center gap-2 text-xs text-[#9CA6C2]">
                <Trophy className="h-4 w-4 text-[#60A5FA]" />
                <span>Victories</span>
              </div>
              <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
                {profile.victories}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#111420] p-4">
              <div className="flex items-center gap-2 text-xs text-[#9CA6C2]">
                <Compass className="h-4 w-4 text-[#A78BFA]" />
                <span>Best Score</span>
              </div>
              <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
                {profile.bestScore.toLocaleString()}
              </div>
            </div>
          </section>

          {/* Three Game Modes */}
          <section>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white">Game Modes</h2>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onOpenModes();
                }}
                className="text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] whitespace-nowrap shrink-0"
              >
                See difficulty options
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Real Hunt */}
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onPlayNow(GameMode.RealHunt);
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111420] text-left transition-colors hover:border-[#F5B942]/60"
              >
                <div className="relative h-32 w-full overflow-hidden">
                  <GameArtwork
                    src={GAME_IMAGES.modeRealHunt}
                    alt="Real Hunt camera treasure mode"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111420] via-transparent to-transparent" />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-display text-lg font-bold text-white">Real Hunt</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
                    Move your camera to scan real objects. Uncover hidden Keys first, then unlock the Treasure Box!
                  </p>
                  <span className="mt-3 text-xs font-semibold text-[#FFD066]">
                    Live Camera Scan · Solo
                  </span>
                </div>
              </button>

              {/* Hide & Seek */}
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onOpenCreateRoom(GameMode.HideSeek);
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111420] text-left transition-colors hover:border-[#A78BFA]/60"
              >
                <div className="relative h-32 w-full overflow-hidden">
                  <GameArtwork
                    src={GAME_IMAGES.modeHideSeek}
                    alt="Hide and Seek compass treasure mode"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111420] via-transparent to-transparent" />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-display text-lg font-bold text-white">Hide &amp; Seek</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
                    Hide a treasure inside a real object with your camera &amp; clue. Your friend scans to find it, then swap roles!
                  </p>
                  <span className="mt-3 text-xs font-semibold text-[#A78BFA]">
                    Live 1v1 · Real Objects
                  </span>
                </div>
              </button>

              {/* Friend Battle */}
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onOpenCreateRoom(GameMode.FriendBattle);
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111420] text-left transition-colors hover:border-[#60A5FA]/60"
              >
                <div className="relative h-32 w-full overflow-hidden">
                  <GameArtwork
                    src={GAME_IMAGES.modeFriendBattle}
                    alt="Friend Battle arena mode"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111420] via-transparent to-transparent" />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-display text-lg font-bold text-white">Friend Battle</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
                    Battle 1v1 in a camera PvP shooter or race 2–4 friends for treasures with live sync.
                  </p>
                  <span className="mt-3 text-xs font-semibold text-[#60A5FA]">
                    Live 1v1 PvP · 2–4p Race
                  </span>
                </div>
              </button>
            </div>
          </section>
        </div>

        {/* Right / Secondary Column */}
        <aside className="flex flex-col gap-3 sm:col-span-4">
          {/* Daily Challenge */}
          <section className="rounded-3xl border border-white/10 bg-[#111420] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Daily Challenge</h2>
              <span className="font-mono text-xs font-semibold text-[#FFD066] tabular-nums">
                {profile.dailyCollectedToday}/{DAILY_GOAL}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A8B0C8]">
              Collect {DAILY_GOAL} virtual treasures today in Real Hunt to complete your daily goal.
            </p>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#1C2134]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] via-[#8B5CF6] to-[#F5B942] transition-transform duration-300"
                style={{ width: `${dailyProgress}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs text-[#9CA6C2]">
              {profile.dailyCollectedToday >= DAILY_GOAL
                ? 'Daily goal reached. Great hunting.'
                : `${DAILY_GOAL - profile.dailyCollectedToday} more treasures to reach today's goal`}
            </p>
          </section>

          {/* Multiplayer Room Quick Actions */}
          <section className="rounded-3xl border border-white/10 bg-[#111420] p-5">
            <h2 className="font-display text-lg font-bold text-white">Multiplayer Rooms</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
              Create a 6-character live room or join a friend on another phone using Firebase Cloud Firestore.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onOpenCreateRoom(GameMode.FriendBattle);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1C2236] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#252D47] whitespace-nowrap"
              >
                <Plus className="h-4 w-4 text-[#60A5FA]" />
                <span>Create Room</span>
              </button>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onOpenJoinRoom();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-transparent px-3 text-xs font-semibold text-[#E5E7EB] transition-colors hover:border-white/30 whitespace-nowrap"
              >
                <Users className="h-4 w-4 text-[#A78BFA]" />
                <span>Join Code</span>
              </button>
            </div>
          </section>

          {/* Personal Scoreboard Teaser */}
          <section className="rounded-3xl border border-white/10 bg-[#111420] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Leaderboard</h2>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  onOpenScoreboard();
                }}
                className="text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
              >
                View all
              </button>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-white/8 pt-3 text-sm">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs text-[#FFD066]">01</span>
                <AvatarBadge avatarId={profile.avatarId} size="sm" className="!h-7 !w-7" />
                <span className="font-medium text-white truncate max-w-[130px]">
                  {profile.username}
                </span>
              </div>
              <span className="font-mono text-xs font-semibold text-[#FFD066] tabular-nums">
                {profile.bestScore.toLocaleString()} pts
              </span>
            </div>
            <p className="mt-3 text-xs text-[#7E87A3]">
              Global online rankings appear here once Firebase is configured in Phase 3.
            </p>
            <button
              onClick={() => {
                soundEngine.playTap();
                onOpenGuide();
              }}
              className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-white/10 text-xs font-semibold text-[#CBD2E6] hover:border-white/25 hover:text-white"
            >
              Open Beginner Firebase Setup Guide
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
};

/* 5. Game Mode Selection Screen */
export const ModeSelectionScreen: React.FC<{
  selectedDifficulty: DifficultyLevel;
  onSelectDifficulty: (d: DifficultyLevel) => void;
  onStartRealHunt: () => void;
  onOpenCreateRoom: (mode: GameMode) => void;
  onBack: () => void;
}> = ({
  selectedDifficulty,
  onSelectDifficulty,
  onStartRealHunt,
  onOpenCreateRoom,
  onBack,
}) => {
  return (
    <div className="mx-auto w-full max-w-5xl landscape-shell pb-16 sm:pb-8 animate-screen-enter">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              soundEngine.playTap();
              onBack();
            }}
            aria-label="Go back"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-xl font-bold text-white sm:text-2xl">Select Game Mode</h1>
            <p className="text-[11px] text-[#9CA6C2]">Pick your challenge length and mode</p>
          </div>
        </div>
        <LandscapeFullscreenButton className="!h-10 !w-10" />
      </div>

      {/* Difficulty Selector */}
      <div className="mt-3.5 rounded-2xl border border-white/10 bg-[#111420] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#CBD2E6]">Round Difficulty</p>
          <p className="text-[11px] text-[#9CA6C2]">
            {DIFFICULTY_CONFIGS[selectedDifficulty].summary}
          </p>
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {Object.values(DIFFICULTY_CONFIGS).map((cfg) => {
            const active = selectedDifficulty === cfg.id;
            return (
              <button
                key={cfg.id}
                onClick={() => {
                  soundEngine.playTap();
                  onSelectDifficulty(cfg.id);
                }}
                className={`min-h-[42px] rounded-xl border px-3 py-1.5 text-center transition-colors ${
                  active
                    ? 'border-[#F5B942] bg-[#F5B942]/14 text-white'
                    : 'border-white/10 bg-[#0B0D16] text-[#A8B0C8] hover:border-white/25'
                }`}
              >
                <div className="font-display text-sm font-bold">{cfg.label}</div>
                <div className="text-[10px] opacity-80 tabular-nums">{cfg.durationSec}s</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Detailed Mode Cards (3-column side-by-side in landscape) */}
      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F5B942]/35 bg-[#111420] p-4">
          <div>
            <p className="text-[11px] font-semibold text-[#FFD066]">Solo · Camera Overlay 3D</p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">Real Hunt</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
              Use your rear camera (or Studio Preview) to discover floating 3D coins, diamonds, keys, and chests.
            </p>
          </div>
          <button
            onClick={() => {
              soundEngine.playTap();
              onStartRealHunt();
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] px-4 text-xs font-bold text-[#08090F] whitespace-nowrap"
          >
            <span>Start Hunt</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#111420] p-4">
          <div>
            <p className="text-[11px] font-semibold text-[#A78BFA]">Multiplayer Room</p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">Hide &amp; Seek</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
              One Hider picks a virtual treasure and crafts clues; a Seeker joins with a room code to track it down.
            </p>
          </div>
          <button
            onClick={() => {
              soundEngine.playTap();
              onOpenCreateRoom(GameMode.HideSeek);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/16 bg-[#1A1F31] px-4 text-xs font-semibold text-white whitespace-nowrap"
          >
            <Compass className="h-4 w-4 text-[#A78BFA]" />
            <span>Create Room</span>
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#111420] p-4">
          <div>
            <p className="text-[11px] font-semibold text-[#60A5FA]">2–4 Players · Live Sync</p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">Friend Battle</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8]">
              Host a 2–4 player room with a code. Hunt simultaneously with live rankings and instant rematches.
            </p>
          </div>
          <button
            onClick={() => {
              soundEngine.playTap();
              onOpenCreateRoom(GameMode.FriendBattle);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/16 bg-[#1A1F31] px-4 text-xs font-semibold text-white whitespace-nowrap"
          >
            <Swords className="h-4 w-4 text-[#60A5FA]" />
            <span>Create Room</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* 6. Create Room Screen (Local Preview) */
export const CreateRoomScreen: React.FC<{
  initialMode: GameMode;
  profile: PlayerProfile;
  difficulty: DifficultyLevel;
  onCreate: (room: LocalPreviewRoom) => void;
  onOpenGuide: () => void;
  onBack: () => void;
}> = ({ initialMode, profile, difficulty, onCreate, onOpenGuide, onBack }) => {
  const [mode, setMode] = useState<GameMode>(
    initialMode === GameMode.RealHunt ? GameMode.FriendBattle : initialMode
  );
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [selectedTreasure, setSelectedTreasure] = useState<TreasureKind>(
    TreasureKind.Diamond
  );
  const [clueText, setClueText] = useState('Look slightly to the left of the center arc.');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playTap();
    onCreate({
      code: generateRoomCode(),
      mode,
      difficulty,
      hostName: profile.username,
      maxPlayers: mode === GameMode.HideSeek ? 2 : maxPlayers,
      selectedTreasure,
      clueText: clueText.trim() || 'Follow the compass markers around you.',
      createdAt: new Date().toISOString(),
      isLocalPreview: true,
    });
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-28 pt-safe sm:px-6 sm:pb-12 sm:pt-6 animate-screen-enter">
      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            soundEngine.playTap();
            onBack();
          }}
          aria-label="Go back"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Create Room</h1>
          <p className="text-xs text-[#FFD066]">Local preview only · Connect Firebase for real online play</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 flex flex-col gap-5 rounded-3xl border border-white/10 bg-[#111420] p-6"
      >
        <div>
          <span className="text-xs font-semibold text-[#CBD2E6]">Multiplayer Mode</span>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {[
              { id: GameMode.FriendBattle, label: 'Friend Battle' },
              { id: GameMode.HideSeek, label: 'Hide & Seek' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setMode(opt.id);
                }}
                className={`min-h-[46px] rounded-xl border text-sm font-semibold transition-colors ${
                  mode === opt.id
                    ? 'border-[#60A5FA] bg-[#3B82F6]/18 text-white'
                    : 'border-white/10 bg-[#0B0D16] text-[#A8B0C8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {mode === GameMode.FriendBattle ? (
          <div>
            <span className="text-xs font-semibold text-[#CBD2E6]">Max Players</span>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {[2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setMaxPlayers(num);
                  }}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold tabular-nums ${
                    maxPlayers === num
                      ? 'border-[#F5B942] bg-[#F5B942]/15 text-white'
                      : 'border-white/10 bg-[#0B0D16] text-[#A8B0C8]'
                  }`}
                >
                  {num} players
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div>
              <span className="text-xs font-semibold text-[#CBD2E6]">Treasure to Hide</span>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {Object.values(TreasureKind).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      setSelectedTreasure(kind);
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                      selectedTreasure === kind
                        ? 'border-[#A78BFA] bg-[#8B5CF6]/20 text-white'
                        : 'border-white/10 bg-[#0B0D16] text-[#A8B0C8]'
                    }`}
                  >
                    {TREASURE_META[kind].label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="clue-input" className="text-xs font-semibold text-[#CBD2E6]">
                Clue for Seeker
              </label>
              <textarea
                id="clue-input"
                rows={2}
                maxLength={120}
                value={clueText}
                onChange={(e) => setClueText(e.target.value)}
                className="mt-2 w-full rounded-xl border border-white/12 bg-[#0B0D16] p-3 text-sm text-white outline-none focus:border-[#A78BFA]"
              />
            </div>
          </>
        )}

        <div className="rounded-2xl border border-[#F5B942]/25 bg-[#F5B942]/8 p-3.5 text-xs leading-relaxed text-[#E5E7EB]">
          This screen previews the room creation flow locally. No fake online players will be added.{' '}
          <button
            type="button"
            onClick={onOpenGuide}
            className="font-semibold text-[#FFD066] underline underline-offset-2"
          >
            View Firebase Phase 3 Guide
          </button>
        </div>

        <button
          type="submit"
          className="min-h-[50px] w-full rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] transition-colors hover:bg-[#FFD066]"
        >
          Generate Preview Room Code
        </button>
      </form>
    </div>
  );
};

/* 7. Join Room Screen */
export const JoinRoomScreen: React.FC<{
  onJoinPreview: (code: string) => void;
  onOpenGuide: () => void;
  onBack: () => void;
}> = ({ onJoinPreview, onOpenGuide, onBack }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (cleaned.length !== 6) {
      setError('Enter a 6-character room code (for example: H9K2QP).');
      return;
    }
    setError(null);
    soundEngine.playTap();
    onJoinPreview(cleaned);
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-28 pt-safe sm:px-6 sm:pb-12 sm:pt-6 animate-screen-enter">
      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            soundEngine.playTap();
            onBack();
          }}
          aria-label="Go back"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Join Room</h1>
          <p className="text-xs text-[#FFD066]">Local preview · Online joining enables in Phase 3</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 rounded-3xl border border-white/10 bg-[#111420] p-6"
      >
        <label htmlFor="room-code" className="block text-xs font-semibold text-[#CBD2E6]">
          6-Character Room Code
        </label>
        <input
          id="room-code"
          type="text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
            if (error) setError(null);
          }}
          placeholder="H9K2QP"
          className="mt-2 min-h-[56px] w-full rounded-xl border border-white/12 bg-[#0B0D16] px-4 text-center font-mono text-2xl font-bold tracking-[0.3em] text-[#FFD066] placeholder-[#4B5563] outline-none focus:border-[#60A5FA]"
        />
        {error && <p className="mt-2 text-xs text-[#FCA5A5]">{error}</p>}

        <p className="mt-4 text-xs leading-relaxed text-[#9CA6C2]">
          Real cross-device room validation requires Firebase Cloud Firestore (Phase 3). You can preview the lobby UI now or{' '}
          <button
            type="button"
            onClick={onOpenGuide}
            className="font-semibold text-[#60A5FA] underline underline-offset-2"
          >
            read the setup guide
          </button>
          .
        </p>

        <button
          type="submit"
          className="mt-5 min-h-[50px] w-full rounded-xl bg-[#3B82F6] text-sm font-bold text-white hover:bg-[#60A5FA]"
        >
          Open Lobby Preview
        </button>
      </form>
    </div>
  );
};

/* 8. Multiplayer Lobby Screen (Honest Local Preview — Zero Fake Players) */
export const LobbyScreen: React.FC<{
  room: LocalPreviewRoom;
  profile: PlayerProfile;
  onStartSoloPractice: () => void;
  onOpenGuide: () => void;
  onBack: () => void;
}> = ({ room, profile, onStartSoloPractice, onOpenGuide, onBack }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    soundEngine.playTap();
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-28 pt-safe sm:px-6 sm:pb-12 sm:pt-6 animate-screen-enter">
      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            soundEngine.playTap();
            onBack();
          }}
          aria-label="Go back"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            {room.mode === GameMode.HideSeek ? 'Hide & Seek Lobby' : 'Friend Battle Lobby'}
          </h1>
          <p className="text-xs text-[#FFD066]">
            Local Preview Only · Not connected to online players
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-3xl border border-white/10 bg-[#111420] p-6">
        <div className="flex flex-col items-center rounded-2xl border border-white/8 bg-[#0B0D16] p-5 text-center">
          <span className="text-xs font-medium text-[#9CA6C2]">Room Code</span>
          <div className="mt-1 font-mono text-4xl font-bold tracking-[0.22em] text-[#FFD066]">
            {room.code}
          </div>
          <button
            onClick={handleCopy}
            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-[#141724] px-4 text-xs font-semibold text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Code Copied' : 'Copy Code'}</span>
          </button>
        </div>

        {/* Player list (only real local user — never fake bots pretending to be online!) */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-[#9CA6C2]">
            <span>Players in Room</span>
            <span className="tabular-nums">1 / {room.maxPlayers}</span>
          </div>
          <div className="mt-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between rounded-xl border border-[#F5B942]/35 bg-[#161B2D] px-4 py-3">
              <div className="flex items-center gap-3">
                <AvatarBadge avatarId={profile.avatarId} size="sm" />
                <div>
                  <div className="text-sm font-semibold text-white">{profile.username}</div>
                  <div className="text-[11px] text-[#FFD066]">Host · Ready on this device</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-white/12 px-4 py-3 text-center text-xs text-[#7E87A3]">
              Waiting slots unlock when Firebase real-time sync is added in Phase 3.
            </div>
          </div>
        </div>

        {room.mode === GameMode.HideSeek && (
          <div className="mt-5 rounded-xl border border-white/10 bg-[#0B0D16] p-4 text-xs">
            <div className="font-semibold text-[#A78BFA]">
              Selected Treasure: {TREASURE_META[room.selectedTreasure].label}
            </div>
            <p className="mt-1 text-[#CBD2E6]">Clue: &ldquo;{room.clueText}&rdquo;</p>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={() => {
              soundEngine.playTap();
              onStartSoloPractice();
            }}
            className="min-h-[48px] w-full rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] hover:bg-[#FFD066]"
          >
            Play Solo Camera Hunt Now
          </button>
          <button
            onClick={onOpenGuide}
            className="min-h-[44px] w-full rounded-xl border border-white/12 text-xs font-semibold text-[#CBD2E6] hover:text-white"
          >
            How to Enable Real Multiplayer (Phase 3 Guide)
          </button>
        </div>
      </div>
    </div>
  );
};
