import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FlipHorizontal2,
  KeyRound,
  Lock,
  PackageOpen,
  Pause,
  Play,
  Radar,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DifficultyLevel,
  GAME_IMAGES,
  GameMode,
  GameSettings,
  MatchResult,
  TREASURE_META,
  TreasureKind,
} from '../types/game';
import {
  ActiveTreasureSpawn,
  TreasureOverlayScene,
} from '../three/TreasureOverlayScene';
import {
  DetectedRealObject,
  detectRealObjects,
  formatObjectLabel,
  isRectAimedAtCenter,
  loadObjectScanner,
  mapBboxToCoverScreen,
} from '../lib/objectScanner';
import {
  MappedDetection,
  RealHuntObjectOverlay,
} from './RealHuntObjectOverlay';
import { LandscapeFullscreenButton } from './LandscapeGuard';
import { requestLandscapeFullscreen } from '../lib/orientation';
import { soundEngine } from '../lib/audio';

interface RealHuntCameraScreenProps {
  difficulty: DifficultyLevel;
  settings: GameSettings;
  startWithCamera: boolean;
  onToggleMute: () => void;
  onSwitchToClassic3D: () => void;
  onExit: () => void;
  onComplete: (result: MatchResult) => void;
}

const HUNT_CONFIG: Record<
  DifficultyLevel,
  { keysNeeded: number; durationSec: number; bonusScore: number; bonusCoins: number }
> = {
  [DifficultyLevel.Casual]: {
    keysNeeded: 1,
    durationSec: 90,
    bonusScore: 200,
    bonusCoins: 100,
  },
  [DifficultyLevel.Standard]: {
    keysNeeded: 2,
    durationSec: 120,
    bonusScore: 450,
    bonusCoins: 200,
  },
  [DifficultyLevel.Intense]: {
    keysNeeded: 3,
    durationSec: 150,
    bonusScore: 800,
    bonusCoins: 350,
  },
};

