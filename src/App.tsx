import { useCallback, useEffect, useRef, useState } from 'react';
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
  assignWeaponLoadoutSlot,
  awardPvpMatchCoins,
  clearLocalData,
  createDefaultProfile,
  equipWeapon,
  getAttachedScopes,
  getEquippedWeapon,
  getUnlockedWeapons,
  getWeaponLoadout,
  loadMatchHistory,
  loadProfile,
  loadSettings,
  purchaseScope,
  purchaseWeapon,
  saveMatchResult,
  saveProfile,
  saveSettings,
} from './lib/storage';
import { PvpWeaponId } from './lib/pvpWeapons';
import { soundEngine } from './lib/audio';
import { isFullscreenActive, requestLandscapeFullscreen } from './lib/orientation';
import { doc, getDoc } from 'firebase/firestore';
import { db, subscribeAuth, testFirestoreConnection } from './lib/firebase';
import { MultiplayerRoomDoc, syncPlayerProfile } from './lib/multiplayerService';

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
} from './components/EntryScreens';
import { GameLauncherScreen } from './components/GameLauncherScreen';
import {
  LiveCreateRoomScreen,
  LiveJoinRoomScreen,
  LiveLobbyScreen,
} from './components/MultiplayerScreens';
import {
  CameraPermissionScreen,
  FirebaseGuideScreen,
  GameResultScreen,
  ProfileSaveExtras,
  ProfileScreen,
  ScoreboardScreen,
  SettingsScreen,
} from './components/UtilityScreens';
import { CameraGameScreen } from './components/CameraGameScreen';
import { RealHuntCameraScreen } from './components/RealHuntCameraScreen';
import { FriendBattleScreen } from './components/FriendBattleScreen';
import { HideSeekScreen } from './components/HideSeekScreen';
import { PvpBattleScreen } from './components/PvpBattleScreen';
import { ZombieBattleScreen } from './components/ZombieBattleScreen';
import { WeaponArmoryModal } from './components/PvpCombatVfx';
import { LandscapeGuard } from './components/LandscapeGuard';
import { OfflineIndicator } from './components/PWAInstallButton';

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
  const [pendingJoinCode, setPendingJoinCode] = useState<string>(() => {
    try {
      const q = new URL(window.location.href).searchParams.get('room');
      return q && /^[A-Z0-9]{6}$/i.test(q) ? q.toUpperCase() : '';
    } catch {
      return '';
    }
  });
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [hasSavedSession] = useState<boolean>(() => Boolean(loadActiveSession()));
  const [sessionRestoreDone, setSessionRestoreDone] = useState<boolean>(
    () => !loadActiveSession()
  );
  const [lastResult, setLastResult] = useState<MatchResult | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const profileRef = useRef<PlayerProfile | null>(profile);
  profileRef.current = profile;

  useEffect(() => {
    void testFirestoreConnection();
    return subscribeAuth((user) => {
      setAuthUser(user);
      if (user && !user.isAnonymous) {
        setProfile((prev) => {
          const base = prev ?? createDefaultProfile(user.displayName?.trim().slice(0, 18) || 'Hunter');
          const hasCustomPhoto = Boolean(base.photoUrl && base.photoUrl.startsWith('data:'));
          const nextPhoto = hasCustomPhoto ? base.photoUrl : base.photoUrl ?? user.photoURL ?? undefined;
          const nextEmail = user.email ?? base.email;
          const nextUsername =
            base.username === 'Hunter' && user.displayName
              ? user.displayName.trim().slice(0, 18)
              : base.username;
          if (
            nextPhoto === base.photoUrl &&
            nextEmail === base.email &&
            nextUsername === base.username &&
            base.authProvider === 'google'
          ) {
            return prev;
          }
          const updated: PlayerProfile = {
            ...base,
            username: nextUsername,
            photoUrl: nextPhoto,
            email: nextEmail,
            authProvider: 'google',
          };
          saveProfile(updated);
          return updated;
        });
      }
    });
  }, []);

  // Always keep the game in immersive fullscreen mode (auto-enter + reliable gesture re-entry)
  useEffect(() => {
    let inFlight = false;
    const triggerFullscreen = () => {
      if (inFlight || isFullscreenActive()) return;
      inFlight = true;
      void requestLandscapeFullscreen().finally(() => {
        inFlight = false;
      });
    };

    triggerFullscreen();

    const ensureFullscreen = (ev: Event) => {
      if (isFullscreenActive()) return;
      const target = ev.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'file') {
        return;
      }
      triggerFullscreen();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerFullscreen();
      }
    };

    // Android Chrome / ColorOS grant transient activation on click, touchend, and pointerup
    window.addEventListener('pointerup', ensureFullscreen, { capture: true });
    window.addEventListener('touchend', ensureFullscreen, { capture: true });
    window.addEventListener('click', ensureFullscreen, { capture: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerup', ensureFullscreen, { capture: true });
      window.removeEventListener('touchend', ensureFullscreen, { capture: true });
      window.removeEventListener('click', ensureFullscreen, { capture: true });
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Refresh recovery: restore active shared match or lobby without restarting the match
  useEffect(() => {
    if (sessionRestoreDone) return;
    if (!authUser) {
      const timer = window.setTimeout(() => {
        setSessionRestoreDone(true);
        setScreen((curr) =>
          curr === AppScreen.Splash ? AppScreen.Dashboard : curr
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
            curr === AppScreen.Splash ? AppScreen.Dashboard : curr
          );
          return;
        }
        const roomData = roomSnap.data() as MultiplayerRoomDoc;
        if (!roomData.playerIds.includes(authUser.uid) && roomData.status !== 'ended') {
          setPendingJoinCode(saved.roomCode);
          clearActiveSession();
          setScreen((curr) =>
            curr === AppScreen.Splash ? AppScreen.JoinRoom : curr
          );
          return;
        }
        if (!roomData.playerIds.includes(authUser.uid) || roomData.status === 'ended') {
          clearActiveSession();
          setScreen((curr) =>
            curr === AppScreen.Splash ? AppScreen.Dashboard : curr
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
            curr === AppScreen.Splash ? AppScreen.Dashboard : curr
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

  const handleToggleShowGunHand = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, showGunHand: !prev.showGunHand };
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
    (username: string, avatarId: AvatarId, extras?: ProfileSaveExtras) => {
      const base = profileRef.current ?? createDefaultProfile(username);
      const updated: PlayerProfile = {
        ...base,
        username,
        avatarId,
        photoUrl:
          extras && 'photoUrl' in extras
            ? extras.photoUrl === null
              ? undefined
              : extras.photoUrl ?? base.photoUrl
            : base.photoUrl,
        email:
          extras && 'email' in extras
            ? extras.email === null
              ? undefined
              : extras.email ?? base.email
            : base.email,
        authProvider: extras?.authProvider ?? base.authProvider,
      };
      profileRef.current = updated;
      setProfile(updated);
      saveProfile(updated);
      if (authUser) {
        void syncPlayerProfile(updated).catch(() => {});
      }
    },
    [authUser]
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
    setScreen(AppScreen.Dashboard);
  }, []);

  const activeProfile = profile ?? createDefaultProfile('Hunter');

  const handleBuyWeapon = useCallback((weaponId: PvpWeaponId): boolean => {
    const current = profileRef.current ?? createDefaultProfile('Hunter');
    const res = purchaseWeapon(current, weaponId);
    if (!res.ok) return false;
    profileRef.current = res.profile;
    setProfile(res.profile);
    return true;
  }, []);

  const handleBuyScope = useCallback((weaponId: PvpWeaponId): boolean => {
    const current = profileRef.current ?? createDefaultProfile('Hunter');
    const res = purchaseScope(current, weaponId);
    if (!res.ok) return false;
    profileRef.current = res.profile;
    setProfile(res.profile);
    return true;
  }, []);

  const handleEquipWeapon = useCallback((weaponId: PvpWeaponId) => {
    const current = profileRef.current ?? createDefaultProfile('Hunter');
    const next = equipWeapon(current, weaponId);
    profileRef.current = next;
    setProfile(next);
  }, []);

  const handleAwardPvpCoins = useCallback(
    (coins: number, won: boolean) => {
      setProfile((prev) => {
        const current = prev ?? createDefaultProfile('Hunter');
        return awardPvpMatchCoins(current, coins, won);
      });
    },
    []
  );

  return (
    <div className="min-h-dvh w-full bg-[#08090F] text-[#F4F5F8]">
      <LandscapeGuard />
      <OfflineIndicator />
      {screen === AppScreen.Splash && (
        <SplashScreen
          onDone={() => {
            if (hasSavedSession && !sessionRestoreDone) return;
            setScreen(AppScreen.Dashboard);
          }}
        />
      )}

      {screen === AppScreen.Setup && (
        <PlayerSetupScreen
          initialName={profile?.username ?? ''}
          initialAvatar={profile?.avatarId ?? AvatarId.Explorer}
          onComplete={handleCompleteSetup}
        />
      )}

      {(screen === AppScreen.Dashboard ||
        screen === AppScreen.Welcome ||
        screen === AppScreen.Modes) && (
        <GameLauncherScreen
          profile={activeProfile}
          settings={settings}
          selectedDifficulty={selectedDifficulty}
          onSelectDifficulty={setSelectedDifficulty}
          onPlaySolo={(mode) => {
            setSelectedMode(mode);
            setScreen(AppScreen.CameraPermission);
          }}
          onPlayZombieSolo={() => {
            setSelectedMode(GameMode.PvpBattle);
            setScreen(AppScreen.ZombieBattle);
          }}
          onCreateRoom={(mode) => {
            setSelectedMode(mode);
            setScreen(AppScreen.CreateRoom);
          }}
          onJoinRoom={() => setScreen(AppScreen.JoinRoom)}
          onOpenScoreboard={() => setScreen(AppScreen.Scoreboard)}
          onOpenShop={() => setShopOpen(true)}
          onOpenProfile={() => setScreen(AppScreen.Profile)}
          onOpenSettings={() => setScreen(AppScreen.Settings)}
          onToggleMute={handleToggleMute}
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
          initialCode={pendingJoinCode}
          onRoomJoined={(room) => {
            setPendingJoinCode('');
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
          profile={activeProfile}
          authUser={authUser}
          settings={settings}
          onBuyWeapon={handleBuyWeapon}
          onBuyScope={handleBuyScope}
          onEquipWeapon={handleEquipWeapon}
          onAwardMatchCoins={handleAwardPvpCoins}
          onToggleMute={handleToggleMute}
          onToggleShowGunHand={handleToggleShowGunHand}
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

      {screen === AppScreen.ZombieBattle && (
        <ZombieBattleScreen
          profile={activeProfile}
          settings={settings}
          onBuyWeapon={handleBuyWeapon}
          onBuyScope={handleBuyScope}
          onEquipWeapon={handleEquipWeapon}
          onAwardMatchCoins={handleAwardPvpCoins}
          onToggleMute={handleToggleMute}
          onToggleShowGunHand={handleToggleShowGunHand}
          onExit={() => setScreen(AppScreen.Dashboard)}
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
          authUser={authUser}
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
          onBack={() => setScreen(AppScreen.Dashboard)}
        />
      )}

      {shopOpen && (
        <WeaponArmoryModal
          selectedId={getEquippedWeapon(activeProfile)}
          unlockedIds={getUnlockedWeapons(activeProfile)}
          attachedScopes={getAttachedScopes(activeProfile)}
          coins={activeProfile.totalCoins}
          loadout={getWeaponLoadout(activeProfile)}
          onSelectSlot={(slot, id) => {
            const next = assignWeaponLoadoutSlot(activeProfile, slot, id);
            handleEquipWeapon(next[0]);
          }}
          onSelect={handleEquipWeapon}
          onBuy={handleBuyWeapon}
          onBuyScope={handleBuyScope}
          onClose={() => setShopOpen(false)}
        />
      )}
    </div>
  );
}
