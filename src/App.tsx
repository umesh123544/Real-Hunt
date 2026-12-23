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
import { doc, getDoc } from 'firebase/firestore';
import { db, subscribeAuth, testFirestoreConnection } from './lib/firebase';
import { MultiplayerRoomDoc } from './lib/multiplayerService';

const ACTIVE_SESSION_KEY = 'real_hunt_active_session_v1';

function saveActiveSession(roomCode: string, matchId: string | null) {
  try {
    sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ roomCode, matchId }));
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    if (matchId) url.searchParams.set('match', matchId);
    else url.searchParams.delete('match');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore storage errors
  }
}

function clearActiveSession() {
  try {
    sessionStorage.removeItem(ACTIVE_SESSION_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('match');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore storage errors
  }
}

function loadActiveSession(): { roomCode: string; matchId: string | null } | null {
  try {
    const url = new URL(window.location.href);
    const qRoom = url.searchParams.get('room');
    const qMatch = url.searchParams.get('match');
    if (qRoom && /^[A-Z0-9]{6}$/i.test(qRoom)) {
      return { roomCode: qRoom.toUpperCase(), matchId: qMatch || null };
    }
    const raw = sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { roomCode?: string; matchId?: string | null };
    if (parsed.roomCode && /^[A-Z0-9]{6}$/i.test(parsed.roomCode)) {
      return { roomCode: parsed.roomCode.toUpperCase(), matchId: parsed.matchId || null };
    }
  } catch {
    // ignore
  }
  return null;
}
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
import { RealHuntCameraScreen } from './components/RealHuntCameraScreen';
import { FriendBattleScreen } from './components/FriendBattleScreen';
import { HideSeekScreen } from './components/HideSeekScreen';
import { PvpBattleScreen } from './components/PvpBattleScreen';
import { LandscapeGuard } from './components/LandscapeGuard';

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
  const [useRealObjectScan, setUseRealObjectScan] = useState(true);
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoomDoc | null>(null);
  const [activeBattleMatchId, setActiveBattleMatchId] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [hasSavedSession] = useState<boolean>(() => Boolean(loadActiveSession()));
  const [sessionRestoreDone, setSessionRestoreDone] = useState<boolean>(
    () => !loadActiveSession()
  );
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);

  const firebaseStatus = useMemo(() => getFirebaseStatus(), []);

  useEffect(() => {
    void testFirestoreConnection();
    return subscribeAuth((user) => {
      setAuthUser(user);
    });
  }, []);

  // Refresh recovery: restore active shared match or lobby without restarting the match
  useEffect(() => {
    if (sessionRestoreDone) return;
    if (!authUser) {
      const timer = window.setTimeout(() => {
        setSessionRestoreDone(true);
        setScreen((curr) =>
          curr === AppScreen.Splash ? (profile ? AppScreen.Dashboard : AppScreen.Welcome) : curr
        );
      }, 2500);
      return () => window.clearTimeout(timer);
    }
    if (activeRoom || activeBattleMatchId) {
      setSessionRestoreDone(true);
      return;
    }
    const saved = loadActiveSession();
    if (!saved) {
      setSessionRestoreDone(true);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const roomSnap = await getDoc(doc(db, 'rooms', saved.roomCode));
        if (cancelled) return;
        if (!roomSnap.exists()) {
          clearActiveSession();
          setScreen((curr) =>
            curr === AppScreen.Splash ? (profile ? AppScreen.Dashboard : AppScreen.Welcome) : curr
          );
          return;
        }
        const roomData = roomSnap.data() as MultiplayerRoomDoc;
        if (!roomData.playerIds.includes(authUser.uid) || roomData.status === 'ended') {
          clearActiveSession();
          setScreen((curr) =>
            curr === AppScreen.Splash ? (profile ? AppScreen.Dashboard : AppScreen.Welcome) : curr
          );
          return;
        }
        setActiveRoom(roomData);
        setSelectedMode(roomData.mode);
        setSelectedDifficulty(roomData.difficulty);
        const targetMatchId = saved.matchId || roomData.currentMatchId || null;
        if (targetMatchId && (roomData.status === 'starting' || roomData.status === 'playing')) {
          setActiveBattleMatchId(targetMatchId);
          setScreen(
            roomData.mode === GameMode.HideSeek
              ? AppScreen.HideSeek
              : roomData.mode === GameMode.PvpBattle
                ? AppScreen.PvpBattle
                : AppScreen.FriendBattle
          );
        } else {
          setScreen(AppScreen.Lobby);
        }
      } catch (err) {
        console.error('[REAL HUNT] Failed to restore session on refresh:', err);
        if (!cancelled) {
          setScreen((curr) =>
            curr === AppScreen.Splash ? (profile ? AppScreen.Dashboard : AppScreen.Welcome) : curr
          );
        }
      } finally {
        if (!cancelled) setSessionRestoreDone(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUser, activeRoom, activeBattleMatchId, sessionRestoreDone, profile]);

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
    setUseRealObjectScan(withCamera);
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
      <LandscapeGuard />
      {screen === AppScreen.Splash && (
        <SplashScreen
          onDone={() => {
            if (hasSavedSession && !sessionRestoreDone) return;
            setScreen(AppScreen.Welcome);
          }}
        />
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
            saveActiveSession(room.code, null);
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
            setSelectedMode(room.mode);
            setSelectedDifficulty(room.difficulty);
            if (
              room.currentMatchId &&
              (room.status === 'starting' || room.status === 'playing')
            ) {
              setActiveBattleMatchId(room.currentMatchId);
              saveActiveSession(room.code, room.currentMatchId);
              setScreen(
                room.mode === GameMode.HideSeek
                  ? AppScreen.HideSeek
                  : room.mode === GameMode.PvpBattle
                    ? AppScreen.PvpBattle
                    : AppScreen.FriendBattle
              );
            } else {
              saveActiveSession(room.code, room.currentMatchId || null);
              setScreen(AppScreen.Lobby);
            }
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
            if (room.currentMatchId) {
              setActiveRoom(room);
              setActiveBattleMatchId(room.currentMatchId);
              saveActiveSession(room.code, room.currentMatchId);
              setScreen(
                room.mode === GameMode.HideSeek
                  ? AppScreen.HideSeek
                  : room.mode === GameMode.PvpBattle
                    ? AppScreen.PvpBattle
                    : AppScreen.FriendBattle
              );
            }
          }}
          onLeave={() => {
            clearActiveSession();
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
          clueText={activeRoom.mode === GameMode.HideSeek ? activeRoom.clueText : undefined}
          profile={activeProfile}
          authUser={authUser}
          settings={settings}
          onToggleMute={handleToggleMute}
          onSwitchMatch={(nextMatchId) => {
            setActiveBattleMatchId(nextMatchId);
            saveActiveSession(activeRoom.code, nextMatchId);
          }}
          onExit={() => {
            clearActiveSession();
            setActiveBattleMatchId(null);
            setActiveRoom(null);
            setScreen(AppScreen.Dashboard);
          }}
        />
      )}

      {screen === AppScreen.HideSeek && activeRoom && activeBattleMatchId && authUser && (
        <HideSeekScreen
          matchId={activeBattleMatchId}
          roomCode={activeRoom.code}
          authUser={authUser}
          settings={settings}
          onToggleMute={handleToggleMute}
          onSwitchMatch={(nextMatchId) => {
            setActiveBattleMatchId(nextMatchId);
            saveActiveSession(activeRoom.code, nextMatchId);
          }}
          onExit={() => {
            clearActiveSession();
            setActiveBattleMatchId(null);
            setActiveRoom(null);
            setScreen(AppScreen.Dashboard);
          }}
        />
      )}

      {screen === AppScreen.PvpBattle && activeRoom && activeBattleMatchId && authUser && (
        <PvpBattleScreen
          matchId={activeBattleMatchId}
          roomCode={activeRoom.code}
          authUser={authUser}
          settings={settings}
          onToggleMute={handleToggleMute}
          onSwitchMatch={(nextMatchId) => {
            setActiveBattleMatchId(nextMatchId);
            saveActiveSession(activeRoom.code, nextMatchId);
          }}
          onExit={() => {
            clearActiveSession();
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

      {screen === AppScreen.CameraGame &&
        (selectedMode === GameMode.RealHunt && useRealObjectScan ? (
          <RealHuntCameraScreen
            difficulty={selectedDifficulty}
            settings={settings}
            startWithCamera={startWithCamera}
            onToggleMute={handleToggleMute}
            onSwitchToClassic3D={() => setUseRealObjectScan(false)}
            onExit={() => setScreen(AppScreen.Dashboard)}
            onComplete={handleMatchComplete}
          />
        ) : (
          <CameraGameScreen
            mode={selectedMode}
            difficulty={selectedDifficulty}
            settings={settings}
            startWithCamera={startWithCamera}
            onToggleMute={handleToggleMute}
            onExit={() => setScreen(AppScreen.Dashboard)}
            onComplete={handleMatchComplete}
          />
        ))}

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

      {/* Mobile-Only Fixed Bottom Tab Bar (compact landscape-safe height) */}
      {showBottomNav && (
        <nav
          aria-label="Primary mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0B0D16]/95 pb-safe px-safe sm:hidden"
        >
          <div className="grid h-12 grid-cols-4 items-center">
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
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                    active ? 'text-[#FFD066]' : 'text-[#8B93AC]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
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
