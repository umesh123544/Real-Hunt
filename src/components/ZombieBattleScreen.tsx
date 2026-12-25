import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Coins,
  Crosshair,
  Hand,
  Heart,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Skull,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameSettings, PlayerProfile } from '../types/game';
import { PVP_WEAPONS, PvpWeaponId } from '../lib/pvpWeapons';
import {
  getAttachedScopes,
  getEquippedWeapon,
  getUnlockedWeapons,
  getWeaponScopeMaxZoom,
  hasScopeAttached,
} from '../lib/storage';
import { soundEngine } from '../lib/audio';
import {
  BloodBurst,
  BloodSplatterLayer,
  BulletTracersLayer,
  SelfBloodOverlay,
  ShellEject,
  TracerBurst,
  WeaponArmoryModal,
} from './PvpCombatVfx';
import { SideZoomSlider, SniperScopeOverlay } from './PvpScopeOverlay';
import { FirstPersonGunHand } from './FirstPersonGunHand';
import { MatchOutcomeBanner, MatchOutcomeOverlay } from './MatchOutcomeBanner';
import { LandscapeFullscreenButton } from './LandscapeGuard';

interface ZombieBattleScreenProps {
  profile: PlayerProfile;
  settings: GameSettings;
  onBuyWeapon: (weaponId: PvpWeaponId) => boolean;
  onBuyScope: (weaponId: PvpWeaponId) => boolean;
  onEquipWeapon: (weaponId: PvpWeaponId) => void;
  onAwardMatchCoins: (coins: number, won: boolean) => void;
  onToggleMute: () => void;
  onToggleShowGunHand: () => void;
  onExit: () => void;
}

type ZombieKind = 'walker' | 'runner' | 'brute';

interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  xPct: number; // world x (15..85)
  yBasePct: number; // ground horizon line (48..66)
  z: number; // depth 0.04 (far) -> 1.0 (melee range)
  speed: number; // z units per second
  hp: number;
  maxHp: number;
  attackDmg: number;
  attackCooldownMs: number;
  lastAttackMs: number;
  swayPhase: number;
  swayAmp: number;
  hitFlashUntil: number;
  dying: boolean;
  dyingAt: number;
  coinReward: number;
}

interface FloatingPop {
  id: number;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
}

interface WavePlan {
  wave: number;
  label: string;
  queue: ZombieKind[];
  spawnIntervalMs: number;
  maxAlive: number;
}

const WAVE_PLANS: WavePlan[] = [
  {
    wave: 1,
    label: 'Wave 1 · Outbreak',
    queue: ['walker', 'walker', 'walker', 'walker', 'walker'],
    spawnIntervalMs: 2100,
    maxAlive: 3,
  },
  {
    wave: 2,
    label: 'Wave 2 · Runners',
    queue: ['walker', 'runner', 'walker', 'runner', 'walker', 'runner', 'walker'],
    spawnIntervalMs: 1750,
    maxAlive: 4,
  },
  {
    wave: 3,
    label: 'Wave 3 · Brute Horde',
    queue: ['runner', 'walker', 'brute', 'walker', 'runner', 'walker', 'runner', 'walker', 'brute'],
    spawnIntervalMs: 1650,
    maxAlive: 4,
  },
];

const PLAYER_MAX_HP = 100;
const CAMERA_MAX_ZOOM = 4;
const AUTO_HOLD_DELAY_MS = 145;
const TAP_MOVE_THRESHOLD_PX = 14;
const TAP_MAX_DURATION_MS = 380;
const WIN_COINS_BONUS = 220;
const LOSE_COINS_BONUS = 60;

function makeZombie(id: number, kind: ZombieKind, wave: number): ZombieEntity {
  const waveScale = 1 + (wave - 1) * 0.14;
  const maxHp =
    kind === 'brute'
      ? Math.round(145 * waveScale)
      : kind === 'runner'
      ? Math.round(48 * waveScale)
      : Math.round(68 * waveScale);
  return {
    id,
    kind,
    xPct: 18 + Math.random() * 64,
    yBasePct: kind === 'brute' ? 56 : kind === 'runner' ? 58 + Math.random() * 6 : 55 + Math.random() * 8,
    z: 0.05 + Math.random() * 0.08,
    speed:
      kind === 'runner'
        ? 0.11 + Math.random() * 0.025
        : kind === 'brute'
        ? 0.055 + Math.random() * 0.012
        : 0.072 + Math.random() * 0.018,
    hp: maxHp,
    maxHp,
    attackDmg: kind === 'brute' ? 18 : kind === 'runner' ? 8 : 10,
    attackCooldownMs: kind === 'runner' ? 1150 : kind === 'brute' ? 1650 : 1400,
    lastAttackMs: 0,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: kind === 'runner' ? 5.5 : kind === 'brute' ? 2.2 : 3.2,
    hitFlashUntil: 0,
    dying: false,
    dyingAt: 0,
    coinReward: kind === 'brute' ? 35 : kind === 'runner' ? 15 : 10,
  };
}

function getZombieScreenBox(
  zombie: ZombieEntity,
  nowMs: number,
  vw: number,
  vh: number,
  digitalScale: number,
  panX: number,
  panY: number
) {
  const sway = Math.sin(nowMs * 0.0028 * (zombie.kind === 'runner' ? 1.8 : 1) + zombie.swayPhase) * zombie.swayAmp;
  const depthScale = 0.28 + zombie.z * 1.18;
  const baseWidth = zombie.kind === 'brute' ? 118 : zombie.kind === 'runner' ? 82 : 90;
  const baseHeight = zombie.kind === 'brute' ? 178 : zombie.kind === 'runner' ? 138 : 154;

  const rawW = baseWidth * depthScale;
  const rawH = baseHeight * depthScale;
  const rawCenterX = ((zombie.xPct + sway) / 100) * vw;
  const rawCenterY = ((zombie.yBasePct + zombie.z * 10) / 100) * vh;

  const centerX = (rawCenterX - vw / 2) * digitalScale + vw / 2 + panX;
  const centerY = (rawCenterY - vh / 2) * digitalScale + vh / 2 + panY;
  const width = rawW * digitalScale;
  const height = rawH * digitalScale;
  const left = centerX - width / 2;
  const top = centerY - height / 2;

  return {
    left,
    top,
    width,
    height,
    centerX,
    centerY,
    headCenterY: top + height * 0.21,
    headRadiusX: width * 0.28,
    headRadiusY: height * 0.17,
  };
}

