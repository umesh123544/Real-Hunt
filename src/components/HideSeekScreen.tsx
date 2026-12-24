import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  FlipHorizontal2,
  Lightbulb,
  Lock,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  Snowflake,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { MatchOutcomeBanner, MatchOutcomeOverlay } from './MatchOutcomeBanner';
import {
  GAME_IMAGES,
  GameSettings,
  TREASURE_META,
  TreasureKind,
} from '../types/game';
import {
  ActiveTreasureSpawn,
  TreasureOverlayScene,
} from '../three/TreasureOverlayScene';
import {
  detectRealObjects,
  formatObjectLabel,
  isRectAimedAtCenter,
  loadObjectScanner,
  mapBboxToCoverScreen,
} from '../lib/objectScanner';
import {
  HideSeekMatchDoc,
  completeHideSeekFound,
  completeHideSeekTimeout,
  launchNextHideSeekRound,
  lockHideSeekSpot,
  reportSeekerScan,
  sendHiderHint,
  subscribeHideSeekMatch,
} from '../lib/hideSeekService';
import {
  MappedDetection,
  RealHuntObjectOverlay,
} from './RealHuntObjectOverlay';
import { LandscapeFullscreenButton } from './LandscapeGuard';
import { requestLandscapeFullscreen } from '../lib/orientation';
import { soundEngine } from '../lib/audio';

interface HideSeekScreenProps {
  matchId: string;
  roomCode: string;
  authUser: User;
  settings: GameSettings;
  onToggleMute: () => void;
  onSwitchMatch: (nextMatchId: string) => void;
  onExit: () => void;
}

interface LiveHiderObject {
  className: string;
  label: string;
  score: number;
  lastSeenMs: number;
  liveNow: boolean;
}

const RECENT_DETECT_TTL_MS = 6000;

function formatFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error?.toLowerCase().includes('insufficient permissions')) {
        return 'Permission denied while syncing match. Please retry or rejoin the room.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through
    }
  }
  return raw;
}

const QUICK_HINTS = [
  'Getting warmer!',
  'Check higher!',
  'Check lower!',
  'You are very close!',
];

const TREASURE_CHOICES: TreasureKind[] = [
  TreasureKind.Coin,
  TreasureKind.Diamond,
  TreasureKind.Key,
  TreasureKind.Chest,
];

