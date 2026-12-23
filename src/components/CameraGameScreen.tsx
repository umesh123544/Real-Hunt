import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  FlipHorizontal2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_CONFIGS,
  DifficultyLevel,
  GAME_IMAGES,
  GameMode,
  GameSettings,
  MatchResult,
  TREASURE_META,
  TreasureCollectionCounts,
  TreasureKind,
} from '../types/game';
import {
  ActiveTreasureSpawn,
  RadarBlip,
  SceneControlCommands,
  TreasureOverlayScene,
} from '../three/TreasureOverlayScene';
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

interface CameraGameScreenProps {
  mode: GameMode;
  difficulty: DifficultyLevel;
  settings: GameSettings;
  startWithCamera: boolean;
  onToggleMute: () => void;
  onExit: () => void;
  onComplete: (result: MatchResult) => void;
}

interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  label: string;
  sublabel: string;
  color: string;
}

function generateTreasureSpawns(count: number): ActiveTreasureSpawn[] {
  const spawns: ActiveTreasureSpawn[] = [];
  // Weighted mix: coins (most common), keys, diamonds, chests (rare)
  const pool: TreasureKind[] = [];
  const chestCount = Math.max(1, Math.round(count * 0.14));
  const diamondCount = Math.max(2, Math.round(count * 0.2));
  const keyCount = Math.max(2, Math.round(count * 0.18));
  const coinCount = Math.max(3, count - chestCount - diamondCount - keyCount);

  for (let i = 0; i < coinCount; i++) pool.push(TreasureKind.Coin);
  for (let i = 0; i < keyCount; i++) pool.push(TreasureKind.Key);
  for (let i = 0; i < diamondCount; i++) pool.push(TreasureKind.Diamond);
  for (let i = 0; i < chestCount; i++) pool.push(TreasureKind.Chest);

  // Shuffle order
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  for (let i = 0; i < pool.length; i++) {
    // First 3 treasures always start inside the immediate front field of view
    let azimuth: number;
    if (i === 0) azimuth = 0;
    else if (i === 1) azimuth = -0.45;
    else if (i === 2) azimuth = 0.45;
    else azimuth = ((i - 2) / Math.max(1, pool.length - 2)) * Math.PI * 1.75 - Math.PI * 0.875 + (Math.random() - 0.5) * 0.22;

    const elevation =
      i === 0 ? 0.1 : (Math.random() - 0.5) * 1.45;
    const distance =
      i < 3 ? 3.8 + i * 0.35 : 3.5 + Math.random() * 2.8;

    spawns.push({
      id: `t_${i}_${Date.now().toString(36)}`,
      kind: pool[i],
      azimuth,
      elevation,
      distance,
    });
  }

  return spawns;
}