function ZombieSprite({ zombie, hitFlashing }: { zombie: ZombieEntity; hitFlashing: boolean }) {
  const isBrute = zombie.kind === 'brute';
  const isRunner = zombie.kind === 'runner';
  const skinFill = isBrute ? '#566454' : isRunner ? '#7F1D1D' : '#65855A';
  const skinShade = isBrute ? '#323E30' : isRunner ? '#450A0A' : '#3C5435';
  const eyeColor = isBrute ? '#F97316' : isRunner ? '#FF2D2D' : '#A3E635';
  const coatFill = isBrute ? '#1F2937' : isRunner ? '#3B0712' : '#2E3440';
  const shirtFill = isBrute ? '#374151' : isRunner ? '#7C2D12' : '#4B5563';

  return (
    <svg
      viewBox="0 0 120 180"
      className="h-full w-full overflow-visible drop-shadow-[0_10px_22px_rgba(0,0,0,0.72)]"
      style={{
        filter: hitFlashing
          ? 'brightness(1.9) saturate(1.8) drop-shadow(0 0 16px rgba(239,68,68,0.95))'
          : undefined,
      }}
    >
      {/* Grounded contact shadow */}
      <ellipse cx="60" cy="172" rx={isBrute ? 40 : 28} ry="7" fill="rgba(0,0,0,0.5)" />

      {/* Legs */}
      <path
        d={isBrute ? 'M34 114 L26 168 L48 168 L54 118 Z' : 'M40 116 L33 168 L51 168 L57 120 Z'}
        fill="#1E242E"
        stroke="#0B0E14"
        strokeWidth="2"
      />
      <path
        d={isBrute ? 'M66 118 L72 168 L94 168 L86 114 Z' : 'M63 120 L69 168 L87 168 L80 116 Z'}
        fill="#181D26"
        stroke="#0B0E14"
        strokeWidth="2"
      />

      {/* Torso / Armored vest or torn coat */}
      <path
        d={
          isBrute
            ? 'M20 58 C24 44 96 44 100 58 L94 122 L26 122 Z'
            : 'M30 62 C34 48 86 48 90 62 L84 122 L36 122 Z'
        }
        fill={coatFill}
        stroke="#0B0E14"
        strokeWidth="2.4"
      />
      {/* Torn shirt & ribs/blood chest */}
      <path
        d={isBrute ? 'M34 62 L86 62 L82 110 L38 110 Z' : 'M42 64 L78 64 L74 108 L46 108 Z'}
        fill={shirtFill}
      />
      <path
        d={isBrute ? 'M38 72 L82 72 M40 88 L80 88' : 'M46 74 L74 78 M48 88 L72 85'}
        stroke="#7F1D1D"
        strokeWidth={isBrute ? '4' : '3'}
        strokeLinecap="round"
        opacity="0.85"
      />
      {isBrute && (
        <>
          <rect x="28" y="60" width="64" height="14" rx="4" fill="#374151" stroke="#6B7280" strokeWidth="1.5" />
          <path d="M52 60 L60 74 L68 60" stroke="#F59E0B" strokeWidth="2.5" fill="none" />
        </>
      )}

      {/* Outstretched reaching clawed arms */}
      <path
        d={
          isRunner
            ? 'M32 66 C14 78 6 98 12 114 L24 116 C22 100 28 86 40 76 Z'
            : 'M30 64 C14 72 8 88 6 106 L20 106 C22 92 28 82 38 76 Z'
        }
        fill={skinFill}
        stroke={skinShade}
        strokeWidth="2"
      />
      <path
        d={
          isRunner
            ? 'M88 66 C106 78 114 98 108 114 L96 116 C98 100 92 86 80 76 Z'
            : 'M90 64 C106 72 112 88 114 106 L100 106 C98 92 92 82 82 76 Z'
        }
        fill={skinFill}
        stroke={skinShade}
        strokeWidth="2"
      />
      {/* Bloodied claws */}
      <path d="M6 106 L3 116 M11 106 L10 118 M17 106 L18 116" stroke="#991B1B" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M103 106 L102 116 M109 106 L110 118 M114 106 L117 116" stroke="#991B1B" strokeWidth="2.5" strokeLinecap="round" />

      {/* Neck */}
      <rect x="49" y="42" width="22" height="14" rx="5" fill={skinShade} />

      {/* Head (Primary HEADSHOT target zone!) */}
      <g>
        <ellipse
          cx="60"
          cy="34"
          rx={isBrute ? 25 : 21}
          ry={isBrute ? 24 : 22}
          fill={skinFill}
          stroke={skinShade}
          strokeWidth="2.4"
        />
        {/* Brute cracked tactical helmet */}
        {isBrute && (
          <path
            d="M34 30 C34 10 86 10 86 30 L80 26 L68 29 L60 22 L49 28 L38 26 Z"
            fill="#1F2937"
            stroke="#9CA3AF"
            strokeWidth="1.6"
          />
        )}
        {/* Dark sunken eye sockets + glowing zombie eyes */}
        <ellipse cx="51" cy="31" rx="6.2" ry="4.8" fill="#0B0E14" />
        <ellipse cx="69" cy="31" rx="6.2" ry="4.8" fill="#0B0E14" />
        <circle
          cx="51"
          cy="31"
          r={isRunner ? 3.2 : 2.6}
          fill={eyeColor}
          style={{ filter: `drop-shadow(0 0 6px ${eyeColor})` }}
        />
        <circle
          cx="69"
          cy="31"
          r={isRunner ? 3.2 : 2.6}
          fill={eyeColor}
          style={{ filter: `drop-shadow(0 0 6px ${eyeColor})` }}
        />
        {/* Nose cavity */}
        <path d="M58 37 L60 41 L62 37 Z" fill="#1F2937" />
        {/* Snarling jagged bloody mouth */}
        <path
          d={
            isRunner
              ? 'M47 45 C52 42 68 42 73 45 C72 54 48 54 47 45 Z'
              : 'M49 46 C54 44 66 44 71 46 C70 52 50 52 49 46 Z'
          }
          fill="#2B0404"
          stroke="#7F1D1D"
          strokeWidth="1.4"
        />
        <path d="M52 45 L53 48 M57 45 L58 49 M63 45 L62 49 M68 45 L67 48" stroke="#E5E7EB" strokeWidth="1.6" />
        <path d="M55 51 L54 57 M65 52 L67 59" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function ZombieBattleScreen({
  profile,
  settings,
  onBuyWeapon,
  onBuyScope,
  onEquipWeapon,
  onAwardMatchCoins,
  onToggleMute,
  onToggleShowGunHand,
  onExit,
}: ZombieBattleScreenProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facing, setFacing] = useState<'environment' | 'user'>(settings.preferredFacing);
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');

  // Run / wave / combat state
  const [runPhase, setRunPhase] = useState<'playing' | 'outcome' | 'results'>('playing');
  const [runWon, setRunWon] = useState(false);
  const [waveIndex, setWaveIndex] = useState(0);
  const [waveBanner, setWaveBanner] = useState<string | null>(WAVE_PLANS[0].label);
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [kills, setKills] = useState(0);
  const [headshots, setHeadshots] = useState(0);
  const [killCoins, setKillCoins] = useState(0);
  const [zombiesRemainingInWave, setZombiesRemainingInWave] = useState(WAVE_PLANS[0].queue.length);
  const [zombies, setZombies] = useState<ZombieEntity[]>([]);
  const [armoryOpen, setArmoryOpen] = useState(false);

  // Weapon & aiming state
  const unlockedWeapons = useMemo(() => getUnlockedWeapons(profile), [profile]);
  const attachedScopes = useMemo(() => getAttachedScopes(profile), [profile]);
  const equippedWeaponId = getEquippedWeapon(profile);
  const [selectedWeapon, setSelectedWeapon] = useState<PvpWeaponId>(equippedWeaponId);
  const activeWeapon = PVP_WEAPONS[selectedWeapon];
  const weaponHasScope = hasScopeAttached(profile, selectedWeapon);
  const weaponScopeMaxZoom = getWeaponScopeMaxZoom(profile, selectedWeapon);

  const [ammo, setAmmo] = useState(activeWeapon.magSize);
  const [reloading, setReloading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [firingFlash, setFiringFlash] = useState(false);
  const [fireCount, setFireCount] = useState(0);
  const [hitmarker, setHitmarker] = useState<'none' | 'normal' | 'crit'>('none');
  const [headshotBanner, setHeadshotBanner] = useState(false);
  const [selfHitFlash, setSelfHitFlash] = useState(0);
  const [shake, setShake] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);

  const [bloodBursts, setBloodBursts] = useState<BloodBurst[]>([]);
  const [tracers, setTracers] = useState<TracerBurst[]>([]);
  const [shells, setShells] = useState<ShellEject[]>([]);
  const [pops, setPops] = useState<FloatingPop[]>([]);

  // Aim + zoom state
  const [aimPos, setAimPos] = useState({ xPct: 50, yPct: 48 });
  const aimPosRef = useRef(aimPos);
  aimPosRef.current = aimPos;

  const [zoom, setZoom] = useState(1);
  const [digitalScale, setDigitalScale] = useState(1);
  const [scopeActive, setScopeActive] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isZoomDragging, setIsZoomDragging] = useState(false);

  const zoomRef = useRef(1);
  const scopeActiveRef = useRef(false);
  const panRef = useRef({ x: 0, y: 0 });

  // Live mutable game refs so rAF loop stays silky fast without stale closures
  const zombiesRef = useRef<ZombieEntity[]>([]);
  const spawnQueueRef = useRef<ZombieKind[]>([...WAVE_PLANS[0].queue]);
  const waveIndexRef = useRef(0);
  const playerHpRef = useRef(PLAYER_MAX_HP);
  const nextZombieIdRef = useRef(1);
  const lastSpawnMsRef = useRef(0);
  const nextWaveAtRef = useRef<number | null>(null);
  const runPhaseRef = useRef<'playing' | 'outcome' | 'results'>('playing');
  const armoryOpenRef = useRef(false);
  const coinsAwardedRef = useRef(false);
  const killCoinsRef = useRef(0);
  const vfxIdRef = useRef(1);

  const ammoRef = useRef(activeWeapon.magSize);
  const reloadingRef = useRef(false);
  const reloadTimerRef = useRef<number | null>(null);
  const lastFireMsRef = useRef(0);
  const selectedWeaponRef = useRef<PvpWeaponId>(selectedWeapon);
  const autoFiringRef = useRef(false);
  const autoFireTimerRef = useRef<number | null>(null);
  const holdFireTimerRef = useRef<number | null>(null);
  const handleFireRef = useRef<() => void>(() => {});
  const gestureRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startTime: number;
    moved: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    moved: false,
  });

  useEffect(() => {
    runPhaseRef.current = runPhase;
  }, [runPhase]);

  useEffect(() => {
    armoryOpenRef.current = armoryOpen;
  }, [armoryOpen]);

  useEffect(() => {
    selectedWeaponRef.current = selectedWeapon;
  }, [selectedWeapon]);

  useEffect(() => {
    setSelectedWeapon(equippedWeaponId);
  }, [equippedWeaponId]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (mode: 'environment' | 'user') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError('Camera access is required for Zombie Battle and is unavailable on this browser.');
      return;
    }
    stopCamera();
    setCameraState('starting');
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setCameraState('error');
          setCameraError('Camera stopped. Re-enable camera to continue Zombie Battle.');
        };
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('live');
    } catch {
      setCameraState('error');
      setCameraError('Please allow camera permission to fight zombies on your live camera feed.');
    }
  }, [stopCamera]);

  useEffect(() => {
    void startCamera(facing);
    return () => {
      stopCamera();
      if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current);
      if (autoFireTimerRef.current !== null) window.clearInterval(autoFireTimerRef.current);
      if (holdFireTimerRef.current !== null) window.clearTimeout(holdFireTimerRef.current);
    };
  }, [facing, startCamera, stopCamera]);

  const stopAutoFire = useCallback(() => {
    autoFiringRef.current = false;
    if (holdFireTimerRef.current !== null) {
      window.clearTimeout(holdFireTimerRef.current);
      holdFireTimerRef.current = null;
    }
    if (autoFireTimerRef.current !== null) {
      window.clearInterval(autoFireTimerRef.current);
      autoFireTimerRef.current = null;
    }
  }, []);

  const clearReloadTimer = useCallback(() => {
    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
  }, []);

  const clampAndSetPan = useCallback((nextX: number, nextY: number, scaleOverride?: number) => {
    const sc = scaleOverride ?? digitalScale;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxX = Math.max(0, ((sc - 1) * vw) / 2);
    const maxY = Math.max(0, ((sc - 1) * vh) / 2);
    const clamped = {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
    panRef.current = clamped;
    setPan(clamped);
  }, [digitalScale]);

  const applyCameraZoom = useCallback((nextRaw: number, maxAllowed: number) => {
    const nextZoom = Math.max(1, Math.min(maxAllowed, Number(nextRaw.toFixed(2))));
    zoomRef.current = nextZoom;
    setZoom(nextZoom);

    const track = streamRef.current?.getVideoTracks()[0];
    let hwApplied = false;
    if (track) {
      try {
        const caps = track.getCapabilities?.() as MediaTrackCapabilities & {
          zoom?: { min: number; max: number };
        };
        if (caps?.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
          const hwTarget = Math.min(caps.zoom.max, Math.max(caps.zoom.min ?? 1, nextZoom));
          void track.applyConstraints({
            advanced: [{ zoom: hwTarget } as MediaTrackConstraintSet],
          }).catch(() => {});
          const dScale = nextZoom > hwTarget ? nextZoom / hwTarget : 1;
          setDigitalScale(dScale);
          if (dScale <= 1.02) {
            panRef.current = { x: 0, y: 0 };
            setPan({ x: 0, y: 0 });
          } else {
            clampAndSetPan(panRef.current.x, panRef.current.y, dScale);
          }
          hwApplied = true;
        }
      } catch {
        // fallback to CSS digital zoom
      }
    }
    if (!hwApplied) {
      setDigitalScale(nextZoom);
      if (nextZoom <= 1.02) {
        panRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
      } else {
        clampAndSetPan(panRef.current.x, panRef.current.y, nextZoom);
      }
    }
  }, [clampAndSetPan]);

  const updateAim = useCallback((next: { xPct: number; yPct: number }) => {
    const clamped = {
      xPct: Math.max(6, Math.min(94, next.xPct)),
      yPct: Math.max(14, Math.min(86, next.yPct)),
    };
    aimPosRef.current = clamped;
    setAimPos(clamped);
  }, []);

  const pushPop = useCallback((text: string, color: string, xPct: number, yPct: number) => {
    const id = vfxIdRef.current++;
    setPops((prev) => [...prev.slice(-7), { id, text, color, xPct, yPct }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 780);
  }, []);

  const spawnBloodBurst = useCallback(
    (xPct: number, yPct: number, crit: boolean, weaponId: PvpWeaponId) => {
      const id = vfxIdRef.current++;
      const burst: BloodBurst = {
        id,
        xPct,
        yPct,
        crit,
        scale: crit ? 1.16 : 0.92 + Math.random() * 0.2,
        rotation: Math.random() * 360,
        weaponId,
      };
      setBloodBursts((prev) => [...prev.slice(-8), burst]);
      const lifeMs = weaponId === 'sniper' || weaponId === 'm24' || weaponId === 'shotgun' ? 1900 : 1200;
      window.setTimeout(() => {
        setBloodBursts((prev) => prev.filter((b) => b.id !== id));
      }, lifeMs);
    },
    []
  );

  const spawnShotPulse = useCallback((weapon: PvpWeaponId) => {
    const w = PVP_WEAPONS[weapon];
    const id = vfxIdRef.current++;
    const angles =
      w.id === 'shotgun'
        ? [-16, -9, -3, 3, 9, 16]
        : [(Math.random() - 0.5) * 4];
    setTracers((prev) => [
      ...prev.slice(-4),
      { id, angles, color: w.tracerColor, glow: w.tracerGlow, widthPx: w.tracerWidthPx },
    ]);
    const shellId = vfxIdRef.current++;
    setShells((prev) => [
      ...prev.slice(-4),
      { id: shellId, color: w.shellColor, isShotgun: w.id === 'shotgun' },
    ]);
    window.setTimeout(() => {
      setTracers((prev) => prev.filter((t) => t.id !== id));
    }, 150);
    window.setTimeout(() => {
      setShells((prev) => prev.filter((s) => s.id !== shellId));
    }, 450);
  }, []);

  const triggerShake = useCallback(() => {
    setShake(true);
    window.setTimeout(() => setShake(false), 180);
  }, []);

  const triggerHeadshotBanner = useCallback(() => {
    setHeadshotBanner(true);
    window.setTimeout(() => setHeadshotBanner(false), 950);
  }, []);

  const finishRun = useCallback(
    (won: boolean) => {
      if (runPhaseRef.current !== 'playing') return;
      stopAutoFire();
      runPhaseRef.current = 'outcome';
      setRunWon(won);
      setRunPhase('outcome');
      if (!coinsAwardedRef.current) {
        coinsAwardedRef.current = true;
        const totalCoins = killCoinsRef.current + (won ? WIN_COINS_BONUS : LOSE_COINS_BONUS);
        onAwardMatchCoins(totalCoins, won);
      }
    },
    [onAwardMatchCoins, stopAutoFire]
  );

  // Main live zombie simulation loop (paused whenever camera isn't live or shop is open)
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastStatePushMs = 0;

    const tick = (nowPerf: number) => {
      const dtSec = Math.min(0.08, Math.max(0.001, (nowPerf - lastFrameMs) / 1000));
      lastFrameMs = nowPerf;
      const nowMs = Date.now();

      if (cameraState === 'live' && runPhaseRef.current === 'playing' && !armoryOpenRef.current) {
        const plan = WAVE_PLANS[waveIndexRef.current];
        const aliveList = zombiesRef.current.filter((z) => !z.dying);

        // Spawn next zombie from wave queue
        if (
          spawnQueueRef.current.length > 0 &&
          aliveList.length < plan.maxAlive &&
          nowMs - lastSpawnMsRef.current >= plan.spawnIntervalMs
        ) {
          const kind = spawnQueueRef.current.shift()!;
          zombiesRef.current.push(makeZombie(nextZombieIdRef.current++, kind, plan.wave));
          lastSpawnMsRef.current = nowMs;
        }

        let dmgTaken = 0;
        const nextList: ZombieEntity[] = [];

        for (const z of zombiesRef.current) {
          if (z.dying) {
            if (nowMs - z.dyingAt < 380) {
              nextList.push(z);
            }
            continue;
          }
          z.z = Math.min(1, z.z + z.speed * dtSec);
          if (z.z >= 0.96 && nowMs - z.lastAttackMs >= z.attackCooldownMs) {
            z.lastAttackMs = nowMs;
            dmgTaken += z.attackDmg;
          }
          nextList.push(z);
        }
        zombiesRef.current = nextList;

        if (dmgTaken > 0) {
          const nextHp = Math.max(0, playerHpRef.current - dmgTaken);
          playerHpRef.current = nextHp;
          setPlayerHp(nextHp);
          setSelfHitFlash((n) => n + 1);
          soundEngine.playPlayerHitPain();
          triggerShake();
          if (settings.vibrationEnabled && navigator.vibrate) {
            navigator.vibrate(70);
          }
          window.setTimeout(() => setSelfHitFlash(0), 340);
          if (nextHp <= 0) {
            finishRun(false);
          }
        }

        // Check wave completion
        const remainingAlive = zombiesRef.current.filter((z) => !z.dying).length;
        const totalLeft = remainingAlive + spawnQueueRef.current.length;
        if (totalLeft === 0) {
          if (waveIndexRef.current + 1 < WAVE_PLANS.length) {
            if (nextWaveAtRef.current === null) {
              nextWaveAtRef.current = nowMs + 1700;
              const upcoming = WAVE_PLANS[waveIndexRef.current + 1];
              setWaveBanner(upcoming.label);
            } else if (nowMs >= nextWaveAtRef.current) {
              nextWaveAtRef.current = null;
              const nextIdx = waveIndexRef.current + 1;
              waveIndexRef.current = nextIdx;
              spawnQueueRef.current = [...WAVE_PLANS[nextIdx].queue];
              lastSpawnMsRef.current = nowMs - 800;
              setWaveIndex(nextIdx);
              setZombiesRemainingInWave(WAVE_PLANS[nextIdx].queue.length);
              window.setTimeout(() => setWaveBanner(null), 1600);
            }
          } else {
            finishRun(true);
          }
        }

        if (nowPerf - lastStatePushMs >= 33) {
          lastStatePushMs = nowPerf;
          setZombies(zombiesRef.current.map((z) => ({ ...z })));
          setZombiesRemainingInWave(totalLeft);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const bannerTimer = window.setTimeout(() => setWaveBanner(null), 1800);
    lastSpawnMsRef.current = Date.now() - 1200;
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(bannerTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, [cameraState, finishRun, settings.vibrationEnabled, triggerShake]);

  const triggerReload = useCallback(
    (forceWeaponId?: PvpWeaponId) => {
      const w = PVP_WEAPONS[forceWeaponId ?? selectedWeaponRef.current];
      if (reloadingRef.current || ammoRef.current >= w.magSize) return;
      reloadingRef.current = true;
      setReloading(true);
      setReloadKey((k) => k + 1);
      soundEngine.playReload(w.id, w.reloadMs);
      clearReloadTimer();
      reloadTimerRef.current = window.setTimeout(() => {
        ammoRef.current = w.magSize;
        setAmmo(w.magSize);
        reloadingRef.current = false;
        setReloading(false);
        reloadTimerRef.current = null;
      }, w.reloadMs);
    },
    [clearReloadTimer]
  );

  const handleSelectWeapon = useCallback(
    (weaponId: PvpWeaponId) => {
      if (!unlockedWeapons.includes(weaponId)) return;
      stopAutoFire();
      clearReloadTimer();
      reloadingRef.current = false;
      setReloading(false);
      setSelectedWeapon(weaponId);
      selectedWeaponRef.current = weaponId;
      const spec = PVP_WEAPONS[weaponId];
      ammoRef.current = spec.magSize;
      setAmmo(spec.magSize);
      onEquipWeapon(weaponId);
      if (!hasScopeAttached(profile, weaponId) && scopeActiveRef.current) {
        scopeActiveRef.current = false;
        setScopeActive(false);
        applyCameraZoom(1, CAMERA_MAX_ZOOM);
      }
    },
    [applyCameraZoom, clearReloadTimer, onEquipWeapon, profile, stopAutoFire, unlockedWeapons]
  );

  const handleToggleScope = useCallback(() => {
    stopAutoFire();
    if (!weaponHasScope) {
      soundEngine.playTap();
      setArmoryOpen(true);
      pushPop('ATTACH SCOPE IN SHOP', '#38BDF8', 50, 28);
      return;
    }
    const next = !scopeActiveRef.current;
    scopeActiveRef.current = next;
    setScopeActive(next);
    soundEngine.playScopeToggle(next);
    if (next) {
      updateAim({ xPct: 50, yPct: 50 });
      const defaultAds = activeWeapon.builtInScope
        ? Math.min(weaponScopeMaxZoom, 3.5)
        : Math.min(weaponScopeMaxZoom, 2.5);
      applyCameraZoom(Math.max(zoomRef.current, defaultAds), weaponScopeMaxZoom);
    } else {
      panRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
      applyCameraZoom(1, CAMERA_MAX_ZOOM);
    }
  }, [activeWeapon.builtInScope, applyCameraZoom, pushPop, stopAutoFire, updateAim, weaponHasScope, weaponScopeMaxZoom]);

  const handleFire = useCallback(() => {
    if (cameraState !== 'live' || runPhaseRef.current !== 'playing' || armoryOpenRef.current) return;
    if (reloadingRef.current) return;

    const w = PVP_WEAPONS[selectedWeaponRef.current];
    const now = Date.now();
    if (now - lastFireMsRef.current < w.fireIntervalMs) return;

    if (ammoRef.current <= 0) {
      soundEngine.playEmptyClick();
      triggerReload(w.id);
      return;
    }

    lastFireMsRef.current = now;
    const nextAmmo = ammoRef.current - 1;
    ammoRef.current = nextAmmo;
    setAmmo(nextAmmo);

    const shotX = aimPosRef.current.xPct;
    const shotY = aimPosRef.current.yPct;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pxX = (shotX / 100) * vw;
    const pxY = (shotY / 100) * vh;

    soundEngine.unlock();
    soundEngine.playGunshot(w.id, autoFiringRef.current);
    spawnShotPulse(w.id);
    setFiringFlash(true);
    setFireCount((n) => n + 1);
    if (w.shakeIntensity >= 5) triggerShake();
    window.setTimeout(() => setFiringFlash(false), Math.min(180, w.fireIntervalMs * 0.85));

    // Hit detection against closest (highest-z) alive zombie under the reticle
    const candidates = zombiesRef.current
      .filter((z) => !z.dying)
      .sort((a, b) => b.z - a.z);

    let hitTarget: ZombieEntity | null = null;
    let isCrit = false;

    for (const z of candidates) {
      const box = getZombieScreenBox(z, now, vw, vh, digitalScale, panRef.current.x, panRef.current.y);
      const tol = Math.max(20, w.aimTolerancePx * 0.65);
      const inHead =
        Math.abs(pxX - box.centerX) <= box.headRadiusX + tol * 0.7 &&
        Math.abs(pxY - box.headCenterY) <= box.headRadiusY + tol * 0.7;
      const inBody =
        pxX >= box.left - tol * 0.65 &&
        pxX <= box.left + box.width + tol * 0.65 &&
        pxY >= box.top - tol * 0.6 &&
        pxY <= box.top + box.height + tol * 0.5;
      if (inHead || inBody) {
        hitTarget = z;
        isCrit = inHead;
        break;
      }
    }

    if (hitTarget) {
      const dmg = isCrit ? Math.round(w.critDamage * 1.15) : w.damage;
      hitTarget.hp = Math.max(0, hitTarget.hp - dmg);
      hitTarget.hitFlashUntil = now + 130;

      // Audio & weapon-matched blood splatter bursts
      window.setTimeout(() => soundEngine.playBloodImpact(isCrit, w.id), 45);
      spawnBloodBurst(shotX, shotY, isCrit, w.id);

      if (w.id === 'shotgun') {
        window.setTimeout(() => {
          spawnBloodBurst(
            shotX + (Math.random() - 0.5) * 14,
            shotY + (Math.random() - 0.5) * 11,
            false,
            'pistol'
          );
        }, 28);
        window.setTimeout(() => {
          spawnBloodBurst(
            shotX + (Math.random() - 0.5) * 16,
            shotY + (Math.random() - 0.5) * 12,
            false,
            'smg'
          );
        }, 62);
      } else if (w.id === 'sniper' || w.id === 'm24') {
        window.setTimeout(() => {
          spawnBloodBurst(
            shotX + (Math.random() > 0.5 ? 6 : -6),
            shotY + (Math.random() - 0.5) * 5,
            isCrit,
            'rifle'
          );
        }, 42);
      }

      if (isCrit) {
        window.setTimeout(() => soundEngine.playHeadshotVoice(), 105);
        triggerHeadshotBanner();
        setHeadshots((h) => h + 1);
      }

      setHitmarker(isCrit ? 'crit' : 'normal');
      window.setTimeout(() => setHitmarker('none'), 210);

      if (hitTarget.hp <= 0) {
        hitTarget.dying = true;
        hitTarget.dyingAt = now;
        const reward = hitTarget.coinReward + (isCrit ? 10 : 0);
        killCoinsRef.current += reward;
        setKillCoins(killCoinsRef.current);
        setKills((k) => k + 1);
        pushPop(
          isCrit ? `HEADSHOT +${reward}` : `KILL +${reward}`,
          isCrit ? '#FFD066' : '#6EE7B7',
          shotX,
          shotY - 4
        );
      } else {
        pushPop(
          isCrit ? `-${dmg} HEAD!` : `-${dmg}`,
          isCrit ? '#FFD066' : '#F87171',
          shotX,
          shotY - 2
        );
      }

      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate(isCrit || w.id === 'sniper' || w.id === 'shotgun' ? 48 : 22);
      }
      setZombies(zombiesRef.current.map((z) => ({ ...z })));
    } else if (settings.vibrationEnabled && navigator.vibrate) {
      navigator.vibrate(10);
    }

    if (nextAmmo <= 0) {
      stopAutoFire();
      const emptyId = w.id;
      window.setTimeout(() => triggerReload(emptyId), 140);
    }
  }, [
    cameraState,
    digitalScale,
    pushPop,
    settings.vibrationEnabled,
    spawnBloodBurst,
    spawnShotPulse,
    stopAutoFire,
    triggerHeadshotBanner,
    triggerReload,
    triggerShake,
  ]);

  useEffect(() => {
    handleFireRef.current = handleFire;
  }, [handleFire]);

  const handleRestart = useCallback(() => {
    soundEngine.playTap();
    stopAutoFire();
    clearReloadTimer();
    zombiesRef.current = [];
    spawnQueueRef.current = [...WAVE_PLANS[0].queue];
    waveIndexRef.current = 0;
    playerHpRef.current = PLAYER_MAX_HP;
    nextWaveAtRef.current = null;
    coinsAwardedRef.current = false;
    killCoinsRef.current = 0;
    lastSpawnMsRef.current = Date.now() - 1200;
    reloadingRef.current = false;
    ammoRef.current = PVP_WEAPONS[selectedWeaponRef.current].magSize;

    setZombies([]);
    setWaveIndex(0);
    setWaveBanner(WAVE_PLANS[0].label);
    setPlayerHp(PLAYER_MAX_HP);
    setKills(0);
    setHeadshots(0);
    setKillCoins(0);
    setZombiesRemainingInWave(WAVE_PLANS[0].queue.length);
    setAmmo(ammoRef.current);
    setReloading(false);
    setBloodBursts([]);
    setTracers([]);
    setShells([]);
    setPops([]);
    setRunWon(false);
    runPhaseRef.current = 'playing';
    setRunPhase('playing');
    window.setTimeout(() => setWaveBanner(null), 1600);
  }, [clearReloadTimer, stopAutoFire]);

  // Full-screen drag-to-aim & tap/hold-to-fire surface
  const handleArenaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cameraState !== 'live' || runPhase !== 'playing' || armoryOpen) return;
    soundEngine.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    stopAutoFire();
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: Date.now(),
      moved: false,
    };

    const gun = PVP_WEAPONS[selectedWeaponRef.current];
    if (gun.auto) {
      holdFireTimerRef.current = window.setTimeout(() => {
        holdFireTimerRef.current = null;
        if (gestureRef.current.pointerId === null || gestureRef.current.moved) return;
        autoFiringRef.current = true;
        setHintVisible(false);
        handleFireRef.current();
        autoFireTimerRef.current = window.setInterval(() => {
          handleFireRef.current();
        }, gun.fireIntervalMs);
      }, AUTO_HOLD_DELAY_MS);
    }
  };

  const handleArenaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    const totalDist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
    if (!autoFiringRef.current && totalDist > TAP_MOVE_THRESHOLD_PX) {
      g.moved = true;
      setHintVisible(false);
      if (holdFireTimerRef.current !== null) {
        window.clearTimeout(holdFireTimerRef.current);
        holdFireTimerRef.current = null;
      }
    }
    if (g.moved || autoFiringRef.current) {
      const dx = e.clientX - g.lastX;
      const dy = e.clientY - g.lastY;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const zoomDamp = 1 / Math.min(3.2, 0.72 + zoomRef.current * 0.35);
      if (scopeActiveRef.current && digitalScale > 1.04) {
        clampAndSetPan(panRef.current.x + dx * 0.95, panRef.current.y + dy * 0.95);
      } else {
        const sens = (autoFiringRef.current ? 1.0 : 1.25) * zoomDamp;
        updateAim({
          xPct: aimPosRef.current.xPct + (dx / w) * 100 * sens,
          yPct: aimPosRef.current.yPct + (dy / h) * 100 * sens,
        });
      }
    }
    g.lastX = e.clientX;
    g.lastY = e.clientY;
  };

  const handleArenaPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    const elapsed = Date.now() - g.startTime;
    const wasSpraying = autoFiringRef.current;
    const wasTap = !wasSpraying && !g.moved && elapsed <= TAP_MAX_DURATION_MS;
    stopAutoFire();
    g.pointerId = null;
    g.moved = false;
    if (wasTap) {
      setHintVisible(false);
      handleFire();
    }
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 400;
  const nowMs = Date.now();
  const aimPxX = (aimPos.xPct / 100) * vw;
  const aimPxY = (aimPos.yPct / 100) * vh;

  let reticleLocked = false;
  let reticleHeadLocked = false;
  for (const z of zombies) {
    if (z.dying) continue;
    const box = getZombieScreenBox(z, nowMs, vw, vh, digitalScale, pan.x, pan.y);
    const tol = Math.max(20, activeWeapon.aimTolerancePx * 0.65);
    const inHead =
      Math.abs(aimPxX - box.centerX) <= box.headRadiusX + tol * 0.7 &&
      Math.abs(aimPxY - box.headCenterY) <= box.headRadiusY + tol * 0.7;
    const inBody =
      aimPxX >= box.left - tol * 0.65 &&
      aimPxX <= box.left + box.width + tol * 0.65 &&
      aimPxY >= box.top - tol * 0.6 &&
      aimPxY <= box.top + box.height + tol * 0.5;
    if (inHead) {
      reticleLocked = true;
      reticleHeadLocked = true;
      break;
    }
    if (inBody) reticleLocked = true;
  }

  const totalEarnedCoins = killCoins + (runWon ? WIN_COINS_BONUS : LOSE_COINS_BONUS);

  return (
    <div
      className={`fixed inset-0 h-dvh w-screen overflow-hidden bg-[#08090F] text-white select-none ${
        shake ? 'animate-pvp-shake' : ''
      }`}
    >
      {/* Un-keyed LIVE CAMERA VIDEO (never unmount/re-key on shots) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${digitalScale})`,
          transformOrigin: 'center center',
        }}
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover will-change-transform ${
          isZoomDragging ? '' : 'transition-transform duration-150 ease-out'
        }`}
      />

      {/* Subtle atmospheric horror contrast tint over live camera */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(8,9,15,0.08)_35%,rgba(12,4,6,0.58)_100%)]"
      />

      {/* Active gesture / shooting surface */}
      <div
        onPointerDown={handleArenaPointerDown}
        onPointerMove={handleArenaPointerMove}
        onPointerUp={handleArenaPointerUp}
        onPointerCancel={handleArenaPointerUp}
        className="absolute inset-0 z-10 touch-none"
      />

      {/* LIVE ZOMBIES RENDERED IN DEPTH ORDER */}
      {cameraState === 'live' && runPhase !== 'results' && (
        <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
          {zombies
            .slice()
            .sort((a, b) => a.z - b.z)
            .map((z) => {
              const box = getZombieScreenBox(z, nowMs, vw, vh, digitalScale, pan.x, pan.y);
              const hpRatio = Math.max(0, Math.min(1, z.hp / z.maxHp));
              const isDanger = z.z >= 0.85 && !z.dying;
              const hitFlashing = !z.dying && z.hitFlashUntil > nowMs;
              return (
                <div
                  key={z.id}
                  style={{
                    left: `${box.left}px`,
                    top: `${box.top}px`,
                    width: `${box.width}px`,
                    height: `${box.height}px`,
                    opacity: z.dying ? 0 : 1,
                    transform: z.dying ? 'translateY(28px) scale(0.85) rotate(10deg)' : undefined,
                  }}
                  className="absolute transition-[opacity,transform] duration-300"
                >
                  {/* Overhead HP bar */}
                  {!z.dying && (
                    <div className="mx-auto mb-0.5 flex w-[76%] flex-col items-center gap-0.5">
                      {z.kind === 'brute' && (
                        <span className="rounded bg-[#EF4444]/90 px-1.5 text-[8px] font-black uppercase tracking-wider text-white">
                          BRUTE
                        </span>
                      )}
                      <div className="h-1.5 w-full overflow-hidden rounded-full border border-white/25 bg-black/65">
                        <div
                          style={{ width: `${hpRatio * 100}%` }}
                          className={`h-full rounded-full transition-all duration-100 ${
                            isDanger
                              ? 'bg-[#EF4444]'
                              : z.kind === 'brute'
                              ? 'bg-[#F59E0B]'
                              : z.kind === 'runner'
                              ? 'bg-[#FB7185]'
                              : 'bg-[#84CC16]'
                          }`}
                        />
                      </div>
                    </div>
                  )}
                  <ZombieSprite zombie={z} hitFlashing={hitFlashing} />
                </div>
              );
            })}
        </div>
      )}

      {/* Bullet tracers & spinning shell casings */}
      <BulletTracersLayer tracers={tracers} shells={shells} />

      {/* Weapon-matched arterial blood splatter bursts */}
      <BloodSplatterLayer bursts={bloodBursts} sparks={[]} />

      {/* Incoming zombie claw damage vignette */}
      <SelfBloodOverlay hitIntensity={selfHitFlash} hpRatio={playerHp / PLAYER_MAX_HP} />

      {/* Floating damage / kill pops */}
      <div className="pointer-events-none absolute inset-0 z-[27] overflow-hidden">
        {pops.map((p) => (
          <span
            key={p.id}
            style={{ left: `${p.xPct}%`, top: `${p.yPct}%`, color: p.color }}
            className="animate-float-up absolute -translate-x-1/2 font-display text-sm font-black tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] sm:text-base whitespace-nowrap"
          >
            {p.text}
          </span>
        ))}
      </div>

      {/* HEADSHOT banner */}
      {headshotBanner && (
        <div className="pointer-events-none fixed left-1/2 top-[22%] z-[42] -translate-x-1/2">
          <span className="font-outcome text-3xl uppercase tracking-[0.08em] text-[#FFD066] drop-shadow-[0_4px_16px_rgba(239,68,68,0.9)] sm:text-5xl">
            HEADSHOT!
          </span>
        </div>
      )}

      {/* Wave announcement banner */}
      {cameraState === 'live' && runPhase === 'playing' && waveBanner && (
        <div className="pointer-events-none fixed left-1/2 top-[19%] z-[40] -translate-x-1/2 rounded-2xl border border-[#EF4444]/45 bg-[#0B0D16]/85 px-5 py-2 text-center shadow-2xl backdrop-blur-sm">
          <p className="font-outcome text-xl uppercase tracking-[0.1em] text-[#FCA5A5] sm:text-3xl">
            {waveBanner}
          </p>
        </div>
      )}

      {/* Sniper / Optic Scope Overlay when zoomed in */}
      {cameraState === 'live' && runPhase === 'playing' && scopeActive && (
        <SniperScopeOverlay
          zoom={zoom}
          maxZoom={weaponScopeMaxZoom || CAMERA_MAX_ZOOM}
          personLocked={reticleLocked}
          headLocked={reticleHeadLocked}
          weaponLabel={activeWeapon.shortName}
          recoil={firingFlash}
          hitmarker={hitmarker}
        />
      )}

      {/* Movable hipfire crosshair */}
      {cameraState === 'live' && runPhase === 'playing' && !scopeActive && (
        <div
          style={{
            left: `${aimPos.xPct}%`,
            top: `${aimPos.yPct}%`,
            transform: `translate(-50%, -50%) scale(${firingFlash ? 1.24 : 1})`,
          }}
          className="pointer-events-none fixed z-[26] transition-transform duration-75"
        >
          <div className="relative flex h-12 w-12 items-center justify-center">
            {(() => {
              const tickColor = reticleHeadLocked
                ? '#FFD066'
                : reticleLocked
                ? '#EF4444'
                : '#4ADE80';
              const gap = firingFlash ? 10 : 6;
              return (
                <svg viewBox="0 0 60 60" className="h-12 w-12 overflow-visible drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]">
                  <line x1="30" y1={30 - gap - 10} x2="30" y2={30 - gap} stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1="30" y1={30 - gap - 10} x2="30" y2={30 - gap} stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  <line x1="30" y1={30 + gap} x2="30" y2={30 + gap + 10} stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1="30" y1={30 + gap} x2="30" y2={30 + gap + 10} stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  <line x1={30 - gap - 10} y1="30" x2={30 - gap} y2="30" stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1={30 - gap - 10} y1="30" x2={30 - gap} y2="30" stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  <line x1={30 + gap} y1="30" x2={30 + gap + 10} y2="30" stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1={30 + gap} y1="30" x2={30 + gap + 10} y2="30" stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  <circle cx="30" cy="30" r="2.6" fill="#000000" />
                  <circle cx="30" cy="30" r="1.4" fill={tickColor} />
                </svg>
              );
            })()}
            {hitmarker !== 'none' && (
              <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full">
                <path
                  d="M11 11 L17 17 M29 11 L23 17 M11 29 L17 23 M29 29 L23 23"
                  stroke={hitmarker === 'crit' ? '#FFD066' : '#EF4444'}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* First-Person Armored Hand & Gun View (hidden only when toggled off or inside ADS scope) */}
      {cameraState === 'live' && runPhase === 'playing' && settings.showGunHand && !scopeActive && (
        <FirstPersonGunHand
          weapon={activeWeapon}
          ammo={ammo}
          reloading={reloading}
          reloadKey={reloadKey}
          firing={firingFlash}
          fireCount={fireCount}
          aimXPct={aimPos.xPct}
          aimYPct={aimPos.yPct}
          targetLocked={reticleLocked}
        />
      )}

      {/* Right-Edge Compact Smooth Zoom Slider */}
      {cameraState === 'live' && runPhase === 'playing' && (
        <SideZoomSlider
          zoom={zoom}
          minZoom={1}
          maxZoom={scopeActive && weaponScopeMaxZoom > 1 ? weaponScopeMaxZoom : CAMERA_MAX_ZOOM}
          scopeActive={scopeActive}
          onDraggingChange={setIsZoomDragging}
          onChangeZoom={(next) =>
            applyCameraZoom(next, scopeActive && weaponScopeMaxZoom > 1 ? weaponScopeMaxZoom : CAMERA_MAX_ZOOM)
          }
        />
      )}

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-[36] flex items-center justify-between gap-2 px-3 py-2 pt-safe px-safe sm:px-5">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              stopCamera();
              onExit();
            }}
            aria-label="Leave zombie battle"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#0B0D16]/80 text-white active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="rounded-xl border border-[#EF4444]/35 bg-[#0B0D16]/82 px-2.5 py-1.5 backdrop-blur-sm">
            <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#FCA5A5]">
              <span>Battle Ground · Solo</span>
              <span className="text-white/30">·</span>
              <span className="font-mono text-[#FFD066]">
                W{waveIndex + 1}/{WAVE_PLANS.length}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Heart className="h-3.5 w-3.5 shrink-0 fill-[#EF4444] text-[#EF4444]" />
              <div className="h-2 w-24 overflow-hidden rounded-full bg-white/15 sm:w-32">
                <div
                  style={{ width: `${(playerHp / PLAYER_MAX_HP) * 100}%` }}
                  className={`h-full rounded-full transition-all duration-150 ${
                    playerHp <= 30 ? 'bg-[#EF4444]' : 'bg-[#22C55E]'
                  }`}
                />
              </div>
              <span className="font-mono text-[10px] font-bold text-white tabular-nums">
                {playerHp}
              </span>
            </div>
          </div>
        </div>

        {/* Live kills & zombies left */}
        <div className="hidden items-center gap-3 rounded-xl border border-white/12 bg-[#0B0D16]/78 px-3 py-1.5 text-xs font-extrabold backdrop-blur-sm md:flex">
          <span className="inline-flex items-center gap-1 text-[#FCA5A5] tabular-nums">
            <Skull className="h-3.5 w-3.5" />
            {kills} Kills
          </span>
          <span className="text-white/25">·</span>
          <span className="text-[#CBD2E6] tabular-nums">{zombiesRemainingInWave} Left</span>
          <span className="text-white/25">·</span>
          <span className="inline-flex items-center gap-1 text-[#FFD066] tabular-nums">
            <Coins className="h-3.5 w-3.5" />
            {killCoins}
          </span>
        </div>

        {/* Utility icon buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onToggleShowGunHand();
            }}
            aria-label={settings.showGunHand ? 'Hide gun and hand' : 'Show gun and hand'}
            title={settings.showGunHand ? 'Hide Gun & Hand' : 'Show Gun & Hand'}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border active:scale-95 ${
              settings.showGunHand
                ? 'border-[#F5B942]/55 bg-[#F5B942]/20 text-[#FFD066]'
                : 'border-white/15 bg-[#0B0D16]/80 text-[#9CA6C2]'
            }`}
          >
            <Hand className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'));
            }}
            aria-label="Flip camera"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#0B0D16]/80 text-white active:scale-95"
          >
            <RefreshCw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#0B0D16]/80 text-white active:scale-95"
          >
            {settings.sfxEnabled ? (
              <Volume2 className="h-4 w-4 text-[#60A5FA]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#9CA3AF]" />
            )}
          </button>

          <LandscapeFullscreenButton className="!h-9 !w-9 !rounded-xl !border-white/15 !bg-[#0B0D16]/80" />

          <button
            type="button"
            onClick={() => {
              stopAutoFire();
              soundEngine.playTap();
              setArmoryOpen(true);
            }}
            aria-label="Open Gun Shop"
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#F5B942]/45 bg-[#F5B942]/18 px-2.5 text-xs font-extrabold text-[#FFD066] active:scale-95"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Shop</span>
          </button>
        </div>
      </header>

      {/* Subtle one-time control hint */}
      {cameraState === 'live' && runPhase === 'playing' && hintVisible && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-[32] -translate-x-1/2 rounded-xl bg-[#0B0D16]/75 px-3 py-1 text-[10px] font-bold text-[#E5E7EB]">
          Drag to aim · {activeWeapon.auto ? 'Hold or tap to fire' : 'Tap to shoot zombies'}
        </div>
      )}

      {/* Bottom Compact Weapon HUD */}
      {cameraState === 'live' && runPhase === 'playing' && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-[34] flex items-end justify-between gap-2 px-3 pb-2.5 pb-safe px-safe sm:px-5">
          {/* Scope + Reload + Ammo */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleScope}
              className={`inline-flex h-10 items-center gap-1 rounded-xl border px-3 text-xs font-extrabold active:scale-95 ${
                scopeActive
                  ? 'border-[#38BDF8] bg-[#0284C7]/55 text-white'
                  : weaponHasScope
                  ? 'border-[#38BDF8]/45 bg-[#0B0D16]/82 text-[#7DD3FC]'
                  : 'border-white/15 bg-[#0B0D16]/82 text-[#9CA6C2]'
              }`}
            >
              <Crosshair className="h-4 w-4" />
              <span>{scopeActive ? 'Close' : 'Scope'}</span>
            </button>

            <button
              type="button"
              onClick={() => triggerReload()}
              disabled={reloading || ammo >= activeWeapon.magSize}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B0D16]/82 px-3 font-mono text-xs font-extrabold text-white active:scale-95 disabled:opacity-60"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${reloading ? 'animate-spin text-[#38BDF8]' : 'text-[#FFD066]'}`} />
              <span className="tabular-nums">
                {reloading ? 'RELOAD' : `${ammo}/${activeWeapon.magSize}`}
              </span>
            </button>

            <div className="hidden rounded-xl border border-white/12 bg-[#0B0D16]/75 px-2.5 py-2 text-[10px] font-bold uppercase tracking-wide text-[#FFD066] sm:block">
              {activeWeapon.shortName}
            </div>
          </div>

          {/* Mobile compact kill counter */}
          <div className="pointer-events-none flex items-center gap-2 rounded-xl border border-white/12 bg-[#0B0D16]/78 px-2.5 py-1.5 text-[11px] font-extrabold md:hidden">
            <span className="inline-flex items-center gap-1 text-[#FCA5A5] tabular-nums">
              <Skull className="h-3.5 w-3.5" />
              {kills}
            </span>
            <span className="text-white/25">·</span>
            <span className="text-[#CBD2E6] tabular-nums">{zombiesRemainingInWave}</span>
          </div>
        </footer>
      )}

      {/* BLOCKING CAMERA-REQUIRED GATE (Camera must stay ON to play Zombie Battle) */}
      {cameraState !== 'live' && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[#08090F]/94 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#EF4444]/40 bg-[#111522] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#EF4444]/45 bg-[#EF4444]/15 text-[#FCA5A5]">
              <Camera className="h-7 w-7" />
            </div>
            <h2 className="font-display text-xl font-extrabold text-white">
              Camera Required for Zombie Battle
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#CBD2E6]">
              {cameraState === 'starting'
                ? 'Starting live camera feed so zombies can spawn around you...'
                : cameraError || 'Turn ON your camera to fight approaching zombies in real space.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  void startCamera(facing);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#EF4444] px-5 font-display text-xs font-extrabold uppercase tracking-wide text-white active:scale-95"
              >
                <Camera className="h-4 w-4" />
                <span>Enable Camera</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopCamera();
                  onExit();
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-white/20 bg-white/5 px-4 text-xs font-bold text-[#CBD2E6] active:scale-95"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gun Shop Modal */}
      {armoryOpen && (
        <WeaponArmoryModal
          selectedId={selectedWeapon}
          unlockedIds={unlockedWeapons}
          attachedScopes={attachedScopes}
          coins={profile.totalCoins}
          onSelect={handleSelectWeapon}
          onBuy={(id) => {
            const ok = onBuyWeapon(id);
            if (ok) {
              setSelectedWeapon(id);
              selectedWeaponRef.current = id;
              ammoRef.current = PVP_WEAPONS[id].magSize;
              setAmmo(ammoRef.current);
            }
            return ok;
          }}
          onBuyScope={onBuyScope}
          onClose={() => setArmoryOpen(false)}
        />
      )}

      {/* Cup-Free Live-Camera Win/Lose Outcome Overlay (4.2s hold, tap to skip) */}
      {runPhase === 'outcome' && (
        <MatchOutcomeOverlay
          outcome={runWon ? 'win' : 'lose'}
          subtitle={
            runWon
              ? `All ${WAVE_PLANS.length} Waves Cleared · +${totalEarnedCoins} Coins`
              : `Overrun on Wave ${waveIndex + 1} · +${totalEarnedCoins} Coins`
          }
          durationMs={4200}
          playSound
          onContinue={() => setRunPhase('results')}
        />
      )}

      {/* Cup-Free Zombie Results Card */}
      {runPhase === 'results' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#08090F]/88 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#101423] p-6 text-center shadow-2xl">
            <MatchOutcomeBanner
              outcome={runWon ? 'win' : 'lose'}
              subtitle={
                runWon
                  ? 'Battle Ground Solo Cleared'
                  : `Reached Wave ${waveIndex + 1} of ${WAVE_PLANS.length}`
              }
              size="lg"
              align="center"
            />

            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-2xl border border-white/10 bg-[#0B0E18] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#9CA6C2]">
                  Kills
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-white tabular-nums">
                  {kills}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0B0E18] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#9CA6C2]">
                  Headshots
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-[#FFD066] tabular-nums">
                  {headshots}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0B0E18] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#9CA6C2]">
                  Coins
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-[#6EE7B7] tabular-nums">
                  +{totalEarnedCoins}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#EF4444] px-5 font-display text-sm font-extrabold uppercase tracking-wide text-white active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopCamera();
                  onExit();
                }}
                className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-white/20 bg-white/5 px-5 text-sm font-bold text-[#CBD2E6] active:scale-95"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
