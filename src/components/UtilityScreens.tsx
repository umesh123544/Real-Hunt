import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Copy,
  Check,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
} from 'lucide-react';
import {
  ArCapabilityReport,
  AvatarId,
  GameMode,
  GameSettings,
  MatchResult,
  PlayerProfile,
  TREASURE_META,
  TreasureKind,
} from '../types/game';
import { probeArCapabilities } from '../lib/arCapabilities';
import {
  FIREBASE_ENV_TEMPLATE,
  RECOMMENDED_FIRESTORE_RULES,
  getFirebaseStatus,
} from '../lib/firebaseConfig';
import { AVATAR_OPTIONS, AvatarBadge } from './AvatarBadge';
import { PWAInstallButton } from './PWAInstallButton';
import { MatchOutcomeBanner } from './MatchOutcomeBanner';
import { soundEngine } from '../lib/audio';

/* 9. Camera Permission Screen */
export const CameraPermissionScreen: React.FC<{
  onStartLiveCamera: () => void;
  onStartStudioPreview: () => void;
  onBack: () => void;
}> = ({ onStartLiveCamera, onStartStudioPreview, onBack }) => {
  const [report, setReport] = useState<ArCapabilityReport | null>(null);

  useEffect(() => {
    void probeArCapabilities().then(setReport);
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl items-center justify-center landscape-shell animate-screen-enter">
      <div className="grid w-full grid-cols-1 gap-5 rounded-3xl border border-white/10 bg-[#111420] p-5 sm:grid-cols-12 sm:items-center sm:p-7">
        <div className="sm:col-span-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3B82F6]/18 text-[#60A5FA]">
            <Camera className="h-6 w-6" />
          </div>

          <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
            Enable Camera View
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#CBD2E6] sm:text-sm">
            CROSSHUNT uses your rear camera during landscape gameplay for live object scanning, target lock, and 3D treasures over your surroundings.
          </p>

          <div className="mt-3.5 rounded-2xl border border-white/10 bg-[#0B0D16] p-3.5 text-xs leading-relaxed text-[#A8B0C8]">
            <div className="font-semibold text-white">Camera Overlay 3D Mode</div>
            <p className="mt-1">
              {report
                ? report.note
                : 'Checking browser camera and WebXR AR capabilities...'}
            </p>
            {report && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#9CA6C2]">
                <span>HTTPS: {report.isSecureContext ? 'Yes' : 'No'}</span>
                <span>Camera API: {report.hasCameraApi ? 'Ready' : 'Missing'}</span>
                <span>WebXR AR: {report.supportsWebXrAr ? 'Detected' : 'Not available'}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:col-span-5">
          <button
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playTap();
              onStartLiveCamera();
            }}
            className="min-h-[48px] w-full rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] hover:bg-[#FFD066]"
          >
            Allow Camera &amp; Start Hunt
          </button>
          <button
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playTap();
              onStartStudioPreview();
            }}
            className="min-h-[46px] w-full rounded-xl border border-white/14 bg-[#1A1F31] text-xs font-semibold text-white hover:border-white/30"
          >
            Play Without Camera (Studio Preview)
          </button>
          <button
            onClick={() => {
              soundEngine.playTap();
              onBack();
            }}
            className="min-h-[40px] w-full rounded-xl text-xs font-medium text-[#9CA6C2] hover:text-white"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};

