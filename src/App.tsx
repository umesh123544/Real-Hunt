import { useCallback, useEffect, useMemo, useState } from 'react';
import { Compass, Home, Trophy, User } from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  AppScreen,
  AvatarId,
  DifficultyLevel,
  GameMode,
  GameSettings,
  MatchResult,
  PlayerProfile,
} from './types/game';
import {
  clearLocalData,
  createDefaultProfile,
  loadMatchHistory,
  loadProfile,
  loadSettings,
  saveMatchResult,
  saveProfile,
  saveSettings,
} from './lib/storage';
import { soundEngine } from './lib/audio';
import { getFirebaseStatus } from './lib/firebaseConfig';
import { subscribeAuth, testFirestoreConnection } from './lib/firebase';
import { MultiplayerRoomDoc } from './lib/multiplayerService';
import {
  PlayerSetupScreen,
  SplashScreen,
  WelcomeScreen,
} from './components/EntryScreens';
import {
  DashboardScreen,
  ModeSelectionScreen,
} from './components/DashboardScreens';
import {
  LiveCreateRoomScreen,
  LiveJoinRoomScreen,
  LiveLobbyScreen,
} from './components/MultiplayerScreens';
import {
  CameraPermissionScreen,
  FirebaseGuideScreen,
  GameResultScreen,
  ProfileScreen,
  ScoreboardScreen,
  SettingsScreen,
} from './components/UtilityScreens';
import { CameraGameScreen } from './components/CameraGameScreen';
import { FriendBattleScreen } from './components/FriendBattleScreen';

const BOTTOM_NAV_SCREENS = new Set<AppScreen>([
  AppScreen.Dashboard,
  AppScreen.Modes,
  AppScreen.Scoreboard,
  AppScreen.Profile,
  AppScreen.Settings,
]);