export const HideSeekScreen: React.FC<HideSeekScreenProps> = ({
  matchId,
  roomCode,
  authUser,
  settings,
  onToggleMute,
  onSwitchMatch,
  onExit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<Awaited<ReturnType<typeof loadObjectScanner>> | null>(null);

  const [match, setMatch] = useState<HideSeekMatchDoc | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [cameraState, setCameraState] = useState<'requesting' | 'live' | 'fallback'>(
    'requesting'
  );
  const [scannerStatus, setScannerStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );

  // Hider setup draft
  const [chosenClass, setChosenClass] = useState<string>('');
  const [chosenTreasure, setChosenTreasure] = useState<TreasureKind>(TreasureKind.Chest);
  const [clueDraft, setClueDraft] = useState<string>('');
  const [manualObjectDraft, setManualObjectDraft] = useState<string>('');
  const [locking, setLocking] = useState(false);

  // Seeker & Hider live detection state
  const [mappedDetections, setMappedDetections] = useState<MappedDetection[]>([]);
  const [detectedHiderObjects, setDetectedHiderObjects] = useState<LiveHiderObject[]>([]);
  const [searchedClasses, setSearchedClasses] = useState<string[]>([]);
  const [scanProgress, setScanProgress] = useState(0);
  const [revealSpawns, setRevealSpawns] = useState<ActiveTreasureSpawn[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(60);
  const [switchingRound, setSwitchingRound] = useState(false);

  const seenHiderObjectsRef = useRef<Map<string, LiveHiderObject>>(new Map());
  const lastToastRef = useRef<number | null>(null);
  const lastReportRef = useRef<number>(0);
  const timeoutSentRef = useRef(false);
  const foundSentRef = useRef(false);
  const [outcomeDoneMatchId, setOutcomeDoneMatchId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (lastToastRef.current) window.clearTimeout(lastToastRef.current);
    lastToastRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(
    async (desired: 'environment' | 'user') => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('fallback');
        return;
      }
      stopCamera();
      setCameraState('requesting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: desired },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
      } catch {
        setCameraState('fallback');
      }
    },
    [stopCamera]
  );

  // Subscribe to Hide & Seek match
  useEffect(() => {
    timeoutSentRef.current = false;
    foundSentRef.current = false;
    setSearchedClasses([]);
    setScanProgress(0);
    setChosenClass('');
    setManualObjectDraft('');
    seenHiderObjectsRef.current.clear();
    setDetectedHiderObjects([]);
    setSyncError(null);

    return subscribeHideSeekMatch(
      matchId,
      (m) => {
        setMatch(m);
        if (m && m.phase === 'hiding' && m.hiderId === authUser.uid) {
          setChosenTreasure((curr) => curr || m.treasureKind);
          if (m.clueText) setClueDraft((curr) => curr || m.clueText);
        }
        if (m && (m.phase === 'found' || m.phase === 'timeout') && m.nextMatchId) {
          onSwitchMatch(m.nextMatchId);
        }
      },
      (msg) => setSyncError(msg)
    );
  }, [matchId, authUser.uid, onSwitchMatch]);

  // Landscape fullscreen + lazy-load object scanner once
  useEffect(() => {
    void requestLandscapeFullscreen();
    let cancelled = false;
    void (async () => {
      try {
        const model = await loadObjectScanner();
        if (!cancelled) {
          modelRef.current = model;
          setScannerStatus('ready');
        }
      } catch {
        if (!cancelled) setScannerStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      stopCamera();
      if (lastToastRef.current) window.clearTimeout(lastToastRef.current);
    };
  }, [stopCamera]);

  const isHider = match?.hiderId === authUser.uid;
  const isSeeker = match?.seekerId === authUser.uid;
  const needsCamera =
    (match?.phase === 'hiding' && isHider) ||
    (match?.phase === 'seeking' && isSeeker);

  useEffect(() => {
    if (needsCamera) {
      void startCamera(facingMode);
    } else {
      stopCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsCamera]);

  // Synchronized countdown timer
  useEffect(() => {
    if (!match) return;
    const tick = () => {
      const now = Date.now();
      if (match.phase === 'hiding') {
        setTimeLeft(Math.max(0, Math.ceil((match.hideEndAtMs - now) / 1000)));
      } else if (match.phase === 'seeking') {
        const rem = Math.max(0, Math.ceil((match.seekEndAtMs - now) / 1000));
        setTimeLeft(rem);
        if (rem <= 0 && !timeoutSentRef.current) {
          timeoutSentRef.current = true;
          void completeHideSeekTimeout(match.matchId);
        }
      } else {
        setTimeLeft(0);
      }
    };
    tick();
    const id = window.setInterval(tick, 300);
    return () => window.clearInterval(id);
  }, [match]);

  // Periodic COCO-SSD object scan while Hider hides or Seeker seeks
  useEffect(() => {
    if (!needsCamera || cameraState !== 'live' || scannerStatus !== 'ready' || !match) {
      setMappedDetections([]);
      return;
    }

    let running = false;
    const interval = window.setInterval(async () => {
      if (running || !modelRef.current || !videoRef.current) return;
      running = true;
      try {
        const video = videoRef.current;
        const found = await detectRealObjects(modelRef.current, video, 0.28);
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const mirrored = facingMode === 'user';

        const mapped: MappedDetection[] = found.map((obj) => {
          const rect = mapBboxToCoverScreen(
            obj.bbox,
            video.videoWidth,
            video.videoHeight,
            vw,
            vh,
            mirrored
          );

          let role: MappedDetection['role'] = 'scan';
          if (match.phase === 'hiding' && isHider) {
            if (obj.className === chosenClass) role = 'chest_ready';
          } else if (match.phase === 'seeking' && isSeeker) {
            if (obj.className === match.hiddenObjectClass) {
              role = 'chest_ready';
            } else if (searchedClasses.includes(obj.className)) {
              role = 'searched';
            }
          }

          return {
            object: obj,
            rect,
            role,
            aimed: isRectAimedAtCenter(rect, vw, vh, 36),
          };
        });

        setMappedDetections(mapped);

        // Update deduplicated live camera object list for Hider (only real detected objects)
        if (match.phase === 'hiding' && isHider) {
          const nowMs = Date.now();
          const map = seenHiderObjectsRef.current;
          const liveSet = new Set<string>();

          found.forEach((obj) => {
            liveSet.add(obj.className);
            const existing = map.get(obj.className);
            map.set(obj.className, {
              className: obj.className,
              label: obj.label,
              score: existing ? Math.max(obj.score, existing.score * 0.9) : obj.score,
              lastSeenMs: nowMs,
              liveNow: true,
            });
          });

          for (const [key, item] of map.entries()) {
            const isLive = liveSet.has(key);
            if (!isLive && key !== chosenClass && nowMs - item.lastSeenMs > RECENT_DETECT_TTL_MS) {
              map.delete(key);
            } else if (!isLive) {
              map.set(key, { ...item, liveNow: false });
            }
          }

          const list = Array.from(map.values())
            .sort((a, b) => {
              if (a.className === chosenClass) return -1;
              if (b.className === chosenClass) return 1;
              if (a.liveNow !== b.liveNow) return a.liveNow ? -1 : 1;
              return b.score - a.score;
            })
            .slice(0, 8);
          setDetectedHiderObjects(list);
        }

        // Throttled live warm/cold update to Hider while Seeker scans
        if (match.phase === 'seeking' && isSeeker && found.length > 0) {
          const sawTarget = found.some((f) => f.className === match.hiddenObjectClass);
          if (Date.now() - lastReportRef.current > 2400 && (sawTarget !== match.seekerWarm)) {
            lastReportRef.current = Date.now();
            void reportSeekerScan(match.matchId, {
              lastSearchedLabel: sawTarget
                ? `Near ${formatObjectLabel(match.hiddenObjectClass)}!`
                : found[0].label,
              searchedCount: searchedClasses.length,
              seekerWarm: sawTarget,
            });
          }
        }
      } catch {
        // Ignore single frame errors
      } finally {
        running = false;
      }
    }, 420);

    return () => window.clearInterval(interval);
  }, [
    chosenClass,
    cameraState,
    facingMode,
    isHider,
    isSeeker,
    match,
    needsCamera,
    scannerStatus,
    searchedClasses,
  ]);

  const handleSeekerFoundTreasure = useCallback(
    async (objectLabel: string) => {
      if (!match || foundSentRef.current || match.phase !== 'seeking') return;
      foundSentRef.current = true;
      setScanProgress(0);
      soundEngine.playCollect(match.treasureKind, 3);
      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate([50, 30, 80]);
      }

      setRevealSpawns([
        {
          id: `hs_rev_${Date.now()}`,
          kind: match.treasureKind,
          azimuth: 0,
          elevation: 0.08,
          distance: 2.8,
        },
      ]);

      await completeHideSeekFound(
        match.matchId,
        objectLabel,
        searchedClasses.length + 1
      );
      window.setTimeout(() => setRevealSpawns([]), 2400);
    },
    [match, searchedClasses.length, settings.vibrationEnabled]
  );

  // Aim & hold ring auto-reveals hidden treasure when Seeker keeps crosshair on it
  const aimedTarget = useMemo(() => {
    if (!match || match.phase !== 'seeking' || !isSeeker) return null;
    return mappedDetections.find((m) => m.aimed && m.role === 'chest_ready') ?? null;
  }, [isSeeker, mappedDetections, match]);

  useEffect(() => {
    if (!aimedTarget || foundSentRef.current) {
      setScanProgress(0);
      return;
    }
    const start = performance.now();
    const id = window.setInterval(() => {
      const pct = Math.min(1, (performance.now() - start) / 900);
      setScanProgress(pct);
      if (pct >= 1) {
        window.clearInterval(id);
        void handleSeekerFoundTreasure(aimedTarget.object.label);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [aimedTarget, handleSeekerFoundTreasure]);

  const handleLockHidingSpot = async () => {
    if (!match || !chosenClass || locking) return;
    soundEngine.playTap();
    setLocking(true);
    setSyncError(null);
    try {
      await lockHideSeekSpot(match.matchId, {
        treasureKind: chosenTreasure,
        objectClass: chosenClass,
        objectLabel: formatObjectLabel(chosenClass),
        clueText: clueDraft.trim() || `Look closely around the room for a hidden treasure!`,
      });
    } catch (err) {
      setSyncError(formatFriendlyError(err, 'Could not lock hiding spot.'));
    } finally {
      setLocking(false);
    }
  };

  const handleTapDetectedObject = (item: MappedDetection) => {
    if (!match) return;
    soundEngine.playTap();
    if (match.phase === 'hiding' && isHider) {
      setChosenClass(item.object.className);
      showToast(`Selected ${item.object.label} as hiding spot!`);
      return;
    }

    if (match.phase === 'seeking' && isSeeker) {
      if (item.object.className === match.hiddenObjectClass) {
        void handleSeekerFoundTreasure(item.object.label);
      } else {
        const nextSearched = searchedClasses.includes(item.object.className)
          ? searchedClasses
          : [...searchedClasses, item.object.className];
        setSearchedClasses(nextSearched);
        showToast(`Cold — ${item.object.label} is empty!`);
        void reportSeekerScan(match.matchId, {
          lastSearchedLabel: item.object.label,
          searchedCount: nextSearched.length,
          seekerWarm: false,
        });
      }
    }
  };

  const handleNextRoundSwap = async () => {
    if (!match || switchingRound) return;
    soundEngine.playTap();
    setSwitchingRound(true);
    try {
      const next = await launchNextHideSeekRound(match);
      onSwitchMatch(next.matchId);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not start next round.');
    } finally {
      setSwitchingRound(false);
    }
  };

  const formattedTime = `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;

  // Loading state
  if (!match) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#08090F] p-6 text-center px-safe">
        <p className="font-display text-xl font-bold text-white">Syncing Hide &amp; Seek...</p>
        <p className="mt-2 font-mono text-xs text-[#60A5FA]">
          Room {roomCode} · {matchId}
        </p>
        {syncError && (
          <p className="mt-3 max-w-sm rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
            {syncError}
          </p>
        )}
      </div>
    );
  }

  // ---- PHASE 3: ROUND RESULTS & SWAP ROLES (after in-gameplay outcome animation) ----
  const roundEnded = match.phase === 'found' || match.phase === 'timeout';
  const showOutcomeIntro = roundEnded && outcomeDoneMatchId !== match.matchId;

  if (roundEnded && !showOutcomeIntro) {
    const iWon = match.winnerId === authUser.uid;
    const seekerScore = match.scores[match.seekerId] || 0;
    const hiderScore = match.scores[match.hiderId] || 0;
    const treasureMeta = TREASURE_META[match.treasureKind];

    const cardBorder = iWon ? 'border-[#F5B942]/45' : 'border-[#EF4444]/45';
    const iconBg = iWon
      ? 'bg-[#F5B942]/20 text-[#FFD066]'
      : 'bg-[#EF4444]/20 text-[#FCA5A5]';

    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#08090F] px-4 py-4 pt-safe pb-safe px-safe">
        <div className="mx-auto flex min-h-full w-full max-w-4xl items-center justify-center">
          <div className={`grid w-full grid-cols-1 gap-5 rounded-3xl border ${cardBorder} bg-[#111420] p-5 sm:grid-cols-12 sm:p-6`}>
            <div className="sm:col-span-7">
              <div className="flex items-start gap-3.5">
                <div className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
                  <Trophy className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <MatchOutcomeBanner
                    outcome={iWon ? 'win' : 'lose'}
                    size="md"
                    subtitle={
                      match.phase === 'found'
                        ? `Round ${match.roundNumber} · ${match.seekerName} Found It`
                        : `Round ${match.roundNumber} · ${match.hiderName} Kept It Hidden`
                    }
                  />
                  <p className="mt-1.5 text-xs text-[#9CA6C2]">
                    {treasureMeta.label} was hidden inside a{' '}
                    <strong className="text-[#FFD066]">{match.hiddenObjectLabel}</strong>
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {[
                  { uid: match.hiderId, name: match.hiderName, role: 'Hider', pts: hiderScore },
                  { uid: match.seekerId, name: match.seekerName, role: 'Seeker', pts: seekerScore },
                ]
                  .sort((a, b) => b.pts - a.pts)
                  .map((row, idx) => (
                    <div
                      key={row.uid}
                      className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 ${
                        row.uid === authUser.uid
                          ? 'border-[#A78BFA]/55 bg-[#A78BFA]/12'
                          : 'border-white/10 bg-[#0B0D16]'
                      }`}
                    >
                      <div>
                        <span className="font-mono text-xs font-bold text-[#FFD066]">
                          #{idx + 1}{' '}
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {row.name}
                          {row.uid === authUser.uid ? ' (You)' : ''}
                        </span>
                        <span className="ml-2 text-[11px] text-[#9CA6C2]">{row.role}</span>
                      </div>
                      <span className="font-display text-xl font-bold text-[#FFD066] tabular-nums">
                        {row.pts}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B0D16] p-4 sm:col-span-5">
              <div>
                <p className="text-xs font-semibold text-[#CBD2E6]">Next Round</p>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA6C2]">
                  Swap roles so <strong>{match.seekerName}</strong> hides next and{' '}
                  <strong>{match.hiderName}</strong> searches with the camera!
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  disabled={switchingRound}
                  onClick={() => void handleNextRoundSwap()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#A78BFA] text-sm font-bold text-[#08090F] hover:bg-[#C4B5FD] disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{switchingRound ? 'Starting...' : 'Swap Roles & Next Round'}</span>
                </button>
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
    );
  }

  // ---- PHASE 1B: SEEKER WAITS WHILE HIDER HIDES ----
  if (match.phase === 'hiding' && isSeeker) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08090F] p-4 pt-safe pb-safe px-safe">
        <div className="grid w-full max-w-3xl grid-cols-1 gap-5 rounded-3xl border border-[#A78BFA]/35 bg-[#111420] p-6 sm:grid-cols-12 sm:items-center">
          <div className="sm:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#A78BFA]/15 px-3 py-1 text-xs font-semibold text-[#C4B5FD]">
              <EyeOff className="h-4 w-4" />
              <span>Round {match.roundNumber} · Don&apos;t Peek!</span>
            </div>
            <h1 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold text-white">
              {match.hiderName} Is Hiding the Treasure...
            </h1>
            <p className="mt-2 text-sm text-[#A8B0C8]">
              Wait while they point their camera at a real object and write your clue. As soon as they lock it, your camera scanner will launch automatically!
            </p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0B0D16] p-5 sm:col-span-5">
            <span className="text-[11px] font-medium text-[#9CA6C2]">Hide Timer</span>
            <span className="mt-1 font-mono text-4xl font-bold text-[#FFD066] tabular-nums">
              {formattedTime}
            </span>
            <button
              onClick={() => {
                stopCamera();
                onExit();
              }}
              className="mt-4 min-h-[44px] rounded-xl border border-white/12 px-4 text-xs font-semibold text-[#9CA6C2] hover:text-white"
            >
              Leave Room
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- PHASE 2B: HIDER LIVE SPECTATOR SCREEN ----
  if (match.phase === 'seeking' && isHider) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#08090F] px-4 py-4 pt-safe pb-safe px-safe">
        <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center">
          <div className="grid w-full grid-cols-1 gap-4 rounded-3xl border border-white/12 bg-[#111420] p-5 sm:grid-cols-12">
            {/* Left: Hidden Spot & Live Seeker Activity */}
            <div className="flex flex-col justify-between gap-3 sm:col-span-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD]">
                    <Eye className="h-4 w-4" />
                    <span>Hider Live View · Round {match.roundNumber}</span>
                  </span>
                  <span className="font-mono text-lg font-bold text-[#FFD066] tabular-nums">
                    {formattedTime}
                  </span>
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold text-white">
                  {match.seekerName} Is Searching!
                </h1>
                <div className="mt-3 rounded-2xl border border-[#FFD066]/35 bg-[#0B0D16] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#9CA6C2]">
                    Hidden Inside
                  </div>
                  <div className="mt-0.5 font-display text-lg font-bold text-[#FFD066]">
                    {TREASURE_META[match.treasureKind].label} → {match.hiddenObjectLabel}
                  </div>
                  <div className="mt-1 text-xs text-[#CBD2E6]">
                    Clue: &ldquo;{match.clueText}&rdquo;
                  </div>
                </div>
              </div>

              <div
                className={`rounded-2xl border p-3.5 ${
                  match.seekerWarm
                    ? 'border-[#F59E0B]/60 bg-[#F59E0B]/12'
                    : 'border-white/10 bg-[#0B0D16]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {match.seekerWarm ? (
                    <>
                      <Flame className="h-4 w-4 text-[#FBBF24]" />
                      <span className="text-[#FDE68A]">HOT — Seeker spotted your object!</span>
                    </>
                  ) : (
                    <>
                      <Snowflake className="h-4 w-4 text-[#60A5FA]" />
                      <span className="text-[#CBD2E6]">Cold — Still scanning the room</span>
                    </>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[#9CA6C2]">
                  Objects checked: {match.searchedCount}
                  {match.lastSearchedLabel ? ` · Last: ${match.lastSearchedLabel}` : ''}
                </div>
              </div>
            </div>

            {/* Right: Send Live Hints */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B0D16] p-4 sm:col-span-6">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD2E6]">
                  <MessageSquare className="h-4 w-4 text-[#60A5FA]" />
                  <span>Send Quick Hint</span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {QUICK_HINTS.map((hint) => (
                    <button
                      key={hint}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        void sendHiderHint(match.matchId, hint, match.revealObjectHint);
                        showToast(`Sent: "${hint}"`);
                      }}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#141826] px-2.5 text-xs font-medium text-white hover:border-[#60A5FA]/55"
                    >
                      {hint}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={match.revealObjectHint}
                  onClick={() => {
                    soundEngine.playTap();
                    void sendHiderHint(
                      match.matchId,
                      `Look for a ${match.hiddenObjectLabel}!`,
                      true
                    );
                  }}
                  className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#F5B942]/45 bg-[#F5B942]/15 text-xs font-semibold text-[#FFD066] disabled:opacity-50"
                >
                  <Lightbulb className="h-4 w-4" />
                  <span>
                    {match.revealObjectHint
                      ? 'Object Hint Revealed'
                      : `Reveal Object Hint (${match.hiddenObjectLabel})`}
                  </span>
                </button>
              </div>
              {toast && (
                <div className="text-center text-xs font-semibold text-[#34D399]">{toast}</div>
              )}
              <button
                onClick={() => {
                  stopCamera();
                  onExit();
                }}
                className="min-h-[44px] w-full rounded-xl border border-white/10 text-xs font-semibold text-[#9CA6C2] hover:text-white"
              >
                Leave Room
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---- LIVE CAMERA VIEW: HIDER PICKING SPOT OR SEEKER SEARCHING ----
  const isSeekingView = match.phase === 'seeking' && isSeeker;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none">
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
            src={GAME_IMAGES.modeHideSeek}
            alt="Hide & Seek backdrop"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#08090F]/80 via-[#0C0F1C]/55 to-[#08090F]/90" />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#08090F]/55 via-transparent to-[#08090F]/75" />

      {/* Live AR Object Brackets */}
      <RealHuntObjectOverlay
        detections={mappedDetections}
        activeTargetClass={
          isSeekingView && match.revealObjectHint ? match.hiddenObjectClass : null
        }
        scanProgress={scanProgress}
        activePhase={isSeekingView ? 'chest' : 'key'}
        hidePickerMode={!isSeekingView}
        onTapObject={handleTapDetectedObject}
      />

      {/* 3D Treasure Reveal on Find */}
      {revealSpawns.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-[25]">
          <TreasureOverlayScene
            treasures={revealSpawns}
            reducedEffects={settings.reducedEffects}
            onCollectTreasure={() => {}}
            onRadarUpdate={() => {}}
            useGyro={false}
          />
        </div>
      )}

      {/* Landscape HUD */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-4 pt-safe pb-safe px-safe">
        {/* Top Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
            <div className="text-[10px] font-semibold text-[#C4B5FD]">
              {isSeekingView ? `Seeker · Round ${match.roundNumber}` : `Hider · Round ${match.roundNumber}`}
            </div>
            <div className="font-display text-sm font-bold text-white">
              {isSeekingView
                ? match.revealObjectHint
                  ? `Find: ${match.hiddenObjectLabel}`
                  : `Find ${TREASURE_META[match.treasureKind].label}`
                : chosenClass
                ? `Hiding in: ${formatObjectLabel(chosenClass)}`
                : 'Tap a real object to hide!'}
            </div>
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3.5 py-1.5 text-center">
            <div className="text-[10px] text-[#9CA6C2]">
              {isSeekingView ? 'Seek Time' : 'Hide Time'}
            </div>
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
                const next = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(next);
                void startCamera(next);
              }}
              aria-label="Flip camera"
              className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-[#60A5FA]"
            >
              {cameraState === 'live' ? (
                <FlipHorizontal2 className="h-4 w-4" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => {
                stopCamera();
                onExit();
              }}
              aria-label="Leave Hide & Seek"
              className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center Clue / Hint Banner & Crosshair */}
        <div className="flex flex-col items-center gap-2">
          {isSeekingView && (
            <div className="max-w-md rounded-2xl border border-[#A78BFA]/45 bg-[#0B0D16]/92 px-3.5 py-1.5 text-center">
              <div className="text-[11px] font-semibold text-[#E9D5FF]">
                Clue: &ldquo;{match.clueText || 'Scan real objects around you!'}&rdquo;
              </div>
              {match.hintMessage && (
                <div className="mt-0.5 text-[10px] font-bold text-[#FFD066]">
                  Hint: {match.hintMessage}
                </div>
              )}
            </div>
          )}

          {toast && (
            <div className="rounded-xl border border-[#FFD066]/45 bg-[#0B0D16]/94 px-3 py-1 text-xs font-semibold text-white">
              {toast}
            </div>
          )}

          <div
            aria-hidden="true"
            className={`flex items-center justify-center rounded-full border-2 transition-all ${
              aimedTarget
                ? 'h-12 w-12 border-[#FFD066] shadow-[0_0_20px_rgba(255,208,102,0.65)]'
                : 'h-8 w-8 border-white/35'
            }`}
          >
            <div className="h-1.5 w-1.5 rounded-full bg-white" />
          </div>
        </div>

        {/* Bottom Dock: Hider Live Camera Object Picker OR Seeker Search Controls */}
        {!isSeekingView ? (
          <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl border border-white/14 bg-[#0B0D16]/92 p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="no-scrollbar flex flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto min-w-0">
                {cameraState === 'live' && scannerStatus === 'ready' ? (
                  detectedHiderObjects.length > 0 ? (
                    detectedHiderObjects.map((obj) => {
                      const selected = chosenClass === obj.className;
                      return (
                        <button
                          key={obj.className}
                          type="button"
                          onClick={() => {
                            soundEngine.playTap();
                            setChosenClass(obj.className);
                            showToast(`Selected ${obj.label} as hiding spot!`);
                          }}
                          className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            selected
                              ? 'bg-[#F5B942] text-[#08090F]'
                              : 'border border-white/12 bg-[#161B2D] text-[#E5E7EB] hover:border-[#60A5FA]/60'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              selected
                                ? 'bg-[#08090F]'
                                : obj.liveNow
                                ? 'bg-[#34D399]'
                                : 'bg-[#64748B]'
                            }`}
                          />
                          <span>{obj.label}</span>
                          <span className="opacity-70 tabular-nums">
                            {Math.round(obj.score * 100)}%
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#60A5FA]/30 bg-[#121626] px-2.5 py-1 text-[11px] font-medium text-[#CBD2E6] whitespace-nowrap">
                      <Search className="h-3.5 w-3.5 shrink-0 text-[#60A5FA] animate-pulse" />
                      Move camera — detected objects appear here
                    </span>
                  )
                ) : scannerStatus === 'loading' && cameraState === 'live' ? (
                  <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#121626] px-2.5 py-1 text-[11px] font-medium text-[#CBD2E6] whitespace-nowrap">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#A78BFA] animate-pulse" />
                    Loading live object scanner...
                  </span>
                ) : (
                  <input
                    type="text"
                    value={manualObjectDraft}
                    maxLength={40}
                    onChange={(e) => {
                      const val = e.target.value;
                      setManualObjectDraft(val);
                      setChosenClass(val.trim().toLowerCase());
                    }}
                    placeholder="Camera unavailable — type an object name"
                    className="min-h-[36px] w-full max-w-xs rounded-lg border border-white/12 bg-[#121626] px-2.5 text-xs text-white placeholder-[#6B7280] outline-none focus:border-[#F5B942]"
                  />
                )}
              </div>
              <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto">
                {TREASURE_CHOICES.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setChosenTreasure(kind)}
                    className={`min-h-[34px] shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                      chosenTreasure === kind
                        ? 'bg-[#A78BFA] text-[#08090F]'
                        : 'bg-[#161B2D] text-[#9CA6C2]'
                    }`}
                  >
                    {TREASURE_META[kind].label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={clueDraft}
                maxLength={100}
                onChange={(e) => setClueDraft(e.target.value)}
                placeholder="Write a clue (e.g. near the study corner)..."
                className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#121626] px-3 text-xs text-white placeholder-[#6B7280] outline-none focus:border-[#A78BFA]"
              />
              <button
                type="button"
                disabled={!chosenClass || locking}
                onClick={() => void handleLockHidingSpot()}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#F5B942] px-4 text-xs font-bold text-[#08090F] disabled:opacity-50 whitespace-nowrap"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {locking
                    ? 'Locking...'
                    : chosenClass
                    ? `Lock ${formatObjectLabel(chosenClass)}`
                    : 'Pick Object'}
                </span>
              </button>
            </div>
            {syncError && <p className="text-[11px] text-[#FCA5A5]">{syncError}</p>}
          </div>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5 text-[11px]">
                <span className="font-semibold text-[#34D399]">
                  {scannerStatus === 'ready'
                    ? `Scanning · ${mappedDetections.length} obj`
                    : scannerStatus === 'loading'
                    ? 'Loading scanner...'
                    : 'Manual mode'}
                </span>
                <span className="ml-2 text-[#9CA6C2]">
                  Checked: {searchedClasses.length}
                </span>
              </div>

              {!match.revealObjectHint && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    void reportSeekerScan(match.matchId, {
                      lastSearchedLabel: 'Used hint',
                      searchedCount: searchedClasses.length,
                      seekerWarm: match.seekerWarm,
                      revealObjectHint: true,
                    });
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#F5B942]/45 bg-[#0B0D16]/90 px-3 text-[11px] font-semibold text-[#FFD066]"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>Hint</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                const visibleMatch = mappedDetections.find(
                  (m) => m.object.className === match.hiddenObjectClass
                );
                if (visibleMatch) {
                  void handleSeekerFoundTreasure(visibleMatch.object.label);
                } else if (scannerStatus === 'error' || cameraState === 'fallback') {
                  void handleSeekerFoundTreasure(match.hiddenObjectLabel);
                } else if (mappedDetections.length > 0) {
                  handleTapDetectedObject(mappedDetections[0]);
                } else {
                  showToast('Point camera at real objects around you!');
                }
              }}
              className={`pointer-events-auto flex h-16 w-16 sm:h-[70px] sm:w-[70px] flex-col items-center justify-center rounded-full border-2 font-display transition-all active:scale-95 ${
                aimedTarget
                  ? 'border-[#FFD066] bg-[#F5B942] text-[#08090F] shadow-[0_0_24px_rgba(245,185,66,0.55)]'
                  : 'border-white/25 bg-[#0B0D16]/88 text-[#CBD2E6]'
              }`}
            >
              {aimedTarget ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : (
                <Search className="h-6 w-6" />
              )}
              <span className="mt-0.5 text-[9px] font-bold uppercase">
                {aimedTarget ? 'Found!' : 'Check'}
              </span>
            </button>
          </div>
        )}
      </div>

      {showOutcomeIntro && (
        <MatchOutcomeOverlay
          outcome={match.winnerId === authUser.uid ? 'win' : 'lose'}
          subtitle={
            match.phase === 'found'
              ? `Round ${match.roundNumber} · ${match.seekerName} Found It`
              : `Round ${match.roundNumber} · ${match.hiderName} Kept It Hidden`
          }
          onContinue={() => setOutcomeDoneMatchId(match.matchId)}
        />
      )}
    </div>
  );
};
