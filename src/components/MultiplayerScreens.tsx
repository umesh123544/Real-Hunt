import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  LogOut,
  Play,
  QrCode,
  Share2,
  ShieldAlert,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  DifficultyLevel,
  GameMode,
  PlayerProfile,
  TREASURE_META,
  TreasureKind,
} from '../types/game';
import {
  getFirebaseProjectInfo,
  signInGuest,
  signInWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import {
  MultiplayerRoomDoc,
  RoomPlayerDoc,
  createMultiplayerRoom,
  isPlayerEffectivelyOnline,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  markRoomPlaying,
  sendPresenceHeartbeat,
  subscribeRoom,
  subscribeRoomPlayers,
  syncPlayerProfile,
  togglePlayerReady,
} from '../lib/multiplayerService';
import { createBattleMatch } from '../lib/battleService';
import { createHideSeekMatch } from '../lib/hideSeekService';
import { createPvpMatch } from '../lib/pvpBattleService';
import { AvatarBadge } from './AvatarBadge';
import { soundEngine } from '../lib/audio';
import { QrScannerModal, RoomQrCard, buildRoomInviteUrl } from './RoomQrWidgets';

interface AuthGateProps {
  onSignedIn: () => void;
  onOpenGuide: () => void;
}

const AuthGateCard: React.FC<AuthGateProps> = ({ onSignedIn, onOpenGuide }) => {
  const [busy, setBusy] = useState<'guest' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsAnonEnable, setNeedsAnonEnable] = useState(false);

  const handleGuest = async () => {
    soundEngine.playTap();
    setBusy('guest');
    setError(null);
    setNeedsAnonEnable(false);
    const res = await signInGuest();
    setBusy(null);
    if (res.user) {
      onSignedIn();
    } else {
      setError(res.error ?? 'Could not sign in as guest.');
      setNeedsAnonEnable(Boolean(res.needsConsoleEnable));
    }
  };

  const handleGoogle = async () => {
    soundEngine.playTap();
    setBusy('google');
    setError(null);
    setNeedsAnonEnable(false);
    const res = await signInWithGoogle();
    setBusy(null);
    if (res.user) {
      onSignedIn();
    } else {
      setError(res.error ?? 'Google sign-in failed.');
      setNeedsAnonEnable(Boolean(res.needsConsoleEnable));
    }
  };

  const info = getFirebaseProjectInfo();

  return (
    <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#111420] p-4 sm:p-6">
      <div className="flex items-center gap-2 text-[#60A5FA]">
        <Users className="h-5 w-5 shrink-0" />
        <h2 className="font-display text-lg font-bold text-white sm:text-xl">
          Sign In for Real Multiplayer
        </h2>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-[#A8B0C8] sm:text-sm">
        Connected to Firebase project <span className="font-mono text-white">{info.projectId}</span>.
        Sign in to create or join live rooms across phones.
      </p>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F5B942]/35 bg-[#F5B942]/10 p-3 text-xs leading-relaxed text-[#F4F5F8]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD066]" />
          <div>
            <p>{error}</p>
            {needsAnonEnable && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="mt-1 font-semibold text-[#FFD066] underline underline-offset-2"
              >
                See Firebase setup steps
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleGuest()}
          className="min-h-[44px] w-full rounded-xl bg-[#F5B942] px-4 text-xs font-bold text-[#08090F] transition-colors hover:bg-[#FFD066] disabled:opacity-60 sm:text-sm"
        >
          {busy === 'guest' ? 'Signing in...' : 'Continue as Guest'}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleGoogle()}
          className="min-h-[44px] w-full rounded-xl border border-white/16 bg-[#1A1F31] px-4 text-xs font-semibold text-white transition-colors hover:border-white/35 disabled:opacity-60 sm:text-sm"
        >
          {busy === 'google' ? 'Opening Google...' : 'Sign In with Google'}
        </button>
      </div>
    </div>
  );
};

