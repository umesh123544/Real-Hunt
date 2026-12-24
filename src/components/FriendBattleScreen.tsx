import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  Check,
  Crown,
  FlipHorizontal2,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { MatchOutcomeBanner, MatchOutcomeOverlay } from './MatchOutcomeBanner';
import {
  GAME_IMAGES,
  GameSettings,
  PlayerProfile,
  TREASURE_META,
  TreasureKind,
} from '../types/game';
import {
  ActiveTreasureSpawn,
  RadarBlip,
  SceneControlCommands,
  TreasureOverlayScene,
} from '../three/TreasureOverlayScene';
import {
  BattleMatchDoc,
  BattleScoreDoc,
  BattleTreasureDoc,
  collectBattleTreasure,
  finalizeBattleMatch,
  launchBattleRematch,
  recordBattlePlayerStats,
  subscribeBattleMatch,
  subscribeBattleScores,
  subscribeBattleTreasures,
  updateBattlePresence,
  voteForRematch,
} from '../lib/battleService';
import { AvatarBadge } from './AvatarBadge';
import { soundEngine } from '../lib/audio';
import { requestLandscapeFullscreen } from '../lib/orientation';
import { LandscapeFullscreenButton } from './LandscapeGuard';
import {
  CenterCollectButton,
  CenterTargetInfo,
  LiveRadar,
  MovementJoystick,
  MovementVector,
  RecenterButton,
} from './LandscapeControls';

interface FriendBattleScreenProps {
  matchId: string;
  roomCode: string;
  clueText?: string;
  profile: PlayerProfile;
  authUser: User;
  settings: GameSettings;
  onToggleMute: () => void;
  onSwitchMatch: (nextMatchId: string) => void;
  onExit: () => void;
}

interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  label: string;
  sublabel: string;
  color: string;
}