export default function App() {
  const [screen, setScreen] = useState<AppScreen>(AppScreen.Splash);
  const [profile, setProfile] = useState<PlayerProfile | null>(() => loadProfile());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [history, setHistory] = useState<MatchResult[]>(() => loadMatchHistory());

  const [selectedMode, setSelectedMode] = useState<GameMode>(GameMode.RealHunt);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>(
    DifficultyLevel.Casual
  );
  const [startWithCamera, setStartWithCamera] = useState(true);
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoomDoc | null>(null);
  const [activeBattleMatchId, setActiveBattleMatchId] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);

  const firebaseStatus = useMemo(() => getFirebaseStatus(), []);

  useEffect(() => {
    void testFirestoreConnection();
    return subscribeAuth((user) => {
      setAuthUser(user);
    });
  }, []);

  useEffect(() => {
    soundEngine.setPreferences(settings.sfxEnabled, settings.musicEnabled);
  }, [settings.sfxEnabled, settings.musicEnabled]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, sfxEnabled: !prev.sfxEnabled };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleCompleteSetup = useCallback(
    (username: string, avatarId: AvatarId) => {
      const base = profile ?? createDefaultProfile(username);
      const updated: PlayerProfile = { ...base, username, avatarId };
      setProfile(updated);
      saveProfile(updated);
      setScreen(AppScreen.Dashboard);
    },
    [profile]
  );

  const handleSaveProfile = useCallback(
    (username: string, avatarId: AvatarId) => {
      if (!profile) return;
      const updated: PlayerProfile = { ...profile, username, avatarId };
      setProfile(updated);
      saveProfile(updated);
    },
    [profile]
  );

  const handleStartGame = useCallback((withCamera: boolean) => {
    setStartWithCamera(withCamera);
    setScreen(AppScreen.CameraGame);
  }, []);

  const handleMatchComplete = useCallback(
    (result: MatchResult) => {
      const updatedHistory = saveMatchResult(result);
      setHistory(updatedHistory);
      setLastResult(result);

      setProfile((prev) => {
        if (!prev) return prev;
        const beatBest = result.score > prev.bestScore;
        setIsNewBest(beatBest && prev.matchesPlayed > 0);

        const won =
          result.treasuresFound >= Math.ceil(result.totalTreasures * 0.7);
        const updated: PlayerProfile = {
          ...prev,
          totalCoins: prev.totalCoins + result.coinsEarned,
          totalScore: prev.totalScore + result.score,
          victories: prev.victories + (won ? 1 : 0),
          matchesPlayed: prev.matchesPlayed + 1,
          treasuresCollected: prev.treasuresCollected + result.treasuresFound,
          bestScore: Math.max(prev.bestScore, result.score),
          bestCombo: Math.max(prev.bestCombo, result.bestCombo),
          dailyCollectedToday: prev.dailyCollectedToday + result.treasuresFound,
        };
        saveProfile(updated);
        return updated;
      });

      setScreen(AppScreen.Results);
    },
    []
  );

  const handleResetLocalData = useCallback(() => {
    clearLocalData();
    setProfile(null);
    setHistory([]);
    setLastResult(null);
    setActiveRoom(null);
    setScreen(AppScreen.Welcome);
  }, []);

  const activeProfile = profile ?? createDefaultProfile('Hunter');
  const showBottomNav = BOTTOM_NAV_SCREENS.has(screen) && Boolean(profile);

  return (
    <div className="min-h-dvh w-full bg-[#08090F] text-[#F4F5F8]">
      {screen === AppScreen.Splash && (
        <SplashScreen onDone={() => setScreen(AppScreen.Welcome)} />
      )}

      {screen === AppScreen.Welcome && (
        <WelcomeScreen
          hasProfile={Boolean(profile)}
          onStart={() =>
            setScreen(profile ? AppScreen.Dashboard : AppScreen.Setup)
          }
          onOpenGuide={() => setScreen(AppScreen.FirebaseGuide)}
        />
      )}

      {screen === AppScreen.Setup && (
        <PlayerSetupScreen
          initialName={profile?.username ?? ''}
          initialAvatar={profile?.avatarId ?? AvatarId.Explorer}
          onComplete={handleCompleteSetup}
        />
      )}

      {screen === AppScreen.Dashboard && (
        <DashboardScreen
          profile={activeProfile}
          firebaseLabel={firebaseStatus.modeLabel}
          onPlayNow={(mode) => {
            setSelectedMode(mode);
            setScreen(AppScreen.CameraPermission);
          }}
          onOpenModes={() => setScreen(AppScreen.Modes)}
          onOpenScoreboard={() => setScreen(AppScreen.Scoreboard)}
          onOpenSettings={() => setScreen(AppScreen.Settings)}
          onOpenProfile={() => setScreen(AppScreen.Profile)}
          onOpenCreateRoom={(mode) => {
            setSelectedMode(mode);
            setScreen(AppScreen.CreateRoom);
          }}
          onOpenJoinRoom={() => setScreen(AppScreen.JoinRoom)}
          onOpenGuide={() => setScreen(AppScreen.FirebaseGuide)}
        />
      )}

      {screen === AppScreen.Modes && (
        <ModeSelectionScreen
          selectedDifficulty={selectedDifficulty}
          onSelectDifficulty={setSelectedDifficulty}
          onStartRealHunt={() => {
            setSelectedMode(GameMode.RealHunt);
            setScreen(AppScreen.CameraPermission);
          }}
          onOpenCreateRoom={(mode) => {
            setSelectedMode(mode);
            setScreen(AppScreen.CreateRoom);
          }}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.CreateRoom && (
        <LiveCreateRoomScreen
          initialMode={selectedMode}
          profile={activeProfile}
          difficulty={selectedDifficulty}
          authUser={authUser}
          onRoomCreated={(room) => {
            setActiveRoom(room);
            setScreen(AppScreen.Lobby);
          }}
          onOpenGuide={() => setScreen(AppScreen.FirebaseGuide)}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.JoinRoom && (
        <LiveJoinRoomScreen
          profile={activeProfile}
          authUser={authUser}
          onRoomJoined={(room) => {
            setActiveRoom(room);
            setScreen(AppScreen.Lobby);
          }}
          onOpenGuide={() => setScreen(AppScreen.FirebaseGuide)}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.Lobby && activeRoom && authUser && (
        <LiveLobbyScreen
          initialRoom={activeRoom}
          authUser={authUser}
          onStartMatch={(room) => {
            setSelectedMode(room.mode);
            setSelectedDifficulty(room.difficulty);
            if (room.mode === GameMode.FriendBattle && room.currentMatchId) {
              setActiveRoom(room);
              setActiveBattleMatchId(room.currentMatchId);
              setScreen(AppScreen.FriendBattle);
            } else {
              setScreen(AppScreen.CameraPermission);
            }
          }}
          onLeave={() => {
            setActiveRoom(null);
            setActiveBattleMatchId(null);
            setScreen(AppScreen.Dashboard);
          }}
        />
      )}

      {screen === AppScreen.FriendBattle && activeRoom && activeBattleMatchId && authUser && (
        <FriendBattleScreen
          matchId={activeBattleMatchId}
          roomCode={activeRoom.code}
          profile={activeProfile}
          authUser={authUser}
          settings={settings}
          onToggleMute={handleToggleMute}
          onSwitchMatch={(nextMatchId) => setActiveBattleMatchId(nextMatchId)}
          onExit={() => {
            setActiveBattleMatchId(null);
            setActiveRoom(null);
            setScreen(AppScreen.Dashboard);
          }}
        />
      )}

      {screen === AppScreen.CameraPermission && (
        <CameraPermissionScreen
          onStartLiveCamera={() => handleStartGame(true)}
          onStartStudioPreview={() => handleStartGame(false)}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.CameraGame && (
        <CameraGameScreen
          mode={selectedMode}
          difficulty={selectedDifficulty}
          settings={settings}
          startWithCamera={startWithCamera}
          onToggleMute={handleToggleMute}
          onExit={() => setScreen(AppScreen.Dashboard)}
          onComplete={handleMatchComplete}
        />
      )}

      {screen === AppScreen.Results && lastResult && (
        <GameResultScreen
          result={lastResult}
          isNewBest={isNewBest}
          onPlayAgain={() => setScreen(AppScreen.CameraPermission)}
          onDashboard={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.Scoreboard && (
        <ScoreboardScreen
          profile={activeProfile}
          history={history}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.Profile && (
        <ProfileScreen
          profile={activeProfile}
          onSaveProfile={handleSaveProfile}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.Settings && (
        <SettingsScreen
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResetLocalData={handleResetLocalData}
          onOpenGuide={() => setScreen(AppScreen.FirebaseGuide)}
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {screen === AppScreen.FirebaseGuide && (
        <FirebaseGuideScreen
          onBack={() => setScreen(profile ? AppScreen.Dashboard : AppScreen.Welcome)}
        />
      )}

      {/* Mobile-Only Fixed Bottom Tab Bar (Thumb Zone, compact <= 15% cap) */}
      {showBottomNav && (
        <nav
          aria-label="Primary mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0B0D16]/95 pb-safe sm:hidden"
        >
          <div className="grid h-16 grid-cols-4 items-center">
            {[
              { id: AppScreen.Dashboard, label: 'Home', Icon: Home },
              { id: AppScreen.Modes, label: 'Modes', Icon: Compass },
              { id: AppScreen.Scoreboard, label: 'Ranks', Icon: Trophy },
              { id: AppScreen.Profile, label: 'Profile', Icon: User },
            ].map(({ id, label, Icon }) => {
              const active = screen === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    soundEngine.playTap();
                    setScreen(id);
                  }}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
                    active ? 'text-[#FFD066]' : 'text-[#8B93AC]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