/* 12. Live Scoreboard / History Screen */
export const ScoreboardScreen: React.FC<{
  profile: PlayerProfile;
  history: MatchResult[];
  onBack: () => void;
}> = ({ profile, history, onBack }) => {
  return (
    <div className="mx-auto w-full max-w-5xl landscape-shell pb-16 sm:pb-10 animate-screen-enter">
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
          <h1 className="font-display text-2xl font-bold text-white">Scoreboard &amp; History</h1>
          <p className="text-xs text-[#9CA6C2]">Your local personal bests and recent hunts</p>
        </div>
      </div>

      <div className="mt-6 rounded-3xl border border-white/10 bg-[#111420] p-5">
        <div className="flex items-center justify-between border-b border-white/8 pb-4">
          <div className="flex items-center gap-3">
            <AvatarBadge avatarId={profile.avatarId} size="md" />
            <div>
              <div className="font-display text-lg font-bold text-white">{profile.username}</div>
              <div className="text-xs text-[#9CA6C2]">
                {profile.matchesPlayed} hunts · {profile.treasuresCollected} treasures found
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#9CA6C2]">Best Score</div>
            <div className="font-display text-2xl font-bold text-[#FFD066] tabular-nums">
              {profile.bestScore.toLocaleString()}
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs text-[#9CA6C2]">
          No fake online players are listed here. Global multi-player leaderboards unlock when Firebase is connected in Phase 3.
        </p>

        <h2 className="mt-6 font-display text-base font-bold text-white">Recent Hunts</h2>
        {history.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-white/12 p-6 text-center text-sm text-[#9CA6C2]">
            No hunts completed yet. Start a Real Hunt round to record your first score!
          </div>
        ) : (
          <div className="mt-3 divide-y divide-white/8">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-3.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-white">
                    Real Hunt · <span className="capitalize">{item.difficulty}</span>
                  </div>
                  <div className="text-xs text-[#9CA6C2]">
                    {item.treasuresFound}/{item.totalTreasures} found ·{' '}
                    {item.usedLiveCamera ? 'Live camera' : 'Studio preview'} ·{' '}
                    {new Date(item.playedAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-[#FFD066] tabular-nums">
                    {item.score.toLocaleString()} pts
                  </div>
                  <div className="text-xs text-[#9CA6C2] tabular-nums">
                    +{item.coinsEarned} coins
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* 13. Game Result Screen */
export const GameResultScreen: React.FC<{
  result: MatchResult;
  isNewBest: boolean;
  onPlayAgain: () => void;
  onDashboard: () => void;
}> = ({ result, isNewBest, onPlayAgain, onDashboard }) => {
  const cleared = result.treasuresFound >= result.totalTreasures;
  const didWin =
    result.mode === GameMode.RealHunt
      ? result.counts.chest >= 1 || cleared
      : cleared || result.treasuresFound >= Math.ceil(result.totalTreasures * 0.6);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl items-center justify-center landscape-shell animate-screen-enter">
      <div
        className={`grid w-full grid-cols-1 gap-5 rounded-3xl border ${
          didWin ? 'border-[#F5B942]/45' : 'border-[#EF4444]/45'
        } bg-[#111420] p-5 sm:grid-cols-12 sm:items-center sm:p-7`}
      >
        <div className="flex flex-col items-center text-center sm:col-span-5">
          <div
            className={`mb-2 flex h-12 w-12 items-center justify-center rounded-2xl ${
              didWin
                ? 'bg-[#F5B942]/20 text-[#FFD066]'
                : 'bg-[#EF4444]/20 text-[#FCA5A5]'
            }`}
          >
            <Trophy className="h-6 w-6" />
          </div>

          <MatchOutcomeBanner
            outcome={didWin ? 'win' : 'lose'}
            size="md"
            align="center"
            subtitle={
              isNewBest
                ? 'New Personal Best'
                : cleared
                ? 'All Treasures Cleared'
                : didWin
                ? 'Mission Accomplished'
                : 'Time Up · Try Again'
            }
          />
          <h1 className="mt-2 font-display text-3xl font-extrabold text-white tabular-nums">
            {result.score.toLocaleString()} pts
          </h1>
          <p className="mt-0.5 text-xs text-[#A8B0C8]">
            {result.treasuresFound} of {result.totalTreasures} treasures · +{result.coinsEarned} coins
          </p>
          <div className="mt-2 flex items-center justify-center gap-3 text-xs text-[#9CA6C2]">
            <span>Best combo: {result.bestCombo}x</span>
            <span>·</span>
            <span>Time left: {result.timeRemaining}s</span>
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:col-span-7">
          {/* Breakdown by treasure kind */}
          <div className="grid grid-cols-2 gap-2.5 text-left">
            {Object.values(TreasureKind).map((kind) => (
              <div
                key={kind}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0D16] px-3.5 py-2.5"
              >
                <span className="text-xs font-medium text-[#CBD2E6]">
                  {TREASURE_META[kind].label}
                </span>
                <span
                  className="font-mono text-sm font-bold tabular-nums"
                  style={{ color: TREASURE_META[kind].accent }}
                >
                  {result.counts[kind]}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => {
                soundEngine.playTap();
                onPlayAgain();
              }}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] hover:bg-[#FFD066]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Play Again</span>
            </button>
            <button
              onClick={() => {
                soundEngine.playTap();
                onDashboard();
              }}
              className="min-h-[48px] w-full rounded-xl border border-white/14 bg-[#1A1F31] text-sm font-semibold text-white hover:border-white/30"
            >
              Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 14. Player Profile Screen */
export const ProfileScreen: React.FC<{
  profile: PlayerProfile;
  onSaveProfile: (username: string, avatarId: AvatarId) => void;
  onBack: () => void;
}> = ({ profile, onSaveProfile, onBack }) => {
  const [name, setName] = useState(profile.username);
  const [avatarId, setAvatarId] = useState<AvatarId>(profile.avatarId);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    soundEngine.playTap();
    onSaveProfile(trimmed, avatarId);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="mx-auto w-full max-w-4xl landscape-shell pb-16 sm:pb-10 animate-screen-enter">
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
        <h1 className="font-display text-xl font-bold text-white sm:text-2xl">Player Profile</h1>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 rounded-3xl border border-white/10 bg-[#111420] p-5 sm:grid-cols-12 sm:items-center sm:p-6">
        <div className="sm:col-span-5">
          <div className="flex items-center gap-4">
            <AvatarBadge avatarId={avatarId} size="lg" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">{profile.username}</h2>
              <p className="text-xs text-[#9CA6C2]">
                Joined {new Date(profile.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              { label: 'Coins', value: profile.totalCoins.toLocaleString() },
              { label: 'Victories', value: String(profile.victories) },
              { label: 'Hunts', value: String(profile.matchesPlayed) },
              { label: 'Best Combo', value: `${profile.bestCombo}x` },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-white/8 bg-[#0B0D16] p-2.5">
                <div className="text-[10px] text-[#9CA6C2]">{stat.label}</div>
                <div className="mt-0.5 font-display text-base font-bold text-white tabular-nums">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sm:col-span-7 sm:border-l sm:border-white/8 sm:pl-5">
          <label htmlFor="edit-name" className="block text-xs font-semibold text-[#CBD2E6]">
            Update Username
          </label>
          <input
            id="edit-name"
            type="text"
            maxLength={18}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/12 bg-[#0B0D16] px-4 text-sm text-white outline-none focus:border-[#F5B942]"
          />

          <div className="mt-3 grid grid-cols-4 gap-2">
            {AVATAR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  soundEngine.playTap();
                  setAvatarId(opt.id);
                }}
                className={`flex flex-col items-center gap-1 rounded-xl border p-2 ${
                  avatarId === opt.id
                    ? 'border-[#F5B942] bg-[#F5B942]/10'
                    : 'border-white/10 bg-[#0B0D16]'
                }`}
              >
                <AvatarBadge avatarId={opt.id} size="sm" className="!h-9 !w-9" />
                <span className="text-[10px] text-[#D1D5DB]">{opt.label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={handleSave}
            className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F]"
          >
            {saved ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save Profile Changes</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

/* 15. Settings Screen */
export const SettingsScreen: React.FC<{
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResetLocalData: () => void;
  onOpenGuide: () => void;
  onBack: () => void;
}> = ({ settings, onUpdateSettings, onResetLocalData, onOpenGuide, onBack }) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const toggle = (
    key: 'sfxEnabled' | 'musicEnabled' | 'vibrationEnabled' | 'reducedEffects' | 'showGunHand'
  ) => {
    soundEngine.playTap();
    onUpdateSettings({ ...settings, [key]: !settings[key] });
  };

  return (
    <div className="mx-auto w-full max-w-5xl landscape-shell pb-16 sm:pb-10 animate-screen-enter">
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
        <h1 className="font-display text-xl font-bold text-white sm:text-2xl">Settings</h1>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="rounded-3xl border border-white/10 bg-[#111420] p-4 sm:col-span-7 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Volume2 className="h-4 w-4 text-[#60A5FA]" />
            <span>Audio &amp; Gameplay View</span>
          </div>
          <div className="mt-4 divide-y divide-white/8">
            {[
              {
                key: 'showGunHand' as const,
                title: 'Show Gun & Hand View',
                desc: 'Display first-person gun, hand & reload animation on camera',
              },
              {
                key: 'sfxEnabled' as const,
                title: 'Collection & Gun Sound Effects',
                desc: 'Gunfire, reload clicks, headshot voice, chimes, and victory',
              },
              {
                key: 'musicEnabled' as const,
                title: 'Ambient Background Music',
                desc: 'Soft procedural synth chord loop during play',
              },
              {
                key: 'vibrationEnabled' as const,
                title: 'Touch Vibration',
                desc: 'Short haptic buzz on supported Android phones',
              },
              {
                key: 'reducedEffects' as const,
                title: 'Battery Saver Mode',
                desc: 'Reduces 3D particle bursts and camera shake',
              },
            ].map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-4 py-3.5">
                <div>
                  <div className="text-sm font-medium text-white">{row.title}</div>
                  <div className="text-xs text-[#9CA6C2]">{row.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(row.key)}
                  aria-pressed={settings[row.key]}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    settings[row.key] ? 'bg-[#F5B942]' : 'bg-[#272C42]'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                      settings[row.key] ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:col-span-5">
        <div className="rounded-3xl border border-white/10 bg-[#111420] p-4 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Camera className="h-4 w-4 text-[#A78BFA]" />
            <span>Default Camera</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {[
              { id: 'environment' as const, label: 'Rear Camera' },
              { id: 'user' as const, label: 'Front Camera' },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  soundEngine.playTap();
                  onUpdateSettings({ ...settings, preferredFacing: opt.id });
                }}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold ${
                  settings.preferredFacing === opt.id
                    ? 'border-[#60A5FA] bg-[#3B82F6]/18 text-white'
                    : 'border-white/10 bg-[#0B0D16] text-[#A8B0C8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#111420] p-4 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone className="h-4 w-4 text-[#FFD066]" />
            <span>Install Game App</span>
          </div>
          <p className="mt-1.5 text-xs text-[#A8B0C8]">
            Add CROSSHUNT to your home screen for full-screen landscape play, quick launch, and offline caching.
          </p>
          <div className="mt-3">
            <PWAInstallButton variant="settings" />
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#111420] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-[#FFD066]" />
            <span>Multiplayer &amp; Setup</span>
          </div>
          <p className="mt-1.5 text-xs text-[#A8B0C8]">
            Status: {getFirebaseStatus().modeLabel}. Open the setup guide to prepare Phase 3 Firebase multiplayer and Vercel deployment.
          </p>
          <button
            onClick={() => {
              soundEngine.playTap();
              onOpenGuide();
            }}
            className="mt-3 min-h-[44px] w-full rounded-xl border border-white/14 bg-[#1A1F31] text-xs font-semibold text-white"
          >
            Open Firebase Setup Guide
          </button>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#111420] p-5">
          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[#FCA5A5]"
            >
              <Trash2 className="h-4 w-4" />
              <span>Reset Local Player Progress</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#FCA5A5]">
                Clear local score, coins, and profile?
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] rounded-lg px-3 text-xs text-[#CBD2E6]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    soundEngine.playTap();
                    onResetLocalData();
                  }}
                  className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white"
                >
                  Yes, Reset
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};

/* Beginner-Friendly Firebase Setup Guide Screen */
export const FirebaseGuideScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [copiedKey, setCopiedKey] = useState<'env' | 'rules' | null>(null);
  const status = getFirebaseStatus();

  const copyText = (text: string, which: 'env' | 'rules') => {
    soundEngine.playTap();
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(which);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="mx-auto w-full max-w-4xl landscape-shell pb-16 sm:pb-10 animate-screen-enter">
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
          <h1 className="font-display text-2xl font-bold text-white">Firebase Setup Guide</h1>
          <p className="text-xs text-[#9CA6C2]">
            Current status: {status.modeLabel}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-5 text-sm leading-relaxed text-[#CBD2E6]">
        <section className="rounded-3xl border border-white/10 bg-[#111420] p-6">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-[#F5B942]" />
            <span>Step-by-Step for Beginners (Phase 3)</span>
          </div>
          <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-xs sm:text-sm">
            <li>Firebase Cloud Firestore is already provisioned for project <span className="font-mono text-white">graphite-yardage-tghtt</span>.</li>
            <li>Google Sign-In works immediately out of the box for creating and joining multiplayer rooms.</li>
            <li>To also enable Guest (Anonymous) Sign-In: open Firebase Console → Authentication → Sign-in method → enable <span className="text-white font-semibold">Anonymous</span>.</li>
            <li>Two-phone test: Phone A creates a room on Wi-Fi, Phone B joins with the 6-character code on mobile data, both tap Ready, test disconnect/reconnect, then host starts the synchronized 5-second countdown.</li>
            <li>Full security rules are deployed in <span className="font-mono text-white">/firestore.rules</span>. See <span className="font-mono text-white">FIREBASE_SETUP_GUIDE.md</span> for the complete test checklist.</li>
          </ol>
        </section>

        <section className="rounded-3xl border border-white/10 bg-[#111420] p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              Environment Variables (.env)
            </h2>
            <button
              onClick={() => copyText(FIREBASE_ENV_TEMPLATE, 'env')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-white"
            >
              {copiedKey === 'env' ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'env' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-[#08090F] p-4 font-mono text-xs text-[#93C5FD]">
            {FIREBASE_ENV_TEMPLATE}
          </pre>
        </section>

        <section className="rounded-3xl border border-white/10 bg-[#111420] p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              Recommended Firestore Rules
            </h2>
            <button
              onClick={() => copyText(RECOMMENDED_FIRESTORE_RULES, 'rules')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-white"
            >
              {copiedKey === 'rules' ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'rules' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-[#08090F] p-4 font-mono text-xs text-[#A7F3D0]">
            {RECOMMENDED_FIRESTORE_RULES}
          </pre>
          <p className="mt-3 text-xs text-[#9CA6C2]">
            Note on fair play: client-side rules block duplicate overwrites and expired rooms, while full anti-cheat score verification requires Cloud Functions or a trusted backend server.
          </p>
        </section>
      </div>
    </div>
  );
};
