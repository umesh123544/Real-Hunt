import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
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

interface FriendBattleScreenProps {
  matchId: string;
  roomCode: string;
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
  const [scores, setScores] = useState<BattleScoreDoc[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [boardExpanded, setBoardExpanded] = useState(true);
  const [preCountdown, setPreCountdown] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(120);
  const [radarBlips, setRadarBlips] = useState<RadarBlip[]>([]);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [voting, setVoting] = useState(false);
  const [launchingRematch, setLaunchingRematch] = useState(false);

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
        setCameraNotice('Camera unavailable. Using Studio Preview Mode.');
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
        setCameraNotice('Camera declined. Playing in Studio Preview Mode (live sync active).');
      }
    },
    [stopCamera]
  );

  // Start rear camera gracefully on mount
  useEffect(() => {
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
  }, [matchId]);

  // Subscribe to real-time Match, Treasures & Scores
  useEffect(() => {
    const unsubMatch = subscribeBattleMatch(
      matchId,
      (m) => {
        if (m && clockOffsetMsRef.current === 0) {
          const skew = m.startAtMs - Date.now();
          // If joiner's clock lags or leads host clock significantly (> 8s), align locally
          if (skew > 8000) {
            clockOffsetMsRef.current = skew - 4000;
          }
        }
        setMatch(m);
      },
      (msg) => setSyncError(msg)
    );
    const unsubTreasures = subscribeBattleTreasures(
      matchId,
      (list) => setTreasures(list),
      (msg) => setSyncError(msg)
    );
    const unsubScores = subscribeBattleScores(
      matchId,
      (list) => setScores(list),
      (msg) => setSyncError(msg)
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

  // Record career stats once match ends
  useEffect(() => {
    if (!match || match.status !== 'ended' || statsRecordedRef.current) return;
    const myScore = scores.find((s) => s.uid === authUser.uid);
    if (!myScore) return;
    statsRecordedRef.current = true;
    const didWin = match.winnerIds.includes(authUser.uid);
    void recordBattlePlayerStats(myScore, didWin);
    if (didWin) soundEngine.playVictory();
    else soundEngine.playRoundEnd();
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
    async (spawn: ActiveTreasureSpawn, screenX: number, screenY: number) => {
      const now = Date.now() + clockOffsetMsRef.current;
      if (!match || match.status !== 'active') return;
      if (now < match.startAtMs || now > match.endAtMs) return;
      if (pendingCollectRef.current.has(spawn.id)) return;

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
        }
        return;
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
  const offLeft = radarBlips.some((b) => !b.inView && b.relAngleDeg < -18);
  const offRight = radarBlips.some((b) => !b.inView && b.relAngleDeg > 18);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${minutes}:${String(seconds).padStart(2, '0')}`;

  // ---- PHASE 4F & 4G: Match Result & Rematch Screen ----
  if (match && match.status === 'ended') {
    const winners = scores.filter((s) => match.winnerIds.includes(s.uid));
    const isTie = winners.length > 1;
    const iWon = match.winnerIds.includes(authUser.uid);
    const votedSet = new Set(match.rematchVotes);
    const iVoted = votedSet.has(authUser.uid);
    const canLaunchRematch = match.rematchVotes.length >= 2 && !match.nextMatchId;

    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#08090F] px-4 py-8 pt-safe pb-safe">
        <div className="mx-auto w-full max-w-lg animate-screen-enter rounded-3xl border border-white/12 bg-[#111420] p-6 sm:p-7">
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F5B942]/18 text-[#FFD066]">
              {isTie ? <Crown className="h-8 w-8" /> : <Trophy className="h-8 w-8" />}
            </div>
            <p className="mt-3 text-xs font-semibold text-[#FFD066]">
              {isTie ? 'It Is a Tie!' : iWon ? 'Victory!' : 'Friend Battle Complete'}
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold text-white">
              {winners.map((w) => w.username).join(' & ') || 'Match Ended'}
            </h1>
            <p className="mt-1 text-xs text-[#9CA6C2]">
              Room {roomCode} · {match.durationSec}s match · {match.totalTreasures} shared treasures
            </p>
          </div>

          {/* Ranked Final Standings */}
          <div className="mt-6 flex flex-col gap-2.5">
            {scores.map((p, idx) => {
              const isWinner = match.winnerIds.includes(p.uid);
              const isMe = p.uid === authUser.uid;
              return (
                <div
                  key={p.uid}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    isWinner
                      ? 'border-[#F5B942]/60 bg-[#F5B942]/10'
                      : isMe
                      ? 'border-[#60A5FA]/45 bg-[#161B2D]'
                      : 'border-white/10 bg-[#0B0D16]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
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
                        {p.treasuresCollected} found · +{p.comboBonusTotal} combo bonus · best {p.bestCombo}x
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

          {/* Rematch Voting */}
          <div className="mt-6 rounded-2xl border border-white/10 bg-[#0B0D16] p-4">
            <div className="flex items-center justify-between text-xs text-[#CBD2E6]">
              <span className="font-semibold">Rematch Votes</span>
              <span className="font-mono text-[#FFD066] tabular-nums">
                {match.rematchVotes.length} / {scores.length}
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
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
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] hover:bg-[#FFD066] disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{voting ? 'Sending Vote...' : 'Request Rematch'}</span>
                </button>
              ) : canLaunchRematch ? (
                <button
                  disabled={launchingRematch}
                  onClick={() => void handleLaunchRematch()}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] text-sm font-bold text-white hover:bg-[#60A5FA] disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{launchingRematch ? 'Creating Rematch...' : 'Start Rematch Now'}</span>
                </button>
              ) : (
                <div className="rounded-xl bg-[#161B2D] py-3 text-center text-xs text-[#A8B0C8]">
                  Waiting for at least one more player to accept rematch...
                </div>
              )}

              <button
                onClick={() => {
                  stopCamera();
                  onExit();
                }}
                className="min-h-[44px] w-full rounded-xl border border-white/12 text-xs font-semibold text-[#CBD2E6] hover:text-white"
              >
                Return to Dashboard
              </button>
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

      {/* Reused Three.js 3D Treasure Overlay */}
      {!webglError ? (
        <TreasureOverlayScene
          treasures={activeSpawns}
          reducedEffects={settings.reducedEffects}
          onCollectTreasure={(t, sx, sy) => void handleCollect(t, sx, sy)}
          onRadarUpdate={setRadarBlips}
          onContextError={setWebglError}
          useGyro={useGyro}
        />
      ) : (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
          <div className="rounded-2xl border border-white/15 bg-[#121521] p-6 text-center">
            <p className="text-sm text-white">{webglError}</p>
          </div>
        </div>
      )}

      {/* Pre-Match Synchronized 5s Countdown Overlay */}
      {preCountdown !== null && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#08090F]/78">
          <p className="text-xs font-semibold tracking-wider text-[#FFD066]">
            Friend Battle Starting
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
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3.5 pt-safe pb-safe">
        <div className="flex flex-col gap-2">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-2">
            <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
              <div className="text-[10px] text-[#9CA6C2]">
                Rank #{myRank || '-'} · {myScore?.comboCount || 0} streak
              </div>
              <div className="font-display text-xl font-bold text-[#FFD066] tabular-nums">
                {myScore?.score ?? 0} <span className="text-xs font-normal text-[#A8B0C8]">pts</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3.5 py-1.5 text-center">
              <div className="text-[10px] text-[#9CA6C2]">Battle</div>
              <div
                className={`font-mono text-lg font-bold tabular-nums ${
                  timeLeft <= 15 ? 'text-[#F87171]' : 'text-white'
                }`}
              >
                {formattedTime}
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                onClick={onToggleMute}
                aria-label="Toggle sound"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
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
                  setBoardExpanded((v) => !v);
                }}
                aria-label="Toggle live scoreboard"
                className="flex h-10 items-center gap-1 rounded-xl border border-white/12 bg-[#0B0D16]/90 px-2.5 text-[11px] font-semibold text-white"
              >
                <span>Board</span>
                {boardExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Collapsible Live Scoreboard */}
          {boardExpanded && (
            <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border border-white/12 bg-[#0B0D16]/90 p-2">
              <div className="flex flex-col gap-1">
                {scores.map((p, idx) => {
                  const isMe = p.uid === authUser.uid;
                  return (
                    <div
                      key={p.uid}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs ${
                        isMe ? 'bg-[#F5B942]/18 text-white' : 'text-[#CBD2E6]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-5 font-mono font-bold text-[#FFD066]">
                          {idx + 1}.
                        </span>
                        <AvatarBadge avatarId={p.avatarId} size="sm" className="!h-6 !w-6" />
                        <span className="max-w-[120px] truncate font-semibold">
                          {p.username}
                        </span>
                        {p.online ? (
                          <Wifi className="h-3 w-3 shrink-0 text-[#34D399]" />
                        ) : (
                          <WifiOff className="h-3 w-3 shrink-0 text-[#9CA3AF]" />
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="text-[11px] text-[#9CA6C2]">
                          {p.treasuresCollected} found
                        </span>
                        <span className="font-bold text-[#FFD066]">{p.score}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toast Notifications (Leader Change / Claimed / Combo) */}
          {(toast || syncError) && (
            <div className="mx-auto max-w-sm rounded-xl border border-[#F5B942]/45 bg-[#0B0D16]/94 px-3.5 py-1.5 text-center text-xs font-semibold text-white">
              {toast || syncError}
            </div>
          )}
        </div>

        {/* Off-screen directional arrows */}
        <div className="flex items-center justify-between px-1">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-[#60A5FA]/50 bg-[#0B0D16]/85 text-[#60A5FA] ${
              offLeft ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ChevronLeft className="h-5 w-5" />
          </div>
          <div className="h-5 w-5 rounded-full border border-white/25" />
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-[#60A5FA]/50 bg-[#0B0D16]/85 text-[#60A5FA] ${
              offRight ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ChevronRight className="h-5 w-5" />
          </div>
        </div>

        {/* Bottom Dock */}
        <div className="flex flex-col gap-2">
          {cameraNotice && (
            <div className="mx-auto rounded-xl border border-[#F5B942]/30 bg-[#0B0D16]/92 px-3 py-1.5 text-center text-[11px] text-[#E5E7EB]">
              {cameraNotice}
            </div>
          )}
          <div className="flex items-end justify-between gap-2">
            <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
              <div className="text-[10px] text-[#9CA6C2]">Unclaimed</div>
              <div className="font-display text-lg font-bold text-white tabular-nums">
                {activeSpawns.length} <span className="text-xs font-normal text-[#A8B0C8]">left</span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                onClick={() => void handleToggleGyro()}
                className={`flex h-10 min-w-[40px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold ${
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
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-[#60A5FA]"
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={() => void startCamera(facingMode)}
                  className="flex h-10 items-center gap-1 rounded-xl border border-[#3B82F6]/60 bg-[#0B0D16]/90 px-2.5 text-xs font-semibold text-[#60A5FA]"
                >
                  <Camera className="h-4 w-4" />
                  <span>Camera</span>
                </button>
              )}

              <button
                onClick={() => {
                  soundEngine.playTap();
                  stopCamera();
                  onExit();
                }}
                aria-label="Leave battle"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