export const CameraGameScreen: React.FC<CameraGameScreenProps> = ({
  mode,
  difficulty,
  settings,
  startWithCamera,
  onToggleMute,
  onExit,
  onComplete,
}) => {
  const config = DIFFICULTY_CONFIGS[difficulty];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [cameraState, setCameraState] = useState<
    'requesting' | 'live' | 'preview'
  >(startWithCamera ? 'requesting' : 'preview');
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [useGyro, setUseGyro] = useState(false);

  const [spawns, setSpawns] = useState<ActiveTreasureSpawn[]>(() =>
    generateTreasureSpawns(config.treasureCount)
  );
  const [timeLeft, setTimeLeft] = useState(config.durationSec);
  const [isPaused, setIsPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [coinsEarned, setCoinsEarned] = useState(0);
  const [foundCount, setFoundCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [counts, setCounts] = useState<TreasureCollectionCounts>({
    coin: 0,
    diamond: 0,
    key: 0,
    chest: 0,
  });
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [radarBlips, setRadarBlips] = useState<RadarBlip[]>([]);
  const [centerTarget, setCenterTarget] = useState<CenterTargetInfo | null>(null);
  const movementRef = useRef<MovementVector>({ x: 0, y: 0 });
  const commandRef = useRef<SceneControlCommands>({});
  const lastCollectTimeRef = useRef<number>(0);
  const popupIdRef = useRef<number>(1);
  const finishedRef = useRef<boolean>(false);

  // Latest stats refs for timer completion closure
  const statsRef = useRef({
    score: 0,
    coinsEarned: 0,
    foundCount: 0,
    bestCombo: 0,
    counts: { coin: 0, diamond: 0, key: 0, chest: 0 },
    timeLeft: config.durationSec,
    usedLiveCamera: false,
  });
  statsRef.current.score = score;
  statsRef.current.coinsEarned = coinsEarned;
  statsRef.current.foundCount = foundCount;
  statsRef.current.bestCombo = bestCombo;
  statsRef.current.counts = counts;
  statsRef.current.timeLeft = timeLeft;
  statsRef.current.usedLiveCamera = cameraState === 'live';

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (desiredFacing: 'environment' | 'user') => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('preview');
        setCameraNotice('Camera API unavailable. Playing in Studio Preview Mode.');
        return;
      }

      stopCameraStream();
      setCameraState('requesting');
      setCameraNotice(null);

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
      } catch (err) {
        const errorName = err instanceof Error ? err.name : '';
        setCameraState('preview');
        if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
          setCameraNotice(
            'Camera permission denied. Playing in Studio Preview Mode — you can still hunt all 3D treasures.'
          );
        } else if (errorName === 'NotFoundError') {
          setCameraNotice(
            'No camera detected on this device. Playing in Studio Preview Mode.'
          );
        } else {
          setCameraNotice(
            'Live camera could not start. Playing in Studio Preview Mode.'
          );
        }
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    void requestLandscapeFullscreen();
    if (startWithCamera) {
      void startCamera(facingMode);
    }
    return () => {
      stopCameraStream();
    };
    // Only run camera init on mount or facingMode toggle explicitly triggered
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFlipCamera = () => {
    soundEngine.playTap();
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    void startCamera(nextFacing);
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
        const permission = await devOrient.requestPermission();
        if (permission !== 'granted') {
          setCameraNotice('Motion sensor permission declined. Drag screen to look around.');
          return;
        }
      } catch {
        return;
      }
    }
    setUseGyro(true);
  };

  const finishRound = useCallback(
    (remainingTime: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      stopCameraStream();

      const snap = statsRef.current;
      const clearedAll = snap.foundCount >= config.treasureCount;
      const timeBonus = clearedAll ? remainingTime * 15 : 0;
      const finalScore = Math.round(snap.score + timeBonus);

      if (clearedAll || snap.foundCount >= Math.ceil(config.treasureCount * 0.6)) {
        soundEngine.playVictory();
      } else {
        soundEngine.playRoundEnd();
      }

      onComplete({
        id: `match_${Date.now().toString(36)}`,
        mode,
        difficulty,
        score: finalScore,
        coinsEarned: snap.coinsEarned + (clearedAll ? 120 : 0),
        treasuresFound: snap.foundCount,
        totalTreasures: config.treasureCount,
        bestCombo: snap.bestCombo,
        timeRemaining: remainingTime,
        durationSec: config.durationSec,
        counts: { ...snap.counts },
        usedLiveCamera: snap.usedLiveCamera,
        playedAt: new Date().toISOString(),
      });
    },
    [config.durationSec, config.treasureCount, difficulty, mode, onComplete, stopCameraStream]
  );

  // Countdown timer
  useEffect(() => {
    if (isPaused || finishedRef.current) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          window.setTimeout(() => finishRound(0), 100);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPaused, finishRound]);

  const handleCollectTreasure = useCallback(
    (treasure: ActiveTreasureSpawn, screenX: number, screenY: number) => {
      if (isPaused || finishedRef.current) return;

      const meta = TREASURE_META[treasure.kind];
      const now = performance.now();
      const isChain = now - lastCollectTimeRef.current < 3200;
      lastCollectTimeRef.current = now;

      const nextCombo = isChain ? combo + 1 : 1;
      const comboMult = 1 + Math.min(nextCombo - 1, 5) * 0.2;
      const gainedPoints = Math.round(
        meta.points * config.scoreMultiplier * comboMult
      );
      const gainedCoins = meta.coins;

      soundEngine.playCollect(treasure.kind, nextCombo);
      if (settings.vibrationEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(treasure.kind === TreasureKind.Chest ? [40, 30, 55] : 30);
      }

      setCombo(nextCombo);
      setBestCombo((prev) => Math.max(prev, nextCombo));
      setScore((prev) => prev + gainedPoints);
      setCoinsEarned((prev) => prev + gainedCoins);
      setCounts((prev) => ({
        ...prev,
        [treasure.kind]: prev[treasure.kind] + 1,
      }));
      setFoundCount((prev) => {
        const nextFound = prev + 1;
        if (nextFound >= config.treasureCount) {
          window.setTimeout(() => finishRound(statsRef.current.timeLeft), 650);
        }
        return nextFound;
      });

      setSpawns((prev) => prev.filter((item) => item.id !== treasure.id));

      const pid = popupIdRef.current++;
      setPopups((prev) => [
        ...prev.slice(-4),
        {
          id: pid,
          x: screenX,
          y: screenY,
          label: `+${gainedPoints}`,
          sublabel:
            nextCombo > 1 ? `${meta.label} · ${nextCombo}x combo` : meta.label,
          color: meta.accent,
        },
      ]);
      window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== pid));
      }, 900);
    },
    [combo, config.scoreMultiplier, config.treasureCount, finishRound, isPaused, settings.vibrationEnabled]
  );

  // Off-screen directional hint arrows
  const offLeft = radarBlips.some((b) => !b.inView && b.relAngleDeg < -18);
  const offRight = radarBlips.some((b) => !b.inView && b.relAngleDeg > 18);
  const remaining = Math.max(0, config.treasureCount - foundCount);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${minutes}:${String(seconds).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none">
      {/* Background Video (Live Camera) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          cameraState === 'live' ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
      />

      {/* Fallback Studio Preview Backdrop (always visible when camera isn't live) */}
      {cameraState !== 'live' && (
        <div className="absolute inset-0">
          <img
            src={GAME_IMAGES.hero}
            alt="Twilight studio arena backdrop"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#08090F]/80 via-[#0C0F1C]/50 to-[#08090F]/90" />
        </div>
      )}

      {/* Subtle framing vignette for outdoor legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#08090F]/65 via-transparent to-[#08090F]/70" />

      {/* Isolated Three.js 3D Treasure Overlay */}
      {!webglError ? (
        <TreasureOverlayScene
          treasures={spawns}
          reducedEffects={settings.reducedEffects}
          onCollectTreasure={handleCollectTreasure}
          onRadarUpdate={setRadarBlips}
          onContextError={setWebglError}
          useGyro={useGyro}
          movementInputRef={movementRef}
          controlCommandRef={commandRef}
          onCenterTargetChange={setCenterTarget}
        />
      ) : (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-[#121521] p-6 text-center">
            <p className="font-display text-lg font-bold text-white">3D View Unavailable</p>
            <p className="mt-2 text-sm text-[#A8B0C8]">{webglError}</p>
            <button
              onClick={onExit}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#F5B942] font-semibold text-[#08090F]"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      )}

      {/* Floating Collection Popups & Rings */}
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

      {/* Low-Occlusion Perimeter HUD (NO backdrop-filter over active WebGL) */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-4 pt-safe pb-safe px-safe">
        {/* Top Row: Score · Timer · Controls */}
        <div className="flex items-start justify-between gap-2">
          <div className="pointer-events-auto rounded-2xl border border-white/12 bg-[#0B0D16]/88 px-3.5 py-1.5 sm:py-2">
            <div className="text-[11px] font-medium text-[#A8B0C8]">
              Score{combo > 1 ? ` · ${combo}x combo` : ''}
            </div>
            <div className="font-display text-xl sm:text-2xl font-bold leading-tight text-[#FFD066] tabular-nums">
              {score.toLocaleString()}
            </div>
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/88 px-4 py-1.5 sm:py-2 text-center">
            <div className="text-[11px] font-medium text-[#A8B0C8]">Time</div>
            <div
              className={`font-mono text-lg sm:text-xl font-bold leading-tight tabular-nums ${
                timeLeft <= 15 ? 'text-[#F87171]' : 'text-white'
              }`}
            >
              {formattedTime}
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <LandscapeFullscreenButton className="!h-10 !w-10 sm:!h-11 sm:!w-11 !bg-[#0B0D16]/88" />
            <button
              onClick={onToggleMute}
              aria-label={settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/88 text-white active:scale-95"
            >
              {settings.sfxEnabled ? (
                <Volume2 className="h-5 w-5 text-[#60A5FA]" />
              ) : (
                <VolumeX className="h-5 w-5 text-[#9CA3AF]" />
              )}
            </button>
            <button
              onClick={() => {
                soundEngine.playTap();
                setIsPaused((prev) => !prev);
              }}
              aria-label={isPaused ? 'Resume game' : 'Pause game'}
              className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/88 text-white active:scale-95"
            >
              {isPaused ? (
                <Play className="h-5 w-5 text-[#FFD066]" />
              ) : (
                <Pause className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Center Off-Screen Directional Indicators & Target-Locking Reticle */}
        <div className="relative flex items-center justify-between px-1">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-full border border-[#60A5FA]/50 bg-[#0B0D16]/85 text-[#60A5FA] transition-opacity ${
              offLeft ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          >
            <ChevronLeft className="h-6 w-6" />
          </div>

          <div className="flex flex-col items-center gap-1.5" aria-hidden="true">
            <div
              className={`flex items-center justify-center rounded-full border-2 transition-all duration-150 ${
                centerTarget
                  ? 'h-10 w-10 border-[#FFD066] shadow-[0_0_16px_rgba(245,185,66,0.55)]'
                  : 'h-6 w-6 border-white/30'
              }`}
            >
              <div
                className={`rounded-full transition-all ${
                  centerTarget ? 'h-2 w-2 bg-[#FFD066]' : 'h-1 w-1 bg-white/50'
                }`}
              />
            </div>
            {centerTarget && (
              <div className="rounded-lg bg-[#0B0D16]/90 border border-[#FFD066]/45 px-2 py-0.5 text-[10px] font-semibold text-[#FFD066] whitespace-nowrap">
                {TREASURE_META[centerTarget.kind].label} · {centerTarget.distance.toFixed(1)}m
              </div>
            )}
          </div>

          <div
            className={`flex h-10 w-10 items-center justify-center rounded-full border border-[#60A5FA]/50 bg-[#0B0D16]/85 text-[#60A5FA] transition-opacity ${
              offRight ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          >
            <ChevronRight className="h-6 w-6" />
          </div>
        </div>

        {/* Bottom Landscape Controls: Left Joystick + Radar · Right Grab & Utility Dock */}
        <div className="flex flex-col gap-2">
          {cameraNotice && (
            <div className="mx-auto max-w-md rounded-xl border border-[#F5B942]/35 bg-[#0B0D16]/92 px-3.5 py-1.5 text-center text-[11px] text-[#F4F5F8]">
              {cameraNotice}
            </div>
          )}

          <div className="flex items-end justify-between gap-2">
            {/* Left Thumb Zone: Virtual Movement Joystick + Compact Radar */}
            <div className="flex shrink-0 items-end gap-2">
              <MovementJoystick movementRef={movementRef} disabled={isPaused} />
              <div className="flex shrink-0 flex-col items-center gap-1.5">
                <LiveRadar blips={radarBlips} />
                <div className="rounded-xl border border-white/12 bg-[#0B0D16]/88 px-2.5 py-1 text-center">
                  <div className="font-display text-sm font-bold leading-none text-white tabular-nums">
                    {remaining} <span className="text-[10px] font-normal text-[#A8B0C8]">left</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Subtle Desktop / Hint Label */}
            <div className="hidden lg:block pb-2 text-center text-xs font-medium text-white/75 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              WASD / Joystick to move · Drag to look · Tap or Space to grab
            </div>

            {/* Right Thumb Zone: Utility Row + Primary Grab Button */}
            <div className="flex shrink-0 items-end gap-2">
              <div className="pointer-events-auto flex flex-nowrap items-center gap-1.5">
                <RecenterButton onPress={() => commandRef.current.recenter?.()} />
                <button
                  onClick={() => void handleToggleGyro()}
                  aria-label="Toggle motion look"
                  className={`flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold whitespace-nowrap active:scale-95 ${
                    useGyro
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/25 text-white'
                      : 'border-white/12 bg-[#0B0D16]/88 text-[#D1D5DB]'
                  }`}
                >
                  <Compass className="h-4 w-4" />
                  <span className="hidden sm:inline">{useGyro ? 'Motion On' : 'Motion'}</span>
                </button>

                {cameraState === 'live' ? (
                  <button
                    onClick={handleFlipCamera}
                    aria-label="Switch front or rear camera"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/88 text-white active:scale-95"
                  >
                    <FlipHorizontal2 className="h-4 w-4 text-[#60A5FA]" />
                  </button>
                ) : (
                  <button
                    onClick={() => void startCamera(facingMode)}
                    aria-label="Try enabling live camera"
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-[#3B82F6]/60 bg-[#0B0D16]/88 px-2.5 text-xs font-semibold text-[#60A5FA] whitespace-nowrap active:scale-95"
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
                  aria-label="Exit hunt"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/88 text-white active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <CenterCollectButton
                target={centerTarget}
                disabled={isPaused}
                onPress={() => commandRef.current.collectCenter?.()}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pause Modal (compact landscape-friendly layout) */}
      {isPaused && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#08090F]/82 p-4 px-safe">
          <div className="w-full max-w-md sm:max-w-lg rounded-3xl border border-white/12 bg-[#121521] p-5 sm:p-6">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">Hunt Paused</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#A8B0C8]">
              {foundCount} of {config.treasureCount} treasures collected · {formattedTime} remaining
            </p>
            <div className="mt-4 sm:mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  soundEngine.playTap();
                  setIsPaused(false);
                }}
                className="min-h-[46px] w-full rounded-xl bg-[#F5B942] text-sm font-semibold text-[#08090F] active:scale-[0.98]"
              >
                Resume Hunt
              </button>
              <button
                onClick={() => finishRound(timeLeft)}
                className="min-h-[46px] w-full rounded-xl border border-white/14 bg-[#1B1F30] text-sm font-semibold text-white active:scale-[0.98]"
              >
                Finish Early &amp; Score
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