export const FriendBattleScreen: React.FC<FriendBattleScreenProps> = ({
  matchId,
  roomCode,
  clueText,
  profile,
  authUser,
  settings,
  onToggleMute,
  onSwitchMatch,
  onExit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [cameraState, setCameraState] = useState<'live' | 'preview'>('preview');
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [useGyro, setUseGyro] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [match, setMatch] = useState<BattleMatchDoc | null>(null);
  const [treasures, setTreasures] = useState<BattleTreasureDoc[]>([]);
  const [treasuresLoaded, setTreasuresLoaded] = useState(false);
  const [scores, setScores] = useState<BattleScoreDoc[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [firebaseConnState, setFirebaseConnState] = useState<
    'connecting' | 'connected' | 'error'
  >('connecting');
  const [showDebug, setShowDebug] = useState(true);

  const [boardExpanded, setBoardExpanded] = useState(true);
  const [preCountdown, setPreCountdown] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(120);
  const [radarBlips, setRadarBlips] = useState<RadarBlip[]>([]);
  const [centerTarget, setCenterTarget] = useState<CenterTargetInfo | null>(null);
  const movementRef = useRef<MovementVector>({ x: 0, y: 0 });
  const commandRef = useRef<SceneControlCommands>({});
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [debugCopied, setDebugCopied] = useState(false);
  const [voting, setVoting] = useState(false);
  const [launchingRematch, setLaunchingRematch] = useState(false);
  const [outcomeDoneMatchId, setOutcomeDoneMatchId] = useState<string | null>(null);

  const pendingCollectRef = useRef<Set<string>>(new Set());
  const prevLeaderRef = useRef<string | null>(null);
  const prevCollectedIdsRef = useRef<Set<string>>(new Set());
  const finalizedRef = useRef(false);
  const statsRecordedRef = useRef(false);
  const clockOffsetMsRef = useRef(0);
  const popupIdRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(
    async (facing: 'environment' | 'user') => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('preview');
        setCameraNotice('Camera unavailable. Using dark backdrop — live shared multiplayer stays active.');
        return;
      }
      stopCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
        setCameraNotice(null);
      } catch {
        setCameraState('preview');
        setCameraNotice('Camera permission declined. Using dark backdrop — live shared multiplayer stays active.');
      }
    },
    [stopCamera]
  );

  // Start rear camera & request landscape fullscreen gracefully on mount
  useEffect(() => {
    void requestLandscapeFullscreen();
    void startCamera(facingMode);
    return () => {
      stopCamera();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset per-match refs when switching into a rematch
  useEffect(() => {
    finalizedRef.current = false;
    statsRecordedRef.current = false;
    clockOffsetMsRef.current = 0;
    pendingCollectRef.current.clear();
    prevCollectedIdsRef.current.clear();
    prevLeaderRef.current = null;
    setSyncError(null);
    setTreasuresLoaded(false);
    setFirebaseConnState('connecting');
  }, [matchId]);

  // Subscribe to real-time Match, Treasures & Scores
  useEffect(() => {
    const unsubMatch = subscribeBattleMatch(
      matchId,
      (m) => {
        if (m && clockOffsetMsRef.current === 0) {
          const skew = m.startAtMs - Date.now();
          // If joiner's clock lags behind host clock significantly (> 8s), align locally
          if (skew > 8000) {
            clockOffsetMsRef.current = skew - 4000;
          }
        }
        setMatch(m);
        if (m) {
          setFirebaseConnState('connected');
          setSyncError(null);
        } else {
          setFirebaseConnState('error');
          setSyncError(`Match "${matchId}" not found in Firebase.`);
        }
      },
      (msg) => {
        setFirebaseConnState('error');
        setSyncError(msg);
      }
    );
    const unsubTreasures = subscribeBattleTreasures(
      matchId,
      (list) => {
        setTreasures(list);
        setTreasuresLoaded(true);
        setFirebaseConnState('connected');
      },
      (msg) => {
        setFirebaseConnState('error');
        setSyncError(msg);
      }
    );
    const unsubScores = subscribeBattleScores(
      matchId,
      (list) => setScores(list),
      (msg) => {
        setFirebaseConnState('error');
        setSyncError(msg);
      }
    );

    const handleVis = () => void updateBattlePresence(matchId, !document.hidden);
    document.addEventListener('visibilitychange', handleVis);
    const hb = window.setInterval(() => void updateBattlePresence(matchId, !document.hidden), 18_000);

    return () => {
      unsubMatch();
      unsubTreasures();
      unsubScores();
      document.removeEventListener('visibilitychange', handleVis);
      window.clearInterval(hb);
    };
  }, [matchId]);

  // Transition automatically when a rematch starts
  useEffect(() => {
    if (match && match.status === 'ended' && match.nextMatchId) {
      onSwitchMatch(match.nextMatchId);
    }
  }, [match, onSwitchMatch]);

  // Notify when another player takes a treasure
  useEffect(() => {
    if (treasures.length === 0) return;
    const prevIds = prevCollectedIdsRef.current;
    const nextIds = new Set<string>();

    for (const t of treasures) {
      if (t.collectedBy) {
        nextIds.add(t.id);
        if (prevIds.size > 0 && !prevIds.has(t.id) && t.collectedBy !== authUser.uid) {
          showToast(`${t.collectedByName || 'A rival'} grabbed a ${TREASURE_META[t.kind].label}!`);
        }
      }
    }
    prevCollectedIdsRef.current = nextIds;
  }, [treasures, authUser.uid, showToast]);

  // Notify when leader changes
  useEffect(() => {
    if (scores.length < 2) return;
    const leader = scores[0];
    if (leader.score <= 0) return;
    if (prevLeaderRef.current && prevLeaderRef.current !== leader.uid) {
      if (leader.uid === authUser.uid) {
        showToast('You took the lead!');
        soundEngine.playVictory();
      } else {
        showToast(`${leader.username} took the lead!`);
      }
    }
    prevLeaderRef.current = leader.uid;
  }, [scores, authUser.uid, showToast]);

  // Synchronized Timer driven purely by match.startAtMs & match.endAtMs
  useEffect(() => {
    if (!match) return;

    const tick = () => {
      const now = Date.now() + clockOffsetMsRef.current;
      if (now < match.startAtMs) {
        setPreCountdown(Math.max(1, Math.ceil((match.startAtMs - now) / 1000)));
        setTimeLeft(match.durationSec);
        return;
      }

      setPreCountdown(null);
      const rem = Math.max(0, Math.ceil((match.endAtMs - now) / 1000));
      setTimeLeft(rem);

      const allCollected =
        treasures.length > 0 && treasures.every((t) => Boolean(t.collectedBy));

      if (
        match.status === 'active' &&
        (rem <= 0 || allCollected) &&
        !finalizedRef.current &&
        scores.length > 0
      ) {
        finalizedRef.current = true;
        void finalizeBattleMatch(match.matchId, scores);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [match, treasures, scores]);

  // Record career stats once match ends (win/lose audio plays synced inside MatchOutcomeOverlay)
  useEffect(() => {
    if (!match || match.status !== 'ended' || statsRecordedRef.current) return;
    const myScore = scores.find((s) => s.uid === authUser.uid);
    if (!myScore) return;
    statsRecordedRef.current = true;
    const didWin = match.winnerIds.includes(authUser.uid);
    void recordBattlePlayerStats(myScore, didWin);
  }, [match, scores, authUser.uid]);

  // Filter unclaimed treasures for the 3D scene
  const activeSpawns: ActiveTreasureSpawn[] = useMemo(() => {
    return treasures
      .filter((t) => !t.collectedBy)
      .map((t) => ({
        id: t.id,
        kind: t.kind,
        azimuth: t.azimuth,
        elevation: t.elevation,
        distance: t.distance,
      }));
  }, [treasures]);

  const handleCollect = useCallback(
    async (
      spawn: ActiveTreasureSpawn,
      screenX: number,
      screenY: number
    ): Promise<boolean> => {
      const now = Date.now() + clockOffsetMsRef.current;
      if (!match || match.status !== 'active') return false;
      if (now < match.startAtMs || now > match.endAtMs) {
        showToast(now < match.startAtMs ? 'Wait for countdown to finish!' : 'Match has ended.');
        return false;
      }
      if (pendingCollectRef.current.has(spawn.id)) return false;

      pendingCollectRef.current.add(spawn.id);
      const outcome = await collectBattleTreasure(
        match.matchId,
        spawn.id,
        profile.username,
        clockOffsetMsRef.current
      );
      pendingCollectRef.current.delete(spawn.id);

      const meta = TREASURE_META[spawn.kind];

      if (!outcome.ok) {
        if (outcome.reason === 'already_collected') {
          showToast(
            `${outcome.collectedByName || 'Another player'} claimed it first!`
          );
          if (outcome.errorMessage) {
            setSyncError(outcome.errorMessage);
          }
        } else if (outcome.errorMessage) {
          setFirebaseConnState('error');
          setSyncError(outcome.errorMessage);
          showToast(outcome.errorMessage);
        }
        return false;
      }

      soundEngine.playCollect(spawn.kind, outcome.comboCount);
      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate(spawn.kind === TreasureKind.Chest ? [45, 25, 60] : 30);
      }

      if (outcome.comboBonus > 0) {
        showToast(`${outcome.comboCount}-Treasure Combo! +${outcome.comboBonus} Bonus`);
      }

      const pid = popupIdRef.current++;
      setPopups((prev) => [
        ...prev.slice(-4),
        {
          id: pid,
          x: screenX,
          y: screenY,
          label: `+${outcome.pointsAwarded}`,
          sublabel:
            outcome.comboBonus > 0
              ? `${meta.label} · +${outcome.comboBonus} combo!`
              : outcome.comboCount > 1
              ? `${meta.label} · ${outcome.comboCount} streak`
              : meta.label,
          color: meta.accent,
        },
      ]);
      window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== pid));
      }, 950);
      return true;
    },
    [match, profile.username, settings.vibrationEnabled, showToast]
  );

  const handleVoteRematch = async () => {
    if (!match) return;
    soundEngine.playTap();
    setVoting(true);
    try {
      await voteForRematch(match.matchId);
    } finally {
      setVoting(false);
    }
  };

  const handleLaunchRematch = async () => {
    if (!match) return;
    soundEngine.playTap();
    setLaunchingRematch(true);
    try {
      const next = await launchBattleRematch(roomCode, match, scores);
      onSwitchMatch(next.matchId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not launch rematch.');
    } finally {
      setLaunchingRematch(false);
    }
  };

  const handleToggleGyro = async () => {
    soundEngine.playTap();
    if (useGyro) {
      setUseGyro(false);
      return;
    }
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof devOrient !== 'undefined' && typeof devOrient.requestPermission === 'function') {
      try {
        const perm = await devOrient.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }
    setUseGyro(true);
  };

  const myScore = scores.find((s) => s.uid === authUser.uid);
  const myRank = scores.findIndex((s) => s.uid === authUser.uid) + 1;
  const collectedCount = treasures.filter((t) => Boolean(t.collectedBy)).length;
  const sampleTreasures = treasures
    .slice(0, 3)
    .map((t) => `${t.id}:${t.kind}(${t.azimuth.toFixed(2)},${t.elevation.toFixed(2)},${t.distance.toFixed(1)})`)
    .join(' · ');
  const offLeft = radarBlips.some((b) => !b.inView && b.relAngleDeg < -18);
  const offRight = radarBlips.some((b) => !b.inView && b.relAngleDeg > 18);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${minutes}:${String(seconds).padStart(2, '0')}`;

  // ---- PHASE 4F & 4G: Match Result & Rematch Screen (after in-gameplay outcome animation) ----
  const showOutcomeIntro =
    Boolean(match && match.status === 'ended' && outcomeDoneMatchId !== match.matchId);

  if (match && match.status === 'ended' && !showOutcomeIntro) {
    const winners = scores.filter((s) => match.winnerIds.includes(s.uid));
    const isTie = winners.length > 1;
    const iWon = match.winnerIds.includes(authUser.uid);
    const votedSet = new Set(match.rematchVotes);
    const iVoted = votedSet.has(authUser.uid);
    const canLaunchRematch = match.rematchVotes.length >= 2 && !match.nextMatchId;

    const outcome = isTie ? 'draw' : iWon ? 'win' : 'lose';
    const cardBorder = isTie
      ? 'border-[#60A5FA]/35'
      : iWon
      ? 'border-[#F5B942]/45'
      : 'border-[#EF4444]/45';
    const iconBg = isTie
      ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
      : iWon
      ? 'bg-[#F5B942]/18 text-[#FFD066]'
      : 'bg-[#EF4444]/20 text-[#FCA5A5]';

    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#08090F] px-4 py-4 sm:py-6 pt-safe pb-safe px-safe">
        <div className="mx-auto flex min-h-full w-full max-w-4xl items-center justify-center">
          <div className={`w-full animate-screen-enter rounded-3xl border ${cardBorder} bg-[#111420] p-5 sm:p-6`}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-start">
              {/* Left Column: Winner Header & Ranked Final Standings */}
              <div className="sm:col-span-7">
                <div className="flex items-start gap-3.5 text-left">
                  <div className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
                    {isTie ? <Crown className="h-7 w-7" /> : <Trophy className="h-7 w-7" />}
                  </div>
                  <div className="min-w-0">
                    <MatchOutcomeBanner
                      outcome={outcome}
                      size="md"
                      subtitle={
                        winners.map((w) => w.username).join(' & ') || 'Match Ended'
                      }
                    />
                    <p className="mt-1.5 text-[11px] text-[#9CA6C2]">
                      Room {roomCode} · {match.durationSec}s · {match.totalTreasures} shared treasures
                    </p>
                  </div>
                </div>

                {/* Ranked Final Standings */}
                <div className="mt-4 flex flex-col gap-2">
                  {scores.map((p, idx) => {
                    const isWinner = match.winnerIds.includes(p.uid);
                    const isMe = p.uid === authUser.uid;
                    return (
                      <div
                        key={p.uid}
                        className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                          isWinner
                            ? 'border-[#F5B942]/60 bg-[#F5B942]/10'
                            : isMe
                            ? 'border-[#60A5FA]/45 bg-[#161B2D]'
                            : 'border-white/10 bg-[#0B0D16]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-6 font-mono text-sm font-bold text-[#FFD066] tabular-nums">
                            #{idx + 1}
                          </span>
                          <AvatarBadge avatarId={p.avatarId} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-white">
                              {p.username}
                              {isMe ? ' (You)' : ''}
                            </div>
                            <div className="text-[11px] text-[#9CA6C2]">
                              {p.treasuresCollected} found · +{p.comboBonusTotal} combo · best {p.bestCombo}x
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-display text-xl font-bold text-[#FFD066] tabular-nums">
                          {p.score}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Rematch Voting & Actions */}
              <div className="sm:col-span-5 rounded-2xl border border-white/10 bg-[#0B0D16] p-4">
                <div className="flex items-center justify-between text-xs text-[#CBD2E6]">
                  <span className="font-semibold">Rematch Votes</span>
                  <span className="font-mono text-[#FFD066] tabular-nums">
                    {match.rematchVotes.length} / {scores.length}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {scores.map((p) => (
                    <span
                      key={p.uid}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                        votedSet.has(p.uid)
                          ? 'bg-[#34D399]/18 text-[#6EE7B7]'
                          : 'bg-[#181C2C] text-[#8B93AC]'
                      }`}
                    >
                      {p.username}: {votedSet.has(p.uid) ? 'Accepted' : 'Waiting'}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex flex-col gap-2.5">
                  {!iVoted ? (
                    <button
                      disabled={voting}
                      onClick={() => void handleVoteRematch()}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] hover:bg-[#FFD066] disabled:opacity-60"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{voting ? 'Sending Vote...' : 'Request Rematch'}</span>
                    </button>
                  ) : canLaunchRematch ? (
                    <button
                      disabled={launchingRematch}
                      onClick={() => void handleLaunchRematch()}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] text-sm font-bold text-white hover:bg-[#60A5FA] disabled:opacity-60"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{launchingRematch ? 'Creating Rematch...' : 'Start Rematch Now'}</span>
                    </button>
                  ) : (
                    <div className="rounded-xl bg-[#161B2D] px-3 py-3 text-center text-xs text-[#A8B0C8]">
                      Waiting for at least one more player to accept rematch...
                    </div>
                  )}

                  <button
                    onClick={() => {
                      stopCamera();
                      onExit();
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-white/12 text-xs font-semibold text-[#CBD2E6] hover:text-white"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none">
      {/* Live Rear / Front Camera */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          cameraState === 'live' ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
      />

      {cameraState !== 'live' && (
        <div className="absolute inset-0">
          <img
            src={GAME_IMAGES.hero}
            alt="Friend Battle backdrop"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#08090F]/80 via-[#0C0F1C]/50 to-[#08090F]/90" />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#08090F]/65 via-transparent to-[#08090F]/70" />

      {/* Reused Three.js 3D Treasure Overlay (strictly Firestore-backed spawns) */}
      {!webglError ? (
        <TreasureOverlayScene
          treasures={activeSpawns}
          reducedEffects={settings.reducedEffects}
          onCollectTreasure={(t, sx, sy) => handleCollect(t, sx, sy)}
          onRadarUpdate={setRadarBlips}
          onContextError={setWebglError}
          useGyro={useGyro}
          movementInputRef={movementRef}
          controlCommandRef={commandRef}
          onCenterTargetChange={setCenterTarget}
        />
      ) : (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
          <div className="rounded-2xl border border-white/15 bg-[#121521] p-6 text-center">
            <p className="text-sm text-white">{webglError}</p>
          </div>
        </div>
      )}

      {/* Syncing Shared Match Loader (prevents empty/independent gameplay flash) */}
      {(!match || !treasuresLoaded) && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#08090F]/85 p-6 text-center">
          <p className="font-display text-xl font-bold text-white">
            Syncing Shared Match...
          </p>
          <p className="mt-2 font-mono text-xs text-[#60A5FA]">
            Room {roomCode} · Match {matchId}
          </p>
          {syncError && (
            <p className="mt-3 max-w-sm rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
              {syncError}
            </p>
          )}
        </div>
      )}

      {/* Pre-Match Synchronized 5s Countdown Overlay */}
      {match && treasuresLoaded && preCountdown !== null && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#08090F]/78">
          <p className="text-xs font-semibold tracking-wider text-[#FFD066]">
            Shared Match Starting
          </p>
          <div className="mt-2 font-display text-8xl font-extrabold text-white tabular-nums">
            {preCountdown}
          </div>
          <p className="mt-3 text-xs text-[#CBD2E6]">
            First player to tap each 3D treasure wins its points!
          </p>
        </div>
      )}

      {/* Floating Collection Popups */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {popups.map((p) => (
          <div key={p.id}>
            <div
              className="animate-collect-ring absolute h-20 w-20 rounded-full border-2"
              style={{ left: p.x, top: p.y, borderColor: p.color }}
            />
            <div
              className="animate-float-score absolute flex flex-col items-center whitespace-nowrap"
              style={{ left: p.x, top: p.y }}
            >
              <span
                className="font-display text-3xl font-extrabold tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
                style={{ color: p.color }}
              >
                {p.label}
              </span>
              <span className="text-xs font-semibold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                {p.sublabel}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Low-Occlusion HUD (NO backdrop-filter over WebGL!) */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-3.5 pt-safe pb-safe px-safe">
        <div className="flex flex-col gap-1.5 sm:gap-2">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-2">
            <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
              <div className="text-[10px] text-[#9CA6C2]">
                Rank #{myRank || '-'} · {myScore?.comboCount || 0} streak
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#FFD066] tabular-nums">
                {myScore?.score ?? 0} <span className="text-xs font-normal text-[#A8B0C8]">pts</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3.5 py-1.5 text-center">
              <div className="text-[10px] text-[#9CA6C2]">Battle</div>
              <div
                className={`font-mono text-base sm:text-lg font-bold tabular-nums ${
                  timeLeft <= 15 ? 'text-[#F87171]' : 'text-white'
                }`}
              >
                {formattedTime}
              </div>
            </div>

            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
              <LandscapeFullscreenButton className="!h-10 !w-10 sm:!h-11 sm:!w-11 !bg-[#0B0D16]/90" />
              <button
                onClick={onToggleMute}
                aria-label="Toggle sound"
                className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
              >
                {settings.sfxEnabled ? (
                  <Volume2 className="h-4 w-4 text-[#60A5FA]" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#9CA3AF]" />
                )}
              </button>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowDebug((v) => !v);
                }}
                aria-label="Toggle multiplayer debug panel"
                className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border bg-[#0B0D16]/90 ${
                  showDebug
                    ? 'border-[#34D399]/60 text-[#34D399]'
                    : 'border-white/12 text-[#9CA6C2]'
                }`}
              >
                <Bug className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  setBoardExpanded((v) => !v);
                }}
                aria-label="Toggle live scoreboard"
                className="flex h-10 sm:h-11 shrink-0 items-center gap-1 rounded-xl border border-white/12 bg-[#0B0D16]/90 px-2.5 text-[11px] font-semibold text-white whitespace-nowrap"
              >
                <span>Board</span>
                {boardExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Optional Hide & Seek Clue Banner */}
          {clueText && (
            <div className="mx-auto max-w-md rounded-xl border border-[#A78BFA]/35 bg-[#0B0D16]/92 px-3 py-1 text-center text-[11px] text-[#E9D5FF]">
              Clue: &ldquo;{clueText}&rdquo;
            </div>
          )}

          {/* Side-by-side Edge Panels so Center Landscape Camera Corridor Stays Open */}
          {(showDebug || boardExpanded) && (
            <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2">
              {showDebug ? (
                <div className="pointer-events-auto w-full sm:max-w-[290px] rounded-2xl border border-[#34D399]/30 bg-[#0B0D16]/92 px-2.5 py-1.5 font-mono text-[9px] leading-snug text-[#D1D5DB]">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      room: <strong className="text-[#FFD066]">{roomCode}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span>
                        fb:{' '}
                        <strong
                          className={
                            firebaseConnState === 'connected'
                              ? 'text-[#34D399]'
                              : firebaseConnState === 'error'
                              ? 'text-[#F87171]'
                              : 'text-[#FFD066]'
                          }
                        >
                          {firebaseConnState}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const snapshot = JSON.stringify(
                            {
                              roomId: roomCode,
                              matchId,
                              playerId: authUser.uid,
                              firebase: firebaseConnState,
                              sharedCount: treasures.length,
                              collectedCount,
                              scoresCount: scores.length,
                              scores: scores.map((s) => ({
                                u: s.username,
                                uid: s.uid.slice(0, 6),
                                pts: s.score,
                                found: s.treasuresCollected,
                              })),
                              startAtMs: match?.startAtMs ?? null,
                              endAtMs: match?.endAtMs ?? null,
                              clockOffsetMs: clockOffsetMsRef.current,
                              samplePositions: treasures.slice(0, 3).map((t) => ({
                                id: t.id,
                                k: t.kind,
                                az: t.azimuth,
                                el: t.elevation,
                                d: t.distance,
                                by: t.collectedBy ? t.collectedBy.slice(0, 6) : '',
                              })),
                              error: syncError,
                            },
                            null,
                            2
                          );
                          navigator.clipboard?.writeText(snapshot).catch(() => {});
                          setDebugCopied(true);
                          window.setTimeout(() => setDebugCopied(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] text-white"
                      >
                        {debugCopied ? <Check className="h-2.5 w-2.5 text-[#34D399]" /> : <Copy className="h-2.5 w-2.5" />}
                        <span>{debugCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="truncate">
                    match: <strong className="text-[#93C5FD]">{matchId}</strong>
                  </div>
                  <div className="truncate">
                    player: <strong className="text-white">{authUser.uid}</strong>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <span>
                      shared: <strong className="text-white">{treasures.length}</strong>
                    </span>
                    <span>
                      got: <strong className="text-[#FFD066]">{collectedCount}</strong>
                    </span>
                    <span>
                      scores: <strong className="text-white">{scores.length}</strong>
                    </span>
                    <span>
                      cam: <strong className="text-white">{cameraState === 'live' ? 'live' : 'bg'}</strong>
                    </span>
                  </div>
                  {match && (
                    <div className="truncate text-[8px] text-[#9CA6C2]">
                      timer: s={String(match.startAtMs).slice(-6)} e={String(match.endAtMs).slice(-6)} off={clockOffsetMsRef.current}ms
                    </div>
                  )}
                  {sampleTreasures && (
                    <div className="truncate text-[8px] text-[#9CA6C2]">
                      pos: {sampleTreasures}
                    </div>
                  )}
                  {treasuresLoaded && treasures.length === 0 && (
                    <div className="mt-0.5 rounded bg-[#F5B942]/15 px-1 py-0.5 text-[#FFD066]">
                      No shared treasures loaded from Firestore for this match.
                    </div>
                  )}
                  {syncError && (
                    <div className="mt-0.5 rounded bg-[#EF4444]/15 px-1 py-0.5 text-[#FCA5A5]">
                      err: {syncError}
                    </div>
                  )}
                </div>
              ) : (
                <div />
              )}

              {boardExpanded && (
                <div className="pointer-events-auto w-full sm:max-w-[270px] rounded-2xl border border-white/12 bg-[#0B0D16]/90 p-1.5">
                  <div className="flex flex-col gap-1">
                    {scores.map((p, idx) => {
                      const isMe = p.uid === authUser.uid;
                      return (
                        <div
                          key={p.uid}
                          className={`flex items-center justify-between rounded-xl px-2 py-1 text-[11px] ${
                            isMe ? 'bg-[#F5B942]/18 text-white' : 'text-[#CBD2E6]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="w-4 font-mono font-bold text-[#FFD066]">
                              {idx + 1}.
                            </span>
                            <AvatarBadge avatarId={p.avatarId} size="sm" className="!h-5 !w-5" />
                            <span className="max-w-[100px] truncate font-semibold">
                              {p.username}
                            </span>
                            {p.online ? (
                              <Wifi className="h-3 w-3 shrink-0 text-[#34D399]" />
                            ) : (
                              <WifiOff className="h-3 w-3 shrink-0 text-[#9CA3AF]" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            <span className="text-[10px] text-[#9CA6C2]">
                              {p.treasuresCollected}
                            </span>
                            <span className="font-bold text-[#FFD066]">{p.score}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Toast Notifications (Leader Change / Claimed / Combo) */}
          {(toast || syncError) && (
            <div className="mx-auto max-w-sm rounded-xl border border-[#F5B942]/45 bg-[#0B0D16]/94 px-3.5 py-1.5 text-center text-xs font-semibold text-white">
              {toast || syncError}
            </div>
          )}
        </div>

        {/* Off-screen directional arrows & target-locking center reticle */}
        <div className="flex items-center justify-between px-1">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-[#60A5FA]/50 bg-[#0B0D16]/85 text-[#60A5FA] ${
              offLeft ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ChevronLeft className="h-5 w-5" />
          </div>

          <div className="flex flex-col items-center gap-1" aria-hidden="true">
            <div
              className={`flex items-center justify-center rounded-full border-2 transition-all duration-150 ${
                centerTarget
                  ? 'h-9 w-9 border-[#FFD066] shadow-[0_0_16px_rgba(245,185,66,0.55)]'
                  : 'h-5 w-5 border-white/30'
              }`}
            >
              <div
                className={`rounded-full transition-all ${
                  centerTarget ? 'h-2 w-2 bg-[#FFD066]' : 'h-1 w-1 bg-white/50'
                }`}
              />
            </div>
            {centerTarget && (
              <div className="rounded-lg border border-[#FFD066]/45 bg-[#0B0D16]/92 px-2 py-0.5 text-[10px] font-semibold text-[#FFD066] whitespace-nowrap">
                {TREASURE_META[centerTarget.kind].label} · {centerTarget.distance.toFixed(1)}m
              </div>
            )}
          </div>

          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-[#60A5FA]/50 bg-[#0B0D16]/85 text-[#60A5FA] ${
              offRight ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ChevronRight className="h-5 w-5" />
          </div>
        </div>

        {/* Bottom Landscape Controls: Left Joystick + Radar · Right Grab & Utility Dock */}
        <div className="flex flex-col gap-1.5">
          {cameraNotice && (
            <div className="mx-auto rounded-xl border border-[#F5B942]/30 bg-[#0B0D16]/92 px-3 py-1 text-center text-[11px] text-[#E5E7EB]">
              {cameraNotice}
            </div>
          )}
          <div className="flex items-end justify-between gap-2">
            {/* Left Thumb Zone: Virtual Joystick + Live Radar */}
            <div className="flex shrink-0 items-end gap-2">
              <MovementJoystick
                movementRef={movementRef}
                disabled={preCountdown !== null}
              />
              <div className="flex shrink-0 flex-col items-center gap-1">
                <LiveRadar blips={radarBlips} />
                <div className="rounded-xl border border-white/12 bg-[#0B0D16]/90 px-2.5 py-0.5 text-center">
                  <div className="font-display text-sm font-bold leading-tight text-white tabular-nums">
                    {activeSpawns.length} <span className="text-[10px] font-normal text-[#A8B0C8]">left</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Thumb Zone: Utility Actions + Primary Grab Button */}
            <div className="flex shrink-0 items-end gap-2">
              <div className="pointer-events-auto flex flex-nowrap items-center gap-1.5">
                <RecenterButton onPress={() => commandRef.current.recenter?.()} />
                <button
                  onClick={() => void handleToggleGyro()}
                  aria-label="Toggle motion look"
                  className={`flex h-10 min-w-[40px] shrink-0 items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold ${
                    useGyro
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/25 text-white'
                      : 'border-white/12 bg-[#0B0D16]/90 text-[#CBD2E6]'
                  }`}
                >
                  <Compass className="h-4 w-4" />
                </button>

                {cameraState === 'live' ? (
                  <button
                    onClick={() => {
                      const next = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(next);
                      void startCamera(next);
                    }}
                    aria-label="Flip camera"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-[#60A5FA]"
                  >
                    <FlipHorizontal2 className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => void startCamera(facingMode)}
                    className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[#3B82F6]/60 bg-[#0B0D16]/90 px-2.5 text-xs font-semibold text-[#60A5FA]"
                  >
                    <Camera className="h-4 w-4" />
                    <span className="hidden sm:inline">Camera</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    soundEngine.playTap();
                    stopCamera();
                    onExit();
                  }}
                  aria-label="Leave battle"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <CenterCollectButton
                target={centerTarget}
                disabled={preCountdown !== null}
                onPress={() => commandRef.current.collectCenter?.()}
              />
            </div>
          </div>
        </div>
      </div>

      {showOutcomeIntro && match && (() => {
        const winners = scores.filter((s) => match.winnerIds.includes(s.uid));
        const isTie = winners.length > 1;
        const iWon = match.winnerIds.includes(authUser.uid);
        return (
          <MatchOutcomeOverlay
            outcome={isTie ? 'draw' : iWon ? 'win' : 'lose'}
            subtitle={winners.map((w) => w.username).join(' & ') || 'Match Ended'}
            onContinue={() => setOutcomeDoneMatchId(match.matchId)}
          />
        );
      })()}
    </div>
  );
};