export const RealHuntCameraScreen: React.FC<RealHuntCameraScreenProps> = ({
  difficulty,
  settings,
  startWithCamera,
  onToggleMute,
  onSwitchToClassic3D,
  onExit,
  onComplete,
}) => {
  const cfg = HUNT_CONFIG[difficulty];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<Awaited<ReturnType<typeof loadObjectScanner>> | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [cameraState, setCameraState] = useState<'requesting' | 'live' | 'fallback'>(
    startWithCamera ? 'requesting' : 'fallback'
  );
  const [scannerStatus, setScannerStatus] = useState<
    'loading' | 'ready' | 'error'
  >('loading');
  const [scannerNotice, setScannerNotice] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState(cfg.durationSec);

  // Core Real-Hunt progression
  const [keysFound, setKeysFound] = useState(0);
  const [boxUnlocked, setBoxUnlocked] = useState(false);
  const [score, setScore] = useState(0);
  const [coinsEarned, setCoinsEarned] = useState(0);
  const [keyTargetClass, setKeyTargetClass] = useState<string | null>(null);
  const [chestTargetClass, setChestTargetClass] = useState<string | null>(null);
  const [searchedClasses, setSearchedClasses] = useState<string[]>([]);
  const [chestSpottedEarly, setChestSpottedEarly] = useState(false);
  const [allowReuseObject, setAllowReuseObject] = useState(false);

  // Live detection overlay state
  const [mappedDetections, setMappedDetections] = useState<MappedDetection[]>([]);
  const [scanProgress, setScanProgress] = useState(0);
  const [banner, setBanner] = useState<{
    title: string;
    subtitle: string;
    tone: 'key' | 'chest' | 'info';
  } | null>(null);

  // 3D reveal pop-out spawn shown straight over the real camera object
  const [revealSpawns, setRevealSpawns] = useState<ActiveTreasureSpawn[]>([]);

  const lastBannerRef = useRef<number | null>(null);
  const lastAssignWaitRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);
  const statsRef = useRef({
    score: 0,
    coinsEarned: 0,
    keysFound: 0,
    timeLeft: cfg.durationSec,
    usedLiveCamera: false,
  });
  statsRef.current = {
    score,
    coinsEarned,
    keysFound,
    timeLeft,
    usedLiveCamera: cameraState === 'live',
  };

  const showBanner = useCallback(
    (title: string, subtitle: string, tone: 'key' | 'chest' | 'info' = 'info') => {
      setBanner({ title, subtitle, tone });
      if (lastBannerRef.current) window.clearTimeout(lastBannerRef.current);
      lastBannerRef.current = window.setTimeout(() => setBanner(null), 3000);
    },
    []
  );

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(
    async (desiredFacing: 'environment' | 'user') => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('fallback');
        setScannerNotice(
          'Live camera is unavailable on this browser. Switch to Classic 3D Sweep or enable camera permissions.'
        );
        return;
      }
      stopCameraStream();
      setCameraState('requesting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: desiredFacing },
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
        setScannerNotice(null);
      } catch {
        setCameraState('fallback');
        setScannerNotice(
          'Camera permission denied. Allow camera access or tap Classic 3D Sweep to play.'
        );
      }
    },
    [stopCameraStream]
  );

  // Request fullscreen landscape + start live camera + lazy-load COCO-SSD
  useEffect(() => {
    void requestLandscapeFullscreen();
    if (startWithCamera) {
      void startCamera(facingMode);
    }

    let cancelled = false;
    void (async () => {
      try {
        const model = await loadObjectScanner();
        if (cancelled) return;
        modelRef.current = model;
        setScannerStatus('ready');
      } catch (err) {
        console.error('[REAL HUNT] Object scanner failed to load:', err);
        if (!cancelled) {
          setScannerStatus('error');
          setScannerNotice(
            'Real-object scanner could not download right now. You can use Pulse Scan or Classic 3D Sweep.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      stopCameraStream();
      if (lastBannerRef.current) window.clearTimeout(lastBannerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishHunt = useCallback(
    (won: boolean, remaining: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      stopCameraStream();

      const snap = statsRef.current;
      const timeBonus = won ? remaining * 10 : 0;
      const finalScore = Math.round(
        snap.score + (won ? cfg.bonusScore + timeBonus : 0)
      );
      const totalCoins = snap.coinsEarned + (won ? cfg.bonusCoins : 0);

      if (won) soundEngine.playVictory();
      else soundEngine.playRoundEnd();

      onComplete({
        id: `rh_${Date.now().toString(36)}`,
        mode: GameMode.RealHunt,
        difficulty,
        score: finalScore,
        coinsEarned: totalCoins,
        treasuresFound: snap.keysFound + (won ? 1 : 0),
        totalTreasures: cfg.keysNeeded + 1,
        bestCombo: Math.max(1, snap.keysFound),
        timeRemaining: remaining,
        durationSec: cfg.durationSec,
        counts: {
          coin: 0,
          diamond: 0,
          key: snap.keysFound,
          chest: won ? 1 : 0,
        },
        usedLiveCamera: snap.usedLiveCamera,
        playedAt: new Date().toISOString(),
      });
    },
    [cfg.bonusCoins, cfg.bonusScore, cfg.durationSec, cfg.keysNeeded, difficulty, onComplete, stopCameraStream]
  );

  // Countdown timer
  useEffect(() => {
    if (isPaused || boxUnlocked || finishedRef.current) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          window.setTimeout(() => finishHunt(false, 0), 120);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPaused, boxUnlocked, finishHunt]);

  // Spawn temporary 3D reveal model (Key or Royal Chest) straight over the real world view
  const trigger3DReveal = useCallback((kind: TreasureKind) => {
    const id = `reveal_${kind}_${Date.now().toString(36)}`;
    setRevealSpawns([
      {
        id,
        kind,
        azimuth: 0,
        elevation: 0.08,
        distance: 2.9,
      },
    ]);
    window.setTimeout(() => {
      setRevealSpawns((prev) => prev.filter((item) => item.id !== id));
    }, kind === TreasureKind.Chest ? 2400 : 1800);
  }, []);

  const activePhase: 'key' | 'chest' | 'done' = boxUnlocked
    ? 'done'
    : keysFound < cfg.keysNeeded
    ? 'key'
    : 'chest';

  const revealTargetInsideObject = useCallback(
    (role: 'key' | 'chest_ready' | 'chest_locked', objectLabel: string, className: string) => {
      if (role === 'chest_locked') {
        setChestSpottedEarly(true);
        soundEngine.playTap();
        showBanner(
          'Locked Treasure Box!',
          `Hidden inside this ${objectLabel} — find the Key first!`,
          'info'
        );
        return;
      }

      if (role === 'key') {
        const meta = TREASURE_META[TreasureKind.Key];
        const nextKeys = keysFound + 1;
        setKeysFound(nextKeys);
        setScore((s) => s + meta.points + 75);
        setCoinsEarned((c) => c + meta.coins + 20);
        setSearchedClasses((prev) =>
          prev.includes(className) ? prev : [...prev, className]
        );
        setKeyTargetClass(null);
        setScanProgress(0);
        setAllowReuseObject(false);
        lastAssignWaitRef.current = Date.now();

        soundEngine.playCollect(TreasureKind.Key, nextKeys);
        if (settings.vibrationEnabled && navigator.vibrate) navigator.vibrate([40, 25, 45]);
        trigger3DReveal(TreasureKind.Key);

        if (nextKeys >= cfg.keysNeeded) {
          showBanner(
            'All Keys Found!',
            chestTargetClass
              ? `Return to the ${formatObjectLabel(chestTargetClass)} to unlock the Treasure Box!`
              : 'Now scan real objects to locate the Treasure Box!',
            'chest'
          );
        } else {
          showBanner(
            `Key ${nextKeys}/${cfg.keysNeeded} Found!`,
            `Pulled from inside the ${objectLabel}. Scan another object for the next key!`,
            'key'
          );
        }
        return;
      }

      if (role === 'chest_ready') {
        const meta = TREASURE_META[TreasureKind.Chest];
        setBoxUnlocked(true);
        setScore((s) => s + meta.points + 250);
        setCoinsEarned((c) => c + meta.coins + 80);
        setScanProgress(0);

        soundEngine.playCollect(TreasureKind.Chest, 3);
        if (settings.vibrationEnabled && navigator.vibrate) {
          navigator.vibrate([50, 30, 60, 30, 90]);
        }
        trigger3DReveal(TreasureKind.Chest);

        showBanner(
          'Treasure Box Unlocked!',
          `Opened inside the ${objectLabel} with your Key!`,
          'chest'
        );

        window.setTimeout(() => finishHunt(true, statsRef.current.timeLeft), 1650);
      }
    },
    [
      cfg.keysNeeded,
      chestTargetClass,
      finishHunt,
      keysFound,
      settings.vibrationEnabled,
      showBanner,
      trigger3DReveal,
    ]
  );

  // Real-object hiding logic: dynamically hides Key(s) & Box inside detected real objects
  const assignTargetsFromObjects = useCallback(
    (objs: DetectedRealObject[]) => {
      if (objs.length === 0 || boxUnlocked) return;
      const distinctClasses = Array.from(new Set(objs.map((o) => o.className)));

      // Pick a hiding object for the next Key if none is currently hidden
      if (keysFound < cfg.keysNeeded && !keyTargetClass) {
        const fresh = distinctClasses.filter(
          (c) =>
            (allowReuseObject || !searchedClasses.includes(c)) &&
            c !== chestTargetClass
        );
        const pool = fresh.length > 0 ? fresh : allowReuseObject ? distinctClasses : [];
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          setKeyTargetClass(picked);
          lastAssignWaitRef.current = Date.now();
          showBanner(
            'Key Signal Detected!',
            `Search inside a ${formatObjectLabel(picked)} with your camera!`,
            'key'
          );
        }
      }

      // Pick a different real object for the Treasure Box when possible
      if (!chestTargetClass) {
        const otherClasses = distinctClasses.filter(
          (c) => c !== keyTargetClass && (allowReuseObject || !searchedClasses.includes(c))
        );
        if (otherClasses.length > 0) {
          const picked = otherClasses[Math.floor(Math.random() * otherClasses.length)];
          setChestTargetClass(picked);
          if (keysFound >= cfg.keysNeeded) {
            showBanner(
              'Treasure Box Signal!',
              `Hidden inside a ${formatObjectLabel(picked)}! Aim & unlock it.`,
              'chest'
            );
          }
        } else if (keysFound >= cfg.keysNeeded && allowReuseObject && distinctClasses.length > 0) {
          const picked = distinctClasses[0];
          setChestTargetClass(picked);
          showBanner(
            'Treasure Box Revealed Nearby!',
            `Check inside the ${formatObjectLabel(picked)} with your Key!`,
            'chest'
          );
        }
      }
    },
    [
      allowReuseObject,
      boxUnlocked,
      chestTargetClass,
      keyTargetClass,
      keysFound,
      cfg.keysNeeded,
      searchedClasses,
      showBanner,
    ]
  );

  // Periodic camera object detection loop (~650ms)
  useEffect(() => {
    if (
      isPaused ||
      boxUnlocked ||
      cameraState !== 'live' ||
      scannerStatus !== 'ready'
    ) {
      return;
    }

    let running = false;
    const interval = window.setInterval(async () => {
      if (running || !modelRef.current || !videoRef.current) return;
      running = true;
      try {
        const video = videoRef.current;
        const found = await detectRealObjects(modelRef.current, video, 0.35);

        // Allow reusing current room object if player has waited > 6s without finding a new object type
        if (
          found.length > 0 &&
          ((keysFound < cfg.keysNeeded && !keyTargetClass) ||
            (keysFound >= cfg.keysNeeded && !chestTargetClass)) &&
          Date.now() - lastAssignWaitRef.current > 6000
        ) {
          setAllowReuseObject(true);
        }

        assignTargetsFromObjects(found);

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
          if (obj.className === keyTargetClass && keysFound < cfg.keysNeeded) {
            role = 'key';
          } else if (obj.className === chestTargetClass) {
            role = keysFound >= cfg.keysNeeded ? 'chest_ready' : 'chest_locked';
          } else if (searchedClasses.includes(obj.className)) {
            role = 'searched';
          }

          const aimed = isRectAimedAtCenter(rect, vw, vh, 36);
          return { object: obj, rect, role, aimed };
        });

        setMappedDetections(mapped);
      } catch (err) {
        console.error('[REAL HUNT] Frame scan error:', err);
      } finally {
        running = false;
      }
    }, 620);

    return () => window.clearInterval(interval);
  }, [
    assignTargetsFromObjects,
    boxUnlocked,
    cameraState,
    cfg.keysNeeded,
    chestTargetClass,
    facingMode,
    isPaused,
    keyTargetClass,
    keysFound,
    scannerStatus,
    searchedClasses,
  ]);

  // Aim-and-hold scan ring auto-unlocks target object when crosshair stays steady (~0.9s)
  const aimedTarget = useMemo(
    () =>
      mappedDetections.find(
        (m) =>
          m.aimed &&
          (m.role === 'key' || m.role === 'chest_ready')
      ) ?? null,
    [mappedDetections]
  );

  useEffect(() => {
    if (!aimedTarget || isPaused || boxUnlocked) {
      setScanProgress(0);
      return;
    }

    const startTime = performance.now();
    const HOLD_MS = 950;
    const id = window.setInterval(() => {
      const pct = Math.min(1, (performance.now() - startTime) / HOLD_MS);
      setScanProgress(pct);
      if (pct >= 1) {
        window.clearInterval(id);
        revealTargetInsideObject(
          aimedTarget.role === 'key' ? 'key' : 'chest_ready',
          aimedTarget.object.label,
          aimedTarget.object.className
        );
      }
    }, 50);

    return () => window.clearInterval(id);
  }, [aimedTarget, boxUnlocked, isPaused, revealTargetInsideObject]);

  // Manual Pulse Scan / Tap action button (works with real object OR quick-spot fallback if camera sees no listed object)
  const handleManualSearchAction = () => {
    soundEngine.playTap();
    if (aimedTarget && (aimedTarget.role === 'key' || aimedTarget.role === 'chest_ready')) {
      revealTargetInsideObject(
        aimedTarget.role === 'key' ? 'key' : 'chest_ready',
        aimedTarget.object.label,
        aimedTarget.object.className
      );
      return;
    }

    // Check if an early locked box is aimed
    const aimedLocked = mappedDetections.find(
      (m) => m.aimed && m.role === 'chest_locked'
    );
    if (aimedLocked) {
      revealTargetInsideObject(
        'chest_locked',
        aimedLocked.object.label,
        aimedLocked.object.className
      );
      return;
    }

    // Check if any target object is currently visible on screen (one-tap accessibility)
    const visibleTarget = mappedDetections.find(
      (m) => m.role === 'key' || m.role === 'chest_ready'
    );
    if (visibleTarget) {
      revealTargetInsideObject(
        visibleTarget.role === 'key' ? 'key' : 'chest_ready',
        visibleTarget.object.label,
        visibleTarget.object.className
      );
      return;
    }

    // Fallback when scanning an empty wall / offline model: let player force a nearby hide-spot pulse
    if (mappedDetections.length > 0) {
      setAllowReuseObject(true);
      assignTargetsFromObjects(mappedDetections.map((m) => m.object));
      showBanner(
        'Deep Scan Active',
        `Searching ${mappedDetections[0].object.label} closely...`,
        'info'
      );
    } else if (scannerStatus === 'error' || cameraState === 'fallback') {
      revealTargetInsideObject(
        activePhase === 'key' ? 'key' : 'chest_ready',
        'Spot',
        `spot_${Date.now()}`
      );
    } else {
      setAllowReuseObject(true);
      showBanner(
        'Move Camera Around',
        'Point at a chair, bottle, cup, book, laptop, or table to scan inside it!',
        'info'
      );
    }
  };

  const activeTargetClass =
    activePhase === 'key' ? keyTargetClass : activePhase === 'chest' ? chestTargetClass : null;

  const clueHeadline =
    activePhase === 'done'
      ? 'Treasure Box Unlocked!'
      : activePhase === 'key'
      ? keyTargetClass
        ? `Key hidden inside: ${formatObjectLabel(keyTargetClass)}`
        : 'Move camera to find the hidden Key'
      : chestTargetClass
      ? `Box hidden inside: ${formatObjectLabel(chestTargetClass)}`
      : 'Move camera to find the Treasure Box';

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${minutes}:${String(seconds).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none">
      {/* Full-Screen Live Camera View */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          cameraState === 'live' ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
      />

      {/* Backdrop only when live camera isn't running */}
      {cameraState !== 'live' && (
        <div className="absolute inset-0">
          <img
            src={GAME_IMAGES.modeRealHunt}
            alt="Real Hunt camera fallback backdrop"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#08090F]/80 via-[#0C0F1C]/55 to-[#08090F]/90" />
        </div>
      )}

      {/* Subtle edge vignette for crisp HUD contrast */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#08090F]/60 via-transparent to-[#08090F]/70" />

      {/* Live Real-Object AR Bracket Overlay */}
      <RealHuntObjectOverlay
        detections={mappedDetections}
        activeTargetClass={activeTargetClass}
        scanProgress={scanProgress}
        activePhase={activePhase}
        onTapObject={(item) => {
          if (
            item.role === 'key' ||
            item.role === 'chest_ready' ||
            item.role === 'chest_locked'
          ) {
            revealTargetInsideObject(
              item.role,
              item.object.label,
              item.object.className
            );
          } else {
            showBanner(
              `${item.object.label} Scanned`,
              item.role === 'searched'
                ? 'Already searched — check another object!'
                : 'Empty here — keep moving your camera!',
              'info'
            );
          }
        }}
      />

      {/* Temporary 3D Key / Chest Reveal popping out of the real camera view */}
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

      {/* Landscape Perimeter HUD (NO backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-4 pt-safe pb-safe px-safe">
        {/* Top Row: Objective Progress · Timer · Controls */}
        <div className="flex items-start justify-between gap-2">
          {/* Left: Keys & Box Progress */}
          <div className="flex items-center gap-2">
            <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <KeyRound
                    className={`h-4 w-4 ${
                      keysFound >= cfg.keysNeeded ? 'text-[#34D399]' : 'text-[#A78BFA]'
                    }`}
                  />
                  <span className="font-mono text-sm font-bold text-white tabular-nums">
                    {keysFound}/{cfg.keysNeeded}
                  </span>
                </div>
                <div className="h-4 w-px bg-white/15" />
                <div className="flex items-center gap-1.5">
                  {boxUnlocked ? (
                    <CheckCircle2 className="h-4 w-4 text-[#34D399]" />
                  ) : keysFound >= cfg.keysNeeded ? (
                    <PackageOpen className="h-4 w-4 text-[#FFD066]" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#9CA6C2]" />
                  )}
                  <span
                    className={`text-[11px] font-semibold ${
                      boxUnlocked
                        ? 'text-[#34D399]'
                        : keysFound >= cfg.keysNeeded
                        ? 'text-[#FFD066]'
                        : 'text-[#9CA6C2]'
                    }`}
                  >
                    {boxUnlocked
                      ? 'Opened'
                      : keysFound >= cfg.keysNeeded
                      ? 'Unlocked'
                      : chestSpottedEarly
                      ? 'Spotted'
                      : 'Locked'}
                  </span>
                </div>
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-[#FFD066] tabular-nums">
                Score {score.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Center: Timer */}
          <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3.5 py-1.5 text-center">
            <div className="text-[10px] font-medium text-[#A8B0C8]">Real Hunt</div>
            <div
              className={`font-mono text-base sm:text-lg font-bold leading-tight tabular-nums ${
                timeLeft <= 15 ? 'text-[#F87171]' : 'text-white'
              }`}
            >
              {formattedTime}
            </div>
          </div>

          {/* Right: Controls */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            <LandscapeFullscreenButton className="!h-10 !w-10 sm:!h-11 sm:!w-11 !bg-[#0B0D16]/90" />
            <button
              onClick={onToggleMute}
              aria-label={settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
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
                setIsPaused((p) => !p);
              }}
              aria-label={isPaused ? 'Resume hunt' : 'Pause hunt'}
              className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
            >
              {isPaused ? (
                <Play className="h-4 w-4 text-[#FFD066]" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Center Crosshair + Banner Notification */}
        <div className="relative flex flex-col items-center justify-center gap-2">
          {banner && (
            <div
              className={`rounded-2xl border px-4 py-2 text-center shadow-lg ${
                banner.tone === 'chest'
                  ? 'border-[#FFD066]/60 bg-[#0B0D16]/94 text-[#FFD066]'
                  : banner.tone === 'key'
                  ? 'border-[#A78BFA]/60 bg-[#0B0D16]/94 text-[#DDD6FE]'
                  : 'border-white/20 bg-[#0B0D16]/92 text-white'
              }`}
            >
              <div className="font-display text-sm font-bold">{banner.title}</div>
              <div className="text-[11px] text-[#CBD2E6]">{banner.subtitle}</div>
            </div>
          )}

          {/* Minimal Center Scanner Crosshair */}
          <div
            aria-hidden="true"
            className={`flex items-center justify-center rounded-full border-2 transition-all duration-150 ${
              aimedTarget
                ? aimedTarget.role === 'chest_ready'
                  ? 'h-12 w-12 border-[#FFD066] shadow-[0_0_20px_rgba(255,208,102,0.65)]'
                  : 'h-12 w-12 border-[#A78BFA] shadow-[0_0_20px_rgba(167,139,250,0.65)]'
                : 'h-8 w-8 border-white/35'
            }`}
          >
            <div
              className={`h-1.5 w-1.5 rounded-full ${
                aimedTarget ? 'bg-white' : 'bg-white/55'
              }`}
            />
          </div>
        </div>

        {/* Bottom Landscape Controls */}
        <div className="flex flex-col gap-1.5">
          {scannerNotice && (
            <div className="mx-auto max-w-lg rounded-xl border border-[#F5B942]/35 bg-[#0B0D16]/92 px-3 py-1.5 text-center text-[11px] text-[#F4F5F8]">
              {scannerNotice}
            </div>
          )}

          <div className="flex items-end justify-between gap-3">
            {/* Bottom-Left: Active Clue & Camera Scanner Status */}
            <div className="pointer-events-auto min-w-0 flex-1 max-w-[260px] sm:max-w-sm rounded-2xl border border-white/14 bg-[#0B0D16]/90 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
                <Radar
                  className={`h-3.5 w-3.5 shrink-0 ${
                    scannerStatus === 'ready'
                      ? 'text-[#34D399]'
                      : scannerStatus === 'loading'
                      ? 'text-[#FFD066]'
                      : 'text-[#F87171]'
                  }`}
                />
                <span
                  className={`truncate ${
                    scannerStatus === 'ready'
                      ? 'text-[#34D399]'
                      : scannerStatus === 'loading'
                      ? 'text-[#FFD066]'
                      : 'text-[#FCA5A5]'
                  }`}
                >
                  {scannerStatus === 'ready'
                    ? `Scanning live · ${mappedDetections.length} object${
                        mappedDetections.length === 1 ? '' : 's'
                      }`
                    : scannerStatus === 'loading'
                    ? 'Starting object scanner...'
                    : 'Manual scan mode'}
                </span>
              </div>
              <div className="mt-0.5 truncate font-display text-xs sm:text-sm font-bold text-white">
                {clueHeadline}
              </div>
            </div>

            {/* Bottom-Right: Utility Actions + Primary Search / Unlock Button */}
            <div className="flex shrink-0 items-end gap-2">
              <div className="pointer-events-auto flex flex-nowrap items-center gap-1.5">
                <button
                  onClick={() => {
                    soundEngine.playTap();
                    stopCameraStream();
                    onSwitchToClassic3D();
                  }}
                  className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/14 bg-[#0B0D16]/90 px-2.5 text-[11px] font-semibold text-[#CBD2E6] hover:text-white whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FFD066]" />
                  <span className="hidden sm:inline">3D Sweep</span>
                </button>

                {cameraState === 'live' ? (
                  <button
                    onClick={() => {
                      soundEngine.playTap();
                      const next = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(next);
                      void startCamera(next);
                    }}
                    aria-label="Switch front or rear camera"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-[#60A5FA]"
                  >
                    <FlipHorizontal2 className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => void startCamera(facingMode)}
                    aria-label="Enable live camera"
                    className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[#3B82F6]/60 bg-[#0B0D16]/90 px-2.5 text-xs font-semibold text-[#60A5FA]"
                  >
                    <Camera className="h-4 w-4" />
                    <span className="hidden sm:inline">Camera</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    soundEngine.playTap();
                    stopCameraStream();
                    onExit();
                  }}
                  aria-label="Exit Real Hunt"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Primary Search / Open Button */}
              <button
                type="button"
                disabled={isPaused || boxUnlocked}
                onClick={handleManualSearchAction}
                className={`pointer-events-auto flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 flex-col items-center justify-center rounded-full border-2 font-display transition-all active:scale-95 ${
                  aimedTarget?.role === 'chest_ready'
                    ? 'border-[#FFD066] bg-[#F5B942] text-[#08090F] shadow-[0_0_26px_rgba(245,185,66,0.55)]'
                    : aimedTarget?.role === 'key'
                    ? 'border-[#C4B5FD] bg-[#8B5CF6] text-white shadow-[0_0_26px_rgba(139,92,246,0.55)]'
                    : 'border-white/25 bg-[#0B0D16]/88 text-[#CBD2E6]'
                }`}
              >
                {activePhase === 'chest' ? (
                  <PackageOpen className="h-6 w-6" />
                ) : (
                  <Search className="h-6 w-6" />
                )}
                <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wide">
                  {aimedTarget?.role === 'chest_ready'
                    ? 'Unlock'
                    : aimedTarget?.role === 'key'
                    ? 'Open'
                    : 'Scan'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Pause Modal */}
      {isPaused && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#08090F]/84 p-4 px-safe">
          <div className="w-full max-w-md sm:max-w-lg rounded-3xl border border-white/12 bg-[#121521] p-5 sm:p-6">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Real Hunt Paused
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#A8B0C8]">
              Keys {keysFound}/{cfg.keysNeeded} · {formattedTime} left ·{' '}
              {boxUnlocked ? 'Box opened' : 'Box still hidden'}
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  soundEngine.playTap();
                  setIsPaused(false);
                }}
                className="min-h-[46px] rounded-xl bg-[#F5B942] text-sm font-semibold text-[#08090F]"
              >
                Resume Scan
              </button>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  stopCameraStream();
                  onSwitchToClassic3D();
                }}
                className="min-h-[46px] rounded-xl border border-white/14 bg-[#1B1F30] text-sm font-semibold text-white"
              >
                Switch to 3D Sweep
              </button>
            </div>
            <button
              onClick={() => {
                stopCameraStream();
                onExit();
              }}
              className="mt-2 min-h-[44px] w-full rounded-xl text-xs sm:text-sm font-medium text-[#A8B0C8] hover:text-white"
            >
              Exit to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