/* Real Create Room Screen */
export const LiveCreateRoomScreen: React.FC<{
  initialMode: GameMode;
  profile: PlayerProfile;
  difficulty: DifficultyLevel;
  authUser: User | null;
  onRoomCreated: (room: MultiplayerRoomDoc) => void;
  onOpenGuide: () => void;
  onBack: () => void;
}> = ({
  initialMode,
  profile,
  difficulty,
  authUser,
  onRoomCreated,
  onOpenGuide,
  onBack,
}) => {
  const [mode, setMode] = useState<
    GameMode.FriendBattle | GameMode.HideSeek | GameMode.PvpBattle
  >(
    initialMode === GameMode.HideSeek
      ? GameMode.HideSeek
      : initialMode === GameMode.FriendBattle
      ? GameMode.FriendBattle
      : GameMode.PvpBattle
  );
  const [maxPlayers, setMaxPlayers] = useState(
    initialMode === GameMode.PvpBattle ? 2 : 4
  );
  const [selectedTreasure, setSelectedTreasure] = useState<TreasureKind>(
    TreasureKind.Diamond
  );
  const [clueText, setClueText] = useState('Look slightly to the left of the center arc.');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playTap();
    setSubmitting(true);
    setError(null);
    try {
      await syncPlayerProfile(profile);
      const room = await createMultiplayerRoom({
        mode,
        difficulty,
        maxPlayers,
        selectedTreasure,
        clueText,
        profile,
      });
      onRoomCreated(room);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create room. Please check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#08090F] landscape-shell animate-screen-enter">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col gap-2.5">
        <div className="flex shrink-0 items-center gap-3">
          <button
            onClick={() => {
              soundEngine.playTap();
              onBack();
            }}
            aria-label="Go back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold leading-tight text-white sm:text-2xl">
              Create Room
            </h1>
            <p className="truncate text-[11px] text-[#60A5FA]">
              Firebase Cloud Firestore · Real multiplayer lobby
            </p>
          </div>
        </div>

        {!authUser ? (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto no-scrollbar">
            <AuthGateCard onSignedIn={() => {}} onOpenGuide={onOpenGuide} />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="grid max-h-full w-full grid-cols-1 gap-3 overflow-y-auto no-scrollbar rounded-3xl border border-white/10 bg-[#111420] p-3.5 sm:grid-cols-2 sm:gap-5 sm:overflow-hidden sm:p-5"
            >
              <div className="flex min-h-0 flex-col justify-center gap-2.5 sm:gap-3">
                <div>
                  <span className="text-[11px] font-semibold text-[#CBD2E6]">Multiplayer Mode</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {[
                      { id: GameMode.PvpBattle, label: 'Battle Ground' },
                      { id: GameMode.FriendBattle, label: 'Treasure Race' },
                      { id: GameMode.HideSeek, label: 'Hide & Seek' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playTap();
                          const nextMode = opt.id as
                            | GameMode.FriendBattle
                            | GameMode.HideSeek
                            | GameMode.PvpBattle;
                          setMode(nextMode);
                          if (nextMode === GameMode.PvpBattle && maxPlayers !== 2 && maxPlayers !== 4 && maxPlayers !== 8) {
                            setMaxPlayers(2);
                          }
                          if (nextMode === GameMode.FriendBattle && maxPlayers > 4) {
                            setMaxPlayers(4);
                          }
                        }}
                        className={`min-h-[40px] rounded-xl border px-1.5 text-[11px] font-semibold transition-colors sm:min-h-[42px] sm:text-xs ${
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

                {mode === GameMode.PvpBattle ? (
                  <div className="flex flex-col gap-2.5">
                    <div>
                      <span className="text-[11px] font-semibold text-[#CBD2E6]">
                        Battle Ground Format
                      </span>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {[
                          { label: '1v1', sub: '2 Players', max: 2 },
                          { label: '2v2', sub: '4 Players', max: 4 },
                          { label: '4v4', sub: '8 Players', max: 8 },
                        ].map((fmt) => {
                          const active = maxPlayers === fmt.max;
                          return (
                            <button
                              key={fmt.label}
                              type="button"
                              onClick={() => {
                                soundEngine.playTap();
                                setMaxPlayers(fmt.max);
                              }}
                              className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-colors ${
                                active
                                  ? 'border-[#EF4444] bg-[#EF4444]/20 text-white shadow-[0_0_14px_rgba(239,68,68,0.28)]'
                                  : 'border-white/10 bg-[#0B0D16] text-[#A8B0C8]'
                              }`}
                            >
                              <span className="font-display text-sm font-extrabold">{fmt.label}</span>
                              <span className="text-[10px] font-semibold opacity-75">{fmt.sub}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-2.5 text-[11px] leading-relaxed text-[#FECACA]">
                      <strong className="text-white">
                        Battle Ground ({maxPlayers === 8 ? '4v4' : maxPlayers === 4 ? '2v2' : '1v1'}):
                      </strong>{' '}
                      Players auto-split into Team A vs Team B. Use live camera, drag/tilt to aim, and eliminate the enemy squad!
                    </div>
                  </div>
                ) : mode === GameMode.FriendBattle ? (
                  <div>
                    <span className="text-[11px] font-semibold text-[#CBD2E6]">Max Players</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {[2, 3, 4].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            soundEngine.playTap();
                            setMaxPlayers(num);
                          }}
                          className={`min-h-[40px] rounded-xl border text-xs font-semibold tabular-nums sm:min-h-[42px] sm:text-sm ${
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
                      <span className="text-[11px] font-semibold text-[#CBD2E6]">Treasure to Hide</span>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {Object.values(TreasureKind).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => {
                              soundEngine.playTap();
                              setSelectedTreasure(kind);
                            }}
                            className={`min-h-[36px] rounded-xl border px-2.5 text-[11px] font-semibold sm:min-h-[40px] sm:text-xs ${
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
                      <label htmlFor="live-clue-input" className="text-[11px] font-semibold text-[#CBD2E6]">
                        Clue for Seeker
                      </label>
                      <textarea
                        id="live-clue-input"
                        rows={2}
                        maxLength={120}
                        value={clueText}
                        onChange={(e) => setClueText(e.target.value)}
                        className="mt-1 w-full resize-none rounded-xl border border-white/12 bg-[#0B0D16] px-3 py-2 text-xs text-white outline-none focus:border-[#A78BFA] sm:text-sm"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-col justify-center gap-3 sm:border-l sm:border-white/8 sm:pl-5">
                {error && (
                  <p className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-2.5 text-xs text-[#FCA5A5]">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#0B0D16] px-3 py-2.5 text-xs text-[#9CA6C2]">
                  <span className="truncate">
                    Signed in as{' '}
                    <span className="font-semibold text-white">
                      {authUser.isAnonymous ? 'Guest' : authUser.email || profile.username}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      void signOutFirebase();
                    }}
                    className="shrink-0 font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
                  >
                    Switch Account
                  </button>
                </div>

                <p className="text-[11px] text-[#7E87A3]">
                  Rooms automatically expire after 30 minutes of waiting.
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] w-full rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] transition-colors hover:bg-[#FFD066] disabled:opacity-60 sm:min-h-[48px]"
                >
                  {submitting ? 'Creating Room...' : 'Create Live Room'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

/* Real Join Room Screen */
export const LiveJoinRoomScreen: React.FC<{
  profile: PlayerProfile;
  authUser: User | null;
  initialCode?: string;
  onRoomJoined: (room: MultiplayerRoomDoc) => void;
  onOpenGuide: () => void;
  onBack: () => void;
}> = ({ profile, authUser, initialCode, onRoomJoined, onOpenGuide, onBack }) => {
  const [code, setCode] = useState(() =>
    (initialCode ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) {
      const cleaned = initialCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (cleaned) setCode(cleaned);
    }
  }, [initialCode]);

  const joinByCode = async (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    setCode(cleaned);
    if (cleaned.length !== 6) {
      setError('Enter a 6-character room code (for example: H9K2QP) or scan the QR.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await syncPlayerProfile(profile);
      const room = await joinMultiplayerRoom(cleaned, profile);
      onRoomJoined(room);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join room. Check the code and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playTap();
    await joinByCode(code);
  };

  const handleQrDetected = (detectedCode: string) => {
    setScannerOpen(false);
    void joinByCode(detectedCode);
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#08090F] landscape-shell animate-screen-enter">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col gap-2.5">
        <div className="flex shrink-0 items-center gap-3">
          <button
            onClick={() => {
              soundEngine.playTap();
              onBack();
            }}
            aria-label="Go back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#121521] text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold leading-tight text-white sm:text-2xl">
              Join Room
            </h1>
            <p className="truncate text-[11px] text-[#60A5FA]">
              Scan QR with camera or enter the 6-character code
            </p>
          </div>
        </div>

        {!authUser ? (
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto no-scrollbar">
            <AuthGateCard onSignedIn={() => {}} onOpenGuide={onOpenGuide} />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="grid max-h-full w-full grid-cols-1 gap-3.5 overflow-y-auto no-scrollbar rounded-3xl border border-white/10 bg-[#111420] p-4 sm:grid-cols-2 sm:items-center sm:gap-6 sm:p-6"
            >
              {/* Option 1: Scan QR via Camera */}
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    soundEngine.playTap();
                    setError(null);
                    setScannerOpen(true);
                  }}
                  className="flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#F5B942]/45 bg-[#161B2C] px-4 py-3 text-center transition-colors hover:border-[#FFD066] hover:bg-[#1D243A] active:scale-[0.98] disabled:opacity-60 sm:min-h-[136px]"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5B942] text-[#08090F] shadow-[0_6px_18px_rgba(245,185,66,0.35)]">
                    <QrCode className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-white sm:text-base">
                      Scan QR Code
                    </p>
                    <p className="text-[11px] text-[#CBD2E6]">
                      Open camera to join instantly
                    </p>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 text-xs text-[#9CA6C2]">
                  <span className="truncate">
                    Account:{' '}
                    <span className="font-semibold text-white">
                      {authUser.isAnonymous ? 'Guest' : authUser.email || profile.username}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      void signOutFirebase();
                    }}
                    className="shrink-0 font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
                  >
                    Switch Account
                  </button>
                </div>
              </div>

              {/* Option 2: Type 6-Character Code */}
              <div className="flex flex-col gap-2.5 sm:border-l sm:border-white/8 sm:pl-6">
                <label htmlFor="live-room-code" className="block text-xs font-semibold text-[#CBD2E6]">
                  Or Type 6-Character Code
                </label>
                <input
                  id="live-room-code"
                  type="text"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                    if (error) setError(null);
                  }}
                  placeholder="H9K2QP"
                  className="min-h-[52px] w-full rounded-xl border border-white/12 bg-[#0B0D16] px-4 text-center font-mono text-2xl font-bold tracking-[0.28em] text-[#FFD066] placeholder-[#4B5563] outline-none focus:border-[#60A5FA]"
                />

                {error && (
                  <p className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-2 text-xs text-[#FCA5A5]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] w-full rounded-xl bg-[#3B82F6] text-sm font-bold text-white hover:bg-[#60A5FA] disabled:opacity-60"
                >
                  {submitting ? 'Joining Room...' : 'Join Live Room'}
                </button>

                <p className="text-[10px] leading-snug text-[#7E87A3]">
                  Use a different Google account or Guest login than the Host so both phones join separately.
                </p>
              </div>
            </form>
          </div>
        )}
      </div>

      {scannerOpen && (
        <QrScannerModal
          onDetected={handleQrDetected}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
};

/* Real Synchronized Multiplayer Lobby */
export const LiveLobbyScreen: React.FC<{
  initialRoom: MultiplayerRoomDoc;
  authUser: User;
  onStartMatch: (room: MultiplayerRoomDoc) => void;
  onLeave: () => void;
}> = ({ initialRoom, authUser, onStartMatch, onLeave }) => {
  const [room, setRoom] = useState<MultiplayerRoomDoc>(initialRoom);
  const [players, setPlayers] = useState<RoomPlayerDoc[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharedNotice, setSharedNotice] = useState(false);
  const [starting, setStarting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [, setClockTick] = useState(0);
  const hasLaunchedRef = useRef(false);
  const skewAnchorMsRef = useRef<number | null>(null);
  const onStartMatchRef = useRef(onStartMatch);
  onStartMatchRef.current = onStartMatch;

  const launchMatchOnce = (targetRoom: MultiplayerRoomDoc) => {
    if (hasLaunchedRef.current) return;
    hasLaunchedRef.current = true;
    onStartMatchRef.current(targetRoom);
  };

  const isHost = room.hostId === authUser.uid;
  const myPlayer = players.find((p) => p.uid === authUser.uid);

  // Real-time room & player list listeners
  useEffect(() => {
    hasLaunchedRef.current = false;
    skewAnchorMsRef.current = null;
    const unsubRoom = subscribeRoom(
      initialRoom.code,
      (nextRoom) => {
        if (!nextRoom) {
          setSyncError('This room was closed or removed.');
          return;
        }
        setRoom(nextRoom);
      },
      (msg) => setSyncError(msg)
    );

    const unsubPlayers = subscribeRoomPlayers(
      initialRoom.code,
      (list) => setPlayers(list),
      (msg) => setSyncError(msg)
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [initialRoom.code]);

  // Presence heartbeat every 15s + page visibility / unload handling
  useEffect(() => {
    void sendPresenceHeartbeat(initialRoom.code, true);
    const heartbeatId = window.setInterval(() => {
      void sendPresenceHeartbeat(initialRoom.code, !document.hidden);
      setClockTick((t) => t + 1);
    }, 15_000);

    const handleVisibility = () => {
      void sendPresenceHeartbeat(initialRoom.code, !document.hidden);
    };

    const handlePageHide = () => {
      void sendPresenceHeartbeat(initialRoom.code, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [initialRoom.code]);

  // Automatically enter shared multiplayer match once host creates currentMatchId
  useEffect(() => {
    if (
      room.currentMatchId &&
      (room.status === 'starting' || room.status === 'playing')
    ) {
      if (isHost && room.status === 'starting' && Date.now() >= room.startAtMs) {
        void markRoomPlaying(room.code);
      }
      launchMatchOnce(room);
    }
  }, [room, isHost]);

  // Countdown fallback only when waiting for matchId
  useEffect(() => {
    if (room.currentMatchId) {
      setCountdownSec(null);
      return;
    }

    if (room.status !== 'starting' || !room.startAtMs) {
      setCountdownSec(null);
      skewAnchorMsRef.current = null;
      return;
    }

    if (skewAnchorMsRef.current === null && room.startAtMs - Date.now() > 7000) {
      skewAnchorMsRef.current = Date.now() + 5000;
    }
    const targetMs = skewAnchorMsRef.current ?? room.startAtMs;

    const update = () => {
      const remainingMs = targetMs - Date.now();
      const sec = Math.max(0, Math.ceil(remainingMs / 1000));
      setCountdownSec(sec);
    };

    update();
    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [room]);

  const handleCopy = () => {
    soundEngine.playTap();
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    soundEngine.playTap();
    const inviteUrl = buildRoomInviteUrl(room.code);
    const shareText = `Join my battle room with code: ${room.code}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Room Invitation',
          text: shareText,
          url: inviteUrl,
        });
        return;
      } catch {
        // User canceled or share unsupported; fall back to copy
      }
    }
    navigator.clipboard?.writeText(`${shareText} — ${inviteUrl}`).catch(() => {});
    setSharedNotice(true);
    window.setTimeout(() => setSharedNotice(false), 2000);
  };

  const handleToggleReady = async () => {
    if (!myPlayer) return;
    soundEngine.playTap();
    try {
      await togglePlayerReady(room.code, !myPlayer.isReady);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not update ready state.');
    }
  };

  const handleStart = async () => {
    soundEngine.playTap();
    setStarting(true);
    setSyncError(null);
    try {
      if (room.mode === GameMode.HideSeek) {
        const hsMatch = await createHideSeekMatch(room, players);
        launchMatchOnce({
          ...room,
          status: 'starting',
          startAtMs: hsMatch.hideEndAtMs - 60_000,
          currentMatchId: hsMatch.matchId,
        });
      } else if (room.mode === GameMode.PvpBattle) {
        const pvp = await createPvpMatch(room, players);
        launchMatchOnce({
          ...room,
          status: 'starting',
          startAtMs: pvp.startAtMs,
          currentMatchId: pvp.matchId,
        });
      } else {
        const createdMatch = await createBattleMatch(room, players);
        launchMatchOnce({
          ...room,
          status: 'starting',
          startAtMs: createdMatch.startAtMs,
          currentMatchId: createdMatch.matchId,
        });
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not start game.');
      setStarting(false);
    }
  };

  const handleLeave = async () => {
    soundEngine.playTap();
    setLeaving(true);
    try {
      await leaveMultiplayerRoom(room.code, isHost);
    } catch {
      // Proceed leaving UI even if already ended
    }
    onLeave();
  };

  const allReady =
    players.length >= 2 &&
    players.every((p) => p.isReady && isPlayerEffectivelyOnline(p));
  const canStart = isHost && room.status === 'waiting' && allReady && !starting;

  const isExpired =
    room.expiresAt &&
    typeof room.expiresAt.toMillis === 'function' &&
    room.expiresAt.toMillis() <= Date.now();

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#08090F] landscape-shell animate-screen-enter">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col gap-2">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold leading-tight text-white sm:text-2xl">
              {room.mode === GameMode.HideSeek
                ? 'Hide & Seek Lobby'
                : room.mode === GameMode.PvpBattle
                ? `Battle Ground · ${
                    room.maxPlayers >= 8 ? '4v4' : room.maxPlayers >= 4 ? '2v2' : '1v1'
                  }`
                : 'Treasure Race Lobby'}
            </h1>
            <p className="truncate text-[11px] text-[#60A5FA]">
              Host: {room.hostName} · {room.playerIds.length}/{room.maxPlayers} players · Live sync
            </p>
          </div>
          <button
            onClick={() => void handleLeave()}
            disabled={leaving}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-white/14 bg-[#141724] px-3 text-xs font-semibold text-[#FCA5A5] hover:border-[#EF4444]/40 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{leaving ? 'Leaving...' : 'Leave'}</span>
          </button>
        </div>

        {(countdownSec !== null || room.status === 'starting' || room.status === 'playing') && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5B942]/60 bg-[#F5B942]/12 px-4 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#FFD066]">Game Starting Across All Devices</p>
              <p className="truncate font-mono text-[10px] text-[#93C5FD]">
                Room: {room.code} · Match: {room.currentMatchId || 'creating...'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="font-display text-3xl font-extrabold text-white tabular-nums">
                {countdownSec ?? 'GO'}
              </span>
              {room.currentMatchId && (
                <button
                  type="button"
                  onClick={() => launchMatchOnce(room)}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#F5B942] px-3.5 text-xs font-bold text-[#08090F] hover:bg-[#FFD066] whitespace-nowrap"
                >
                  Enter Game Now
                </button>
              )}
            </div>
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden rounded-3xl border border-white/10 bg-[#111420] p-3 sm:grid-cols-12 sm:gap-4 sm:p-4">
          {/* Left Column: Room Code & Controls (Always visible without scroll) */}
          <div className="flex min-h-0 flex-col justify-between gap-2.5 sm:col-span-5">
            <div className="flex items-center gap-3 rounded-2xl border border-white/8 bg-[#0B0D16] p-2.5 sm:p-3">
              <RoomQrCard code={room.code} />
              <div className="flex min-w-0 flex-1 flex-col items-start text-left">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#9CA6C2]">
                  Room Code &amp; QR
                </span>
                <div className="mt-0.5 font-mono text-xl font-bold tracking-[0.16em] text-[#FFD066] sm:text-2xl">
                  {room.code}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={handleCopy}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-white/12 bg-[#141724] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    onClick={() => void handleShare()}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#1D243A] px-2.5 text-[11px] font-semibold text-[#93C5FD] whitespace-nowrap"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>{sharedNotice ? 'Copied' : 'Share'}</span>
                  </button>
                </div>
              </div>
            </div>

            {syncError && (
              <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-2 text-[11px] text-[#FCA5A5]">
                {syncError}
              </div>
            )}

            {(room.status === 'ended' || isExpired) && (
              <div className="rounded-xl border border-[#F5B942]/40 bg-[#F5B942]/10 p-2 text-[11px] text-[#FFD066]">
                {room.status === 'ended'
                  ? 'The host closed this room.'
                  : 'This room has expired. Create a new room to play.'}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              {!isHost && myPlayer && room.status === 'waiting' && (
                <button
                  onClick={() => void handleToggleReady()}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
                    myPlayer.isReady
                      ? 'border border-[#FFD066]/60 bg-[#1B1F30] text-[#FFD066]'
                      : 'bg-[#F5B942] text-[#08090F] hover:bg-[#FFD066]'
                  }`}
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{myPlayer.isReady ? 'Cancel Ready' : 'I Am Ready'}</span>
                </button>
              )}

              {!isHost && !myPlayer && room.status === 'waiting' && (
                <div className="rounded-xl border border-white/10 bg-[#0B0D16] p-2 text-center text-xs text-[#9CA6C2]">
                  Loading your player status...
                </div>
              )}

              {isHost && room.status === 'waiting' && (
                <>
                  <div className="rounded-xl border border-[#FFD066]/25 bg-[#FFD066]/8 px-3 py-1 text-center text-[11px] text-[#FFD066]">
                    You are the Host (Ready automatically)
                  </div>
                  <button
                    onClick={() => void handleStart()}
                    disabled={!canStart}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] transition-colors hover:bg-[#FFD066] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{starting ? 'Starting...' : 'Start Game for Everyone'}</span>
                  </button>
                  {!canStart && (
                    <p className="text-center text-[10px] leading-tight text-[#9CA6C2]">
                      {players.length < 2
                        ? 'Waiting for 1+ more player (use a different account or Guest).'
                        : 'All connected players must tap Ready first.'}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right Column: Connected Players (internal scroll) & Mode Info */}
          <div className="flex min-h-0 flex-col gap-2 overflow-hidden sm:col-span-7 sm:border-l sm:border-white/8 sm:pl-4">
            <div className="flex shrink-0 items-center justify-between text-xs text-[#9CA6C2]">
              <span>Connected Players</span>
              <span className="font-mono tabular-nums">
                {players.length} / {room.maxPlayers}
              </span>
            </div>

            <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
              {players.map((p) => {
                const online = isPlayerEffectivelyOnline(p);
                const isMe = p.uid === authUser.uid;
                return (
                  <div
                    key={p.uid}
                    className={`flex shrink-0 items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                      isMe
                        ? 'border-[#F5B942]/45 bg-[#161B2D]'
                        : 'border-white/10 bg-[#0B0D16]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarBadge avatarId={p.avatarId} size="sm" className="!h-9 !w-9 shrink-0" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">
                          {p.username}
                          {p.isHost ? ' · Host' : ''}
                          {isMe ? ' (You)' : ''}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          {online ? (
                            <span className="inline-flex items-center gap-1 text-[#34D399]">
                              <Wifi className="h-3 w-3" />
                              Online
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#9CA3AF]">
                              <WifiOff className="h-3 w-3" />
                              Reconnecting
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        p.isReady ? 'text-[#FFD066]' : 'text-[#8B93AC]'
                      }`}
                    >
                      {p.isReady ? 'Ready' : 'Not Ready'}
                    </span>
                  </div>
                );
              })}
            </div>

            {room.mode === GameMode.HideSeek && (
              <div className="shrink-0 rounded-xl border border-white/10 bg-[#0B0D16] px-3 py-2 text-[11px]">
                <div className="font-semibold text-[#A78BFA]">
                  Hide &amp; Seek · {TREASURE_META[room.selectedTreasure].label}
                </div>
                {isHost ? (
                  <p className="mt-0.5 truncate text-[#CBD2E6]">Clue: &ldquo;{room.clueText}&rdquo;</p>
                ) : (
                  <p className="mt-0.5 text-[#CBD2E6]">Clue unlocks when the hunt starts!</p>
                )}
              </div>
            )}

            <p className="shrink-0 text-center text-[10px] text-[#7E87A3]">
              Presence refreshes every 15s via Firestore heartbeat timestamps.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
