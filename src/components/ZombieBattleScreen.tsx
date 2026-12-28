import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Coins,
  Crosshair,
  Crown,
  Flame,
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
  assignWeaponLoadoutSlot,
  getAttachedScopes,
  getEquippedWeapon,
  getUnlockedWeapons,
  getWeaponLoadout,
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
import { Zombie3dLayer } from './Zombie3dLayer';
import {
  ActiveFragExplosion,
  ActiveSmokeCloud,
  ActiveThrowableFlight,
  DualWeaponBar,
  FRAG_FLIGHT_MS,
  FRAG_FUSE_MS,
  PubgFireCluster,
  SMOKE_CLOUD_DURATION_MS,
  SMOKE_FLIGHT_MS,
  THROW_COOLDOWN_MS,
  ThrowableButtons,
  ThrowablesVfxLayer,
} from './ThrowablesLayer';
import {
  BossDefinition,
  BossVariant,
  ZombieKind,
  ZombieLevelPlan,
  getSavedBestZombieLevel,
  getZombieLevelPlan,
  saveBestZombieLevel,
} from '../lib/zombieLevels';
import {
  BurnAndDodgeOverlays,
  DodgeControls,
  ZombieFireball,
  ZombieFireballLayer,
  getFireballScreenState,
} from './FireballOverlay';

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

interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  isBoss?: boolean;
  bossVariant?: BossVariant;
  bossName?: string;
  bossScale?: number;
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
  canThrowFire?: boolean;
  holdZ?: number;
  fireCooldownMs?: number;
  lastFireThrowMs?: number;
  fireChargeUntil?: number;
}

interface FloatingPop {
  id: number;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
}

const PLAYER_MAX_HP = 100;
const LOSE_COINS_BONUS = 60;

function makeZombie(id: number, kind: ZombieKind, plan: ZombieLevelPlan): ZombieEntity {
  const baseHp =
    kind === 'bloater'
      ? 165
      : kind === 'brute'
      ? 145
      : kind === 'runner'
      ? 48
      : kind === 'crawler'
      ? 46
      : 68;
  const maxHp = Math.round(baseHp * plan.hpScale);
  const baseSpeed =
    kind === 'runner'
      ? 0.11 + Math.random() * 0.025
      : kind === 'crawler'
      ? 0.068 + Math.random() * 0.017
      : kind === 'bloater'
      ? 0.048 + Math.random() * 0.01
      : kind === 'brute'
      ? 0.055 + Math.random() * 0.012
      : 0.072 + Math.random() * 0.018;
  const canThrowFire =
    kind === 'bloater'
      ? true
      : kind === 'brute'
      ? Math.random() < 0.65
      : kind === 'walker'
      ? Math.random() < (plan.level >= 2 ? 0.45 : 0.38)
      : false;
  const baseDmg =
    kind === 'bloater' ? 20 : kind === 'brute' ? 18 : kind === 'crawler' ? 12 : kind === 'runner' ? 8 : 10;

  return {
    id,
    kind,
    xPct: 12 + Math.random() * 76,
    yBasePct:
      kind === 'crawler'
        ? 66 + Math.random() * 4
        : kind === 'bloater'
        ? 49 + Math.random() * 4
        : kind === 'brute'
        ? 49 + Math.random() * 2
        : kind === 'runner'
        ? 51 + Math.random() * 5
        : 48 + Math.random() * 6,
    // Spawn farther away in the distance so zombies approach from afar!
    z: 0.01 + Math.random() * 0.03,
    speed: baseSpeed * plan.speedScale * (canThrowFire ? 0.85 : 1),
    hp: maxHp,
    maxHp,
    attackDmg: Math.round(baseDmg * plan.dmgScale),
    attackCooldownMs: kind === 'runner' ? 1150 : kind === 'bloater' ? 1850 : kind === 'brute' ? 1650 : 1400,
    lastAttackMs: 0,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: kind === 'runner' ? 5.5 : kind === 'crawler' ? 2.4 : kind === 'bloater' ? 2.8 : kind === 'brute' ? 2.8 : 3.6,
    hitFlashUntil: 0,
    dying: false,
    dyingAt: 0,
    coinReward: Math.round(
      (kind === 'bloater' ? 40 : kind === 'brute' ? 35 : kind === 'crawler' ? 20 : kind === 'runner' ? 15 : 10) *
        (1 + (plan.level - 1) * 0.18)
    ),
    canThrowFire,
    holdZ: canThrowFire ? 0.22 + Math.random() * 0.2 : undefined,
    fireCooldownMs: canThrowFire ? 3600 + Math.random() * 1400 : undefined,
    lastFireThrowMs: canThrowFire ? Date.now() - 1200 : undefined,
    fireChargeUntil: 0,
  };
}

function makeBossZombie(id: number, boss: BossDefinition): ZombieEntity {
  return {
    id,
    kind: boss.baseKind,
    isBoss: true,
    bossVariant: boss.variant,
    bossName: boss.name,
    bossScale: boss.scaleMult,
    xPct: 50,
    yBasePct: 48,
    z: 0.04,
    speed: boss.speed,
    hp: boss.baseHp,
    maxHp: boss.baseHp,
    attackDmg: boss.attackDmg,
    attackCooldownMs: boss.attackCooldownMs,
    lastAttackMs: 0,
    swayPhase: 0,
    swayAmp: boss.variant === 'dread_reaper' ? 10 : 6.5,
    hitFlashUntil: 0,
    dying: false,
    dyingAt: 0,
    coinReward: boss.coinReward,
    canThrowFire: true,
    holdZ: 0.26,
    fireCooldownMs: 3100,
    lastFireThrowMs: Date.now() - 900,
    fireChargeUntil: 0,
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
  const sway =
    Math.sin(nowMs * 0.0028 * (zombie.kind === 'runner' ? 1.8 : zombie.kind === 'crawler' ? 1.25 : zombie.isBoss ? 0.85 : 1) + zombie.swayPhase) *
    zombie.swayAmp;
  const depthScale = 0.14 + zombie.z * 1.38;
  const bossMult = zombie.isBoss ? zombie.bossScale ?? 1.42 : 1;
  const baseWidth =
    (zombie.kind === 'bloater'
      ? 198
      : zombie.kind === 'crawler'
      ? 172
      : zombie.kind === 'brute'
      ? 158
      : zombie.kind === 'runner'
      ? 112
      : 124) * bossMult;
  const baseHeight =
    (zombie.kind === 'bloater'
      ? 238
      : zombie.kind === 'crawler'
      ? 128
      : zombie.kind === 'brute'
      ? 240
      : zombie.kind === 'runner'
      ? 186
      : 208) * bossMult;

  const rawW = baseWidth * depthScale;
  const rawH = baseHeight * depthScale;
  const rawCenterX = ((zombie.xPct + sway) / 100) * vw;
  const rawCenterY = ((zombie.yBasePct + zombie.z * (zombie.kind === 'crawler' ? 8 : zombie.isBoss ? 6 : 10)) / 100) * vh;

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
    headCenterY:
      top +
      height *
        (zombie.kind === 'crawler'
          ? 0.27
          : zombie.kind === 'bloater'
          ? 0.175
          : zombie.kind === 'brute'
          ? 0.165
          : 0.168),
    headRadiusX:
      width *
      (zombie.kind === 'bloater'
        ? 0.165
        : zombie.kind === 'crawler'
        ? 0.19
        : zombie.kind === 'brute'
        ? 0.22
        : 0.215),
    headRadiusY:
      height *
      (zombie.kind === 'crawler'
        ? 0.24
        : zombie.kind === 'bloater'
        ? 0.135
        : zombie.kind === 'brute'
        ? 0.135
        : 0.132),
  };
}

function isPointInZombieHead(
  pxX: number,
  pxY: number,
  box: ReturnType<typeof getZombieScreenBox>,
  slackPx = 6
): boolean {
  const extra = Math.min(10, Math.max(0, slackPx));
  // Adaptive neck cutoff (crouched/crawling zombies hold their head lower in box)
  const cutoff = Math.max(0.34, ((box.headCenterY - box.top) + box.headRadiusY * 1.15) / Math.max(1, box.height));
  if (pxY > box.top + box.height * cutoff) return false;
  const rx = Math.max(10, box.headRadiusX) + extra;
  const ry = Math.max(10, box.headRadiusY) + extra;
  const dx = (pxX - box.centerX) / rx;
  const dy = (pyToLocal(pxY) - box.headCenterY) / ry;
  return dx * dx + dy * dy <= 1;
}

function pyToLocal(py: number): number {
  return py;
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

  // Run / level / boss / combat state
  const initialPlan = useMemo(() => getZombieLevelPlan(1), []);
  const [runPhase, setRunPhase] = useState<'playing' | 'levelClear' | 'outcome' | 'results'>('playing');
  const [runWon, setRunWon] = useState(false);
  const [level, setLevel] = useState(1);
  const [bestLevel, setBestLevel] = useState<number>(() => getSavedBestZombieLevel());
  const [bossesDefeated, setBossesDefeated] = useState(0);
  const [bossStage, setBossStage] = useState<'horde' | 'incoming' | 'active'>('horde');
  const [activeBoss, setActiveBoss] = useState<ZombieEntity | null>(null);
  const [levelBanner, setLevelBanner] = useState<string | null>(`LEVEL 1 · ${initialPlan.name}`);
  const [playerHp, setPlayerHp] = useState(PLAYER_MAX_HP);
  const [kills, setKills] = useState(0);
  const [headshots, setHeadshots] = useState(0);
  const [killCoins, setKillCoins] = useState(0);
  const [zombiesRemainingInWave, setZombiesRemainingInWave] = useState(initialPlan.queue.length);
  const [zombies, setZombies] = useState<ZombieEntity[]>([]);
  const [armoryOpen, setArmoryOpen] = useState(false);
  const currentPlan = useMemo(() => getZombieLevelPlan(level), [level]);

  // Weapon & dual-gun loadout state (carry 2 guns simultaneously & switch live!)
  const unlockedWeapons = useMemo(() => getUnlockedWeapons(profile), [profile]);
  const attachedScopes = useMemo(() => getAttachedScopes(profile), [profile]);
  const equippedWeaponId = getEquippedWeapon(profile);
  const [loadout, setLoadout] = useState<[PvpWeaponId, PvpWeaponId]>(() =>
    getWeaponLoadout(profile)
  );
  const [activeSlot, setActiveSlot] = useState<0 | 1>(() => {
    const init = getWeaponLoadout(profile);
    return init[0] === equippedWeaponId ? 0 : init[1] === equippedWeaponId ? 1 : 0;
  });
  const selectedWeapon = loadout[activeSlot];
  const activeWeapon = PVP_WEAPONS[selectedWeapon];
  const weaponHasScope = hasScopeAttached(profile, selectedWeapon);
  const weaponScopeMaxZoom = getWeaponScopeMaxZoom(profile, selectedWeapon);

  const [ammoBySlot, setAmmoBySlot] = useState<[number, number]>(() => {
    const init = getWeaponLoadout(profile);
    return [PVP_WEAPONS[init[0]].magSize, PVP_WEAPONS[init[1]].magSize];
  });
  const ammo = ammoBySlot[activeSlot];
  const [reloading, setReloading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [firingFlash, setFiringFlash] = useState(false);
  const [firePressed, setFirePressed] = useState(false);
  const [fireCount, setFireCount] = useState(0);
  const [hitmarker, setHitmarker] = useState<'none' | 'normal' | 'crit'>('none');
  const [headshotBanner, setHeadshotBanner] = useState(false);
  const [selfHitFlash, setSelfHitFlash] = useState(0);
  const [shake, setShake] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);

  // Throwables: Frag Grenades (BOM) & PUBG Smoke Gas Canisters (GAS)
  const [fragCount, setFragCount] = useState(3);
  const [smokeCount, setSmokeCount] = useState(3);
  const [throwCooldown, setThrowCooldown] = useState(false);
  const [flights, setFlights] = useState<ActiveThrowableFlight[]>([]);
  const [explosions, setExplosions] = useState<ActiveFragExplosion[]>([]);
  const [smokes, setSmokes] = useState<ActiveSmokeCloud[]>([]);

  const [bloodBursts, setBloodBursts] = useState<BloodBurst[]>([]);
  const [tracers, setTracers] = useState<TracerBurst[]>([]);
  const [shells, setShells] = useState<ShellEject[]>([]);
  const [pops, setPops] = useState<FloatingPop[]>([]);

  // Distant zombie fireballs & player dodge movement state
  const [fireballs, setFireballs] = useState<ZombieFireball[]>([]);
  const [playerLane, setPlayerLane] = useState(0); // -1 (left) .. 0 (center) .. +1 (right)
  const [movingDir, setMovingDir] = useState<-1 | 0 | 1>(0);
  const [burnFlashKey, setBurnFlashKey] = useState(0);
  const [dodgeFlash, setDodgeFlash] = useState<{ key: number; side: 'left' | 'right' } | null>(null);
  const fireballsRef = useRef<ZombieFireball[]>([]);
  const playerLaneRef = useRef(0);
  const movingDirRef = useRef<-1 | 0 | 1>(0);
  const movePointerRef = useRef<number | null>(null);
  const worldPanRef = useRef({ x: 0, y: 0 });

  // Aim + zoom state
  const [aimPos, setAimPos] = useState({ xPct: 50, yPct: 48 });
  const aimPosRef = useRef(aimPos);
  aimPosRef.current = aimPos;

  const [zoom, setZoom] = useState(1);
  const [digitalScale, setDigitalScale] = useState(1);
  const [scopeActive, setScopeActive] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isZoomDragging, setIsZoomDragging] = useState(false);
  const [isAimDragging, setIsAimDragging] = useState(false);
  const [lockedTarget, setLockedTarget] = useState<{ id: number; zone: 'head' | 'body' } | null>(null);

  const zoomRef = useRef(1);
  const digitalScaleRef = useRef(1);
  digitalScaleRef.current = digitalScale;
  const scopeActiveRef = useRef(false);
  const panRef = useRef({ x: 0, y: 0 });
  const lockedTargetRef = useRef<{ id: number; zone: 'head' | 'body' } | null>(null);

  // Live mutable game refs so rAF loop stays silky fast without stale closures
  const zombiesRef = useRef<ZombieEntity[]>([]);
  const spawnQueueRef = useRef<ZombieKind[]>([...initialPlan.queue]);
  const levelRef = useRef(1);
  const bossStageRef = useRef<'horde' | 'incoming' | 'active'>('horde');
  const bossSpawnAtRef = useRef<number | null>(null);
  const levelClearTimerRef = useRef<number | null>(null);
  const playerHpRef = useRef(PLAYER_MAX_HP);
  const nextZombieIdRef = useRef(1);
  const lastSpawnMsRef = useRef(0);
  const runPhaseRef = useRef<'playing' | 'levelClear' | 'outcome' | 'results'>('playing');
  const armoryOpenRef = useRef(false);
  const coinsAwardedRef = useRef(false);
  const killCoinsRef = useRef(0);
  const vfxIdRef = useRef(1);
  const lastBannerCoinsRef = useRef(0);

  const loadoutRef = useRef<[PvpWeaponId, PvpWeaponId]>(loadout);
  const activeSlotRef = useRef<0 | 1>(activeSlot);
  const ammoBySlotRef = useRef<[number, number]>(ammoBySlot);
  const ammoRef = useRef(activeWeapon.magSize);
  const smokesRef = useRef<ActiveSmokeCloud[]>([]);
  const throwTimersRef = useRef<number[]>([]);
  const fireBtnPointerRef = useRef<number | null>(null);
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
    loadoutRef.current = loadout;
    activeSlotRef.current = activeSlot;
    selectedWeaponRef.current = loadout[activeSlot];
  }, [loadout, activeSlot]);

  useEffect(() => {
    ammoBySlotRef.current = ammoBySlot;
    ammoRef.current = ammoBySlot[activeSlot];
  }, [ammoBySlot, activeSlot]);

  useEffect(() => {
    smokesRef.current = smokes;
  }, [smokes]);

  const setActiveAmmo = useCallback((nextVal: number) => {
    const slot = activeSlotRef.current;
    ammoRef.current = nextVal;
    const nextPair: [number, number] = [ammoBySlotRef.current[0], ammoBySlotRef.current[1]];
    nextPair[slot] = nextVal;
    ammoBySlotRef.current = nextPair;
    setAmmoBySlot(nextPair);
  }, []);

  const handleMoveStart = useCallback((dir: -1 | 1, pointerId: number) => {
    soundEngine.unlock();
    movePointerRef.current = pointerId;
    movingDirRef.current = dir;
    setMovingDir(dir);
    setHintVisible(false);
  }, []);

  const handleMoveEnd = useCallback((pointerId: number) => {
    if (movePointerRef.current !== null && movePointerRef.current !== pointerId) return;
    movePointerRef.current = null;
    movingDirRef.current = 0;
    setMovingDir(0);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'a' || key === 'arrowleft') {
        movingDirRef.current = -1;
        setMovingDir(-1);
        setHintVisible(false);
      } else if (key === 'd' || key === 'arrowright') {
        movingDirRef.current = 1;
        setMovingDir(1);
        setHintVisible(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((key === 'a' || key === 'arrowleft') && movingDirRef.current === -1) {
        movingDirRef.current = 0;
        setMovingDir(0);
      } else if ((key === 'd' || key === 'arrowright') && movingDirRef.current === 1) {
        movingDirRef.current = 0;
        setMovingDir(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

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
    // Preload MP3s (YOU WIN / YOU LOSE / gunfire) immediately & unlock audio on entry
    soundEngine.preload();
    soundEngine.unlock();
    void startCamera(facing);
    return () => {
      stopCamera();
      if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current);
      if (autoFireTimerRef.current !== null) window.clearInterval(autoFireTimerRef.current);
      if (holdFireTimerRef.current !== null) window.clearTimeout(holdFireTimerRef.current);
      if (levelClearTimerRef.current !== null) window.clearTimeout(levelClearTimerRef.current);
      throwTimersRef.current.forEach((t) => window.clearTimeout(t));
      throwTimersRef.current = [];
      soundEngine.stopGunshot();
      soundEngine.stopBossVoice();
    };
  }, [facing, startCamera, stopCamera]);

  const stopAutoFire = useCallback(() => {
    autoFiringRef.current = false;
    fireBtnPointerRef.current = null;
    setFirePressed(false);
    if (holdFireTimerRef.current !== null) {
      window.clearTimeout(holdFireTimerRef.current);
      holdFireTimerRef.current = null;
    }
    if (autoFireTimerRef.current !== null) {
      window.clearInterval(autoFireTimerRef.current);
      autoFireTimerRef.current = null;
    }
    soundEngine.stopGunshot();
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

  const clearTargetLock = useCallback(() => {
    if (lockedTargetRef.current !== null) {
      lockedTargetRef.current = null;
      setLockedTarget(null);
    }
  }, []);

  const snapAimToZombieBox = useCallback(
    (box: ReturnType<typeof getZombieScreenBox>, zone: 'head' | 'body') => {
      const vwNow = Math.max(1, window.innerWidth);
      const vhNow = Math.max(1, window.innerHeight);
      const targetX = box.centerX;
      const targetY = zone === 'head' ? box.headCenterY : box.top + box.height * 0.44;
      const sc = digitalScaleRef.current;

      if (scopeActiveRef.current && sc > 1.04) {
        const nextPanX = panRef.current.x + (vwNow / 2 - targetX);
        const nextPanY = panRef.current.y + (vhNow / 2 - targetY);
        clampAndSetPan(nextPanX, nextPanY, sc);
        updateAim({ xPct: 50, yPct: 50 });
        return { xPct: 50, yPct: 50 };
      }
      const nextAim = {
        xPct: (targetX / vwNow) * 100,
        yPct: (targetY / vhNow) * 100,
      };
      updateAim(nextAim);
      return aimPosRef.current;
    },
    [clampAndSetPan, updateAim]
  );

  const pushPop = useCallback((text: string, color: string, xPct: number, yPct: number) => {
    const id = vfxIdRef.current++;
    setPops((prev) => [...prev.slice(-7), { id, text, color, xPct, yPct }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 780);
  }, []);

  const spawnBloodBurst = useCallback(
    (
      xPct: number,
      yPct: number,
      crit: boolean,
      weaponId: PvpWeaponId,
      tone: 'crimson' | 'toxic' = 'crimson',
      chunks = false
    ) => {
      const id = vfxIdRef.current++;
      const burst: BloodBurst = {
        id,
        xPct,
        yPct,
        crit,
        scale: crit ? 1.24 : chunks ? 1.12 : 0.96 + Math.random() * 0.22,
        rotation: Math.random() * 360,
        weaponId,
        tone,
        chunks,
      };
      setBloodBursts((prev) => [...prev.slice(-10), burst]);
      const lifeMs = weaponId === 'sniper' || weaponId === 'm24' || weaponId === 'shotgun' || chunks ? 2000 : 1320;
      window.setTimeout(() => {
        setBloodBursts((prev) => prev.filter((b) => b.id !== id));
      }, lifeMs);
    },
    []
  );

  const spawnShotPulse = useCallback((weapon: PvpWeaponId, toXPct: number, toYPct: number) => {
    const w = PVP_WEAPONS[weapon];
    const id = vfxIdRef.current++;
    const angles =
      w.id === 'shotgun'
        ? [-9, -5, -1.8, 1.8, 5, 9]
        : [(Math.random() - 0.5) * 1.4];
    setTracers((prev) => [
      ...prev.slice(-5),
      {
        id,
        angles,
        color: w.tracerColor,
        glow: w.tracerGlow,
        widthPx: w.tracerWidthPx,
        fromXPct: scopeActiveRef.current ? toXPct : 62,
        fromYPct: scopeActiveRef.current ? Math.min(96, toYPct + 38) : 76,
        toXPct,
        toYPct,
        weaponId: w.id,
      },
    ]);
    const shellId = vfxIdRef.current++;
    setShells((prev) => [
      ...prev.slice(-4),
      { id: shellId, color: w.shellColor, isShotgun: w.id === 'shotgun' },
    ]);
    window.setTimeout(() => {
      setTracers((prev) => prev.filter((t) => t.id !== id));
    }, 170);
    window.setTimeout(() => {
      setShells((prev) => prev.filter((s) => s.id !== shellId));
    }, 480);
  }, []);

  const triggerShake = useCallback(() => {
    setShake(true);
    window.setTimeout(() => setShake(false), 180);
  }, []);

  const triggerHeadshotBanner = useCallback(() => {
    setHeadshotBanner(true);
    window.setTimeout(() => setHeadshotBanner(false), 950);
  }, []);

  const startLevel = useCallback(
    (targetLevel: number, keepHp: boolean) => {
      const plan = getZombieLevelPlan(targetLevel);
      if (levelClearTimerRef.current !== null) {
        window.clearTimeout(levelClearTimerRef.current);
        levelClearTimerRef.current = null;
      }
      zombiesRef.current = [];
      spawnQueueRef.current = [...plan.queue];
      levelRef.current = plan.level;
      bossStageRef.current = 'horde';
      bossSpawnAtRef.current = null;
      lastSpawnMsRef.current = Date.now() - 1200;

      const nextHp = keepHp ? Math.min(PLAYER_MAX_HP, Math.max(55, playerHpRef.current + 40)) : PLAYER_MAX_HP;
      playerHpRef.current = nextHp;

      setLevel(plan.level);
      setBossStage('horde');
      setActiveBoss(null);
      setLevelBanner(`LEVEL ${plan.level} · ${plan.name}`);
      setZombies([]);
      setZombiesRemainingInWave(plan.queue.length + 1);
      setPlayerHp(nextHp);
      setFragCount((c) => (keepHp ? Math.min(4, c + 1) : 3));
      setSmokeCount((c) => (keepHp ? Math.min(4, c + 1) : 3));
      setFlights([]);
      setExplosions([]);
      setSmokes([]);
      smokesRef.current = [];
      fireballsRef.current = [];
      setFireballs([]);
      if (!keepHp) {
        playerLaneRef.current = 0;
        movingDirRef.current = 0;
        movePointerRef.current = null;
        worldPanRef.current = { x: 0, y: 0 };
        setPlayerLane(0);
        setMovingDir(0);
        setBurnFlashKey(0);
        setDodgeFlash(null);
      }
      clearTargetLock();
      runPhaseRef.current = 'playing';
      setRunPhase('playing');

      window.setTimeout(() => setLevelBanner((cur) => (cur?.startsWith(`LEVEL ${plan.level}`) ? null : cur)), 2000);
    },
    [clearTargetLock]
  );

  const triggerLevelClear = useCallback(
    (clearedPlan: ZombieLevelPlan) => {
      if (runPhaseRef.current !== 'playing') return;
      stopAutoFire();
      clearTargetLock();
      fireballsRef.current = [];
      setFireballs([]);
      movingDirRef.current = 0;
      movePointerRef.current = null;
      setMovingDir(0);
      const nextLv = clearedPlan.level + 1;
      saveBestZombieLevel(nextLv);
      setBestLevel((prev) => Math.max(prev, nextLv));
      setBossesDefeated((b) => b + 1);

      const bonus = clearedPlan.levelClearBonus;
      killCoinsRef.current += bonus;
      lastBannerCoinsRef.current = bonus;
      setKillCoins(killCoinsRef.current);
      onAwardMatchCoins(bonus, true);

      runPhaseRef.current = 'levelClear';
      setRunPhase('levelClear');
      setLevelBanner(null);

      // Guaranteed celebratory YOU WIN + heroic fanfare!
      soundEngine.playVictory();
      window.setTimeout(() => soundEngine.playLevelClear(), 180);

      if (levelClearTimerRef.current !== null) window.clearTimeout(levelClearTimerRef.current);
      levelClearTimerRef.current = window.setTimeout(() => {
        levelClearTimerRef.current = null;
        startLevel(nextLv, true);
      }, 3400);
    },
    [clearTargetLock, onAwardMatchCoins, startLevel, stopAutoFire]
  );

  const finishRun = useCallback(
    (won: boolean) => {
      if (runPhaseRef.current !== 'playing') return;
      stopAutoFire();
      clearTargetLock();
      fireballsRef.current = [];
      setFireballs([]);
      movingDirRef.current = 0;
      movePointerRef.current = null;
      setMovingDir(0);
      if (levelClearTimerRef.current !== null) {
        window.clearTimeout(levelClearTimerRef.current);
        levelClearTimerRef.current = null;
      }
      runPhaseRef.current = 'outcome';
      setRunWon(won);
      setRunPhase('outcome');
      // Play YOU WIN / YOU LOSE sound immediately (overlay shares cooldown so no double-play)
      if (won) soundEngine.playVictory();
      else soundEngine.playDefeat();

      if (!coinsAwardedRef.current) {
        coinsAwardedRef.current = true;
        const totalCoins = killCoinsRef.current + (won ? 200 : LOSE_COINS_BONUS);
        onAwardMatchCoins(totalCoins, won);
      }
    },
    [clearTargetLock, onAwardMatchCoins, stopAutoFire]
  );

  // Main live zombie & boss simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastStatePushMs = 0;

    const tick = (nowPerf: number) => {
      const dtSec = Math.min(0.08, Math.max(0.001, (nowPerf - lastFrameMs) / 1000));
      lastFrameMs = nowPerf;
      const nowMs = Date.now();

      if (cameraState === 'live' && runPhaseRef.current === 'playing' && !armoryOpenRef.current) {
        const plan = getZombieLevelPlan(levelRef.current);
        const aliveList = zombiesRef.current.filter((z) => !z.dying);

        // Phase 1: Spawn regular level-scaled horde zombies
        if (
          bossStageRef.current === 'horde' &&
          spawnQueueRef.current.length > 0 &&
          aliveList.length < plan.maxAlive &&
          nowMs - lastSpawnMsRef.current >= plan.spawnIntervalMs
        ) {
          const kind = spawnQueueRef.current.shift()!;
          zombiesRef.current.push(makeZombie(nextZombieIdRef.current++, kind, plan));
          lastSpawnMsRef.current = nowMs;
          soundEngine.playZombieSound(kind, 'spawn');
        }

        let dmgTaken = 0;
        let attacker: ZombieEntity | null = null;
        const nextList: ZombieEntity[] = [];

        const activeSmokes = smokesRef.current.filter((s) => nowMs < s.endsAtMs);
        const vwNow = Math.max(1, window.innerWidth);
        const vhNow = Math.max(1, window.innerHeight);

        // Smooth player Left/Right dodge movement to avoid incoming fireballs
        if (movingDirRef.current !== 0) {
          playerLaneRef.current = Math.max(
            -1,
            Math.min(1, playerLaneRef.current + movingDirRef.current * 1.85 * dtSec)
          );
        }
        worldPanRef.current = {
          x: panRef.current.x - playerLaneRef.current * vwNow * 0.16,
          y: panRef.current.y,
        };

        for (const z of zombiesRef.current) {
          if (z.dying) {
            const dyingLife = z.isBoss ? 720 : 380;
            if (nowMs - z.dyingAt < dyingLife) {
              nextList.push(z);
            }
            continue;
          }
          // Smoke gas slows & blinds zombies caught inside the billowing cloud!
          let inSmoke = false;
          if (activeSmokes.length > 0) {
            const box = getZombieScreenBox(
              z,
              nowMs,
              vwNow,
              vhNow,
              digitalScaleRef.current,
              worldPanRef.current.x,
              worldPanRef.current.y
            );
            const zxPct = (box.centerX / vwNow) * 100;
            const zyPct = ((box.top + box.height * 0.5) / vhNow) * 100;
            for (const s of activeSmokes) {
              if (Math.hypot(zxPct - s.xPct, zyPct - s.yPct) <= s.radiusPct) {
                inSmoke = true;
                break;
              }
            }
          }

          if (z.canThrowFire && z.holdZ !== undefined) {
            // Ranged fire-throwing zombies stop at mid-far range and hurl growing fireballs
            if (z.z < z.holdZ) {
              z.z = Math.min(z.holdZ, z.z + z.speed * (inSmoke ? 0.28 : 1) * dtSec);
            }
            if (!inSmoke && z.z >= z.holdZ - 0.04) {
              const chargeUntil = z.fireChargeUntil ?? 0;
              const cooldownMs = z.fireCooldownMs ?? 4000;
              const lastThrowMs = z.lastFireThrowMs ?? 0;
              if (chargeUntil === 0 && nowMs - lastThrowMs >= cooldownMs) {
                z.fireChargeUntil = nowMs + 720;
                z.lastFireThrowMs = nowMs + 720;
              } else if (chargeUntil > 0 && nowMs >= chargeUntil) {
                z.fireChargeUntil = 0;
                z.lastFireThrowMs = nowMs;
                const box = getZombieScreenBox(
                  z,
                  nowMs,
                  vwNow,
                  vhNow,
                  digitalScaleRef.current,
                  worldPanRef.current.x,
                  worldPanRef.current.y
                );
                const sway =
                  Math.sin(
                    nowMs *
                      0.0028 *
                      (z.kind === 'runner' ? 1.8 : z.kind === 'crawler' ? 1.25 : z.isBoss ? 0.85 : 1) +
                      z.swayPhase
                  ) * z.swayAmp;
                const chestYPct = Math.max(
                  14,
                  Math.min(72, ((box.top + box.height * 0.36) / vhNow) * 100)
                );
                fireballsRef.current.push({
                  id: vfxIdRef.current++,
                  startWorldXPct: z.xPct + sway,
                  startYPct: chestYPct,
                  targetLaneOffset: playerLaneRef.current,
                  startedAtMs: nowMs,
                  flightMs: z.isBoss ? 1900 : 2150,
                  damage: z.isBoss ? 24 : z.kind === 'bloater' ? 18 : 14,
                  isBossFire: Boolean(z.isBoss),
                });
                soundEngine.playFireballLaunch();
              }
            }
          } else {
            z.z = Math.min(1, z.z + z.speed * (inSmoke ? 0.28 : 1) * dtSec);
            if (!inSmoke && z.z >= 0.96 && nowMs - z.lastAttackMs >= z.attackCooldownMs) {
              z.lastAttackMs = nowMs;
              dmgTaken += z.attackDmg;
              attacker = z;
            }
          }
          nextList.push(z);
        }
        zombiesRef.current = nextList;

        // Resolve approaching fireballs: burn hit if still in target lane, otherwise clean dodge!
        if (fireballsRef.current.length > 0) {
          const remainingFire: ZombieFireball[] = [];
          let burnDmg = 0;
          let dodgedSide: 'left' | 'right' | null = null;
          for (const fb of fireballsRef.current) {
            const rawP = (nowMs - fb.startedAtMs) / Math.max(1, fb.flightMs);
            if (rawP < 1) {
              remainingFire.push(fb);
              continue;
            }
            const laneDist = Math.abs(fb.targetLaneOffset - playerLaneRef.current);
            if (laneDist <= 0.42) {
              burnDmg += fb.damage;
            } else {
              dodgedSide = fb.targetLaneOffset < playerLaneRef.current ? 'left' : 'right';
            }
          }
          fireballsRef.current = remainingFire;

          if (burnDmg > 0) {
            const nextHp = Math.max(0, playerHpRef.current - burnDmg);
            playerHpRef.current = nextHp;
            setPlayerHp(nextHp);
            setBurnFlashKey((k) => k + 1);
            soundEngine.playFireballHit();
            triggerShake();
            pushPop(`-${burnDmg} BURN!`, '#FB923C', 50, 42);
            if (settings.vibrationEnabled && navigator.vibrate) {
              navigator.vibrate([120, 45, 90]);
            }
            if (nextHp <= 0) {
              finishRun(false);
            }
          } else if (dodgedSide) {
            soundEngine.playFireballDodge();
            setDodgeFlash({ key: nowMs, side: dodgedSide });
            pushPop('DODGED!', '#6EE7B7', 50, 38);
          }
        }

        // Frequent clear ambient vocalizations so zombies & bosses always sound menacingly alive
        if (nextList.length > 0) {
          const alivePick = nextList.filter((z) => !z.dying);
          const bossAlive = alivePick.find((z) => z.isBoss);
          if (bossAlive && bossAlive.bossVariant && Math.random() < dtSec * 0.48) {
            soundEngine.playBossSound(bossAlive.bossVariant, 'roar');
          } else if (alivePick.length > 0 && Math.random() < dtSec * 0.68) {
            const speaker = alivePick[Math.floor(Math.random() * alivePick.length)];
            soundEngine.playZombieSound(speaker.kind, 'groan');
          }
        }

        if (dmgTaken > 0) {
          const nextHp = Math.max(0, playerHpRef.current - dmgTaken);
          playerHpRef.current = nextHp;
          setPlayerHp(nextHp);
          setSelfHitFlash((n) => n + 1);
          soundEngine.playPlayerHitPain();
          if (attacker?.isBoss && attacker.bossVariant) {
            soundEngine.playBossSound(attacker.bossVariant, 'attack');
          } else if (attacker) {
            soundEngine.playZombieSound(attacker.kind, 'attack');
          }
          triggerShake();
          if (settings.vibrationEnabled && navigator.vibrate) {
            navigator.vibrate(attacker?.isBoss ? 110 : 70);
          }
          window.setTimeout(() => setSelfHitFlash(0), 340);
          if (nextHp <= 0) {
            finishRun(false);
          }
        }

        // Phase transitions: HORDE -> BOSS INCOMING -> BOSS ACTIVE -> LEVEL CLEAR!
        const remainingAlive = zombiesRef.current.filter((z) => !z.dying);
        const hordeLeft = remainingAlive.length + spawnQueueRef.current.length;

        if (bossStageRef.current === 'horde' && hordeLeft === 0) {
          bossStageRef.current = 'incoming';
          bossSpawnAtRef.current = nowMs + 2150;
          setBossStage('incoming');
          setLevelBanner(`BOSS COMING! · ${plan.boss.name}`);
          soundEngine.playBossSound(plan.boss.variant, 'spawn');
          triggerShake();
          if (settings.vibrationEnabled && navigator.vibrate) {
            navigator.vibrate([110, 60, 140, 60, 200]);
          }
        } else if (bossStageRef.current === 'incoming' && bossSpawnAtRef.current && nowMs >= bossSpawnAtRef.current) {
          bossStageRef.current = 'active';
          bossSpawnAtRef.current = null;
          setBossStage('active');
          const bossEntity = makeBossZombie(nextZombieIdRef.current++, plan.boss);
          zombiesRef.current.push(bossEntity);
          setActiveBoss({ ...bossEntity });
          soundEngine.playBossSound(plan.boss.variant, 'roar');
          window.setTimeout(() => setLevelBanner(null), 1100);
        } else if (bossStageRef.current === 'active') {
          const livingBoss = remainingAlive.find((z) => z.isBoss);
          if (!livingBoss && zombiesRef.current.every((z) => !z.isBoss || nowMs - z.dyingAt >= 520)) {
            triggerLevelClear(plan);
          }
        }

        if (nowPerf - lastStatePushMs >= 33) {
          lastStatePushMs = nowPerf;
          const activeLock = lockedTargetRef.current;
          if (activeLock) {
            const target = zombiesRef.current.find((z) => z.id === activeLock.id && !z.dying);
            if (!target) {
              clearTargetLock();
            } else {
              const box = getZombieScreenBox(
                target,
                nowMs,
                vwNow,
                vhNow,
                digitalScaleRef.current,
                worldPanRef.current.x,
                worldPanRef.current.y
              );
              snapAimToZombieBox(box, activeLock.zone);
            }
          }
          setZombies(zombiesRef.current.map((z) => ({ ...z })));
          setFireballs([...fireballsRef.current]);
          setPlayerLane(playerLaneRef.current);
          const liveBoss = zombiesRef.current.find((z) => z.isBoss && !z.dying);
          setActiveBoss(liveBoss ? { ...liveBoss } : null);
          const totalLeft =
            bossStageRef.current === 'horde'
              ? hordeLeft + 1
              : bossStageRef.current === 'incoming'
              ? 1
              : remainingAlive.length;
          setZombiesRemainingInWave(totalLeft);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const bannerTimer = window.setTimeout(() => setLevelBanner(null), 2000);
    lastSpawnMsRef.current = Date.now() - 1200;
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(bannerTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, [
    cameraState,
    clearTargetLock,
    finishRun,
    pushPop,
    settings.vibrationEnabled,
    snapAimToZombieBox,
    triggerLevelClear,
    triggerShake,
  ]);

  const triggerReload = useCallback(
    (forceWeaponId?: PvpWeaponId) => {
      const slot = activeSlotRef.current;
      const w = PVP_WEAPONS[forceWeaponId ?? selectedWeaponRef.current];
      if (reloadingRef.current || ammoBySlotRef.current[slot] >= w.magSize) return;
      reloadingRef.current = true;
      setReloading(true);
      setReloadKey((k) => k + 1);
      soundEngine.stopGunshot(w.id);
      soundEngine.playReload(w.id, w.reloadMs);
      clearReloadTimer();
      reloadTimerRef.current = window.setTimeout(() => {
        if (activeSlotRef.current === slot) {
          setActiveAmmo(w.magSize);
        } else {
          const nextPair: [number, number] = [ammoBySlotRef.current[0], ammoBySlotRef.current[1]];
          nextPair[slot] = w.magSize;
          ammoBySlotRef.current = nextPair;
          setAmmoBySlot(nextPair);
        }
        reloadingRef.current = false;
        setReloading(false);
        reloadTimerRef.current = null;
      }, w.reloadMs);
    },
    [clearReloadTimer, setActiveAmmo]
  );

  const syncScopeForWeapon = useCallback(
    (weaponId: PvpWeaponId) => {
      if (!hasScopeAttached(profile, weaponId) && scopeActiveRef.current) {
        scopeActiveRef.current = false;
        setScopeActive(false);
        panRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
        applyCameraZoom(1, 1);
      } else if (hasScopeAttached(profile, weaponId) && scopeActiveRef.current) {
        const nextMax = PVP_WEAPONS[weaponId].scopeMaxZoom;
        applyCameraZoom(Math.min(zoomRef.current, nextMax), nextMax);
      }
    },
    [applyCameraZoom, profile]
  );

  const handleSwitchSlot = useCallback(
    (slot: 0 | 1) => {
      if (slot === activeSlotRef.current) return;
      stopAutoFire();
      clearReloadTimer();
      reloadingRef.current = false;
      setReloading(false);
      const nextWeaponId = loadoutRef.current[slot];
      activeSlotRef.current = slot;
      selectedWeaponRef.current = nextWeaponId;
      ammoRef.current = ammoBySlotRef.current[slot];
      setActiveSlot(slot);
      lastFireMsRef.current = 0;
      soundEngine.unlock();
      soundEngine.playWeaponSelectClick(nextWeaponId);
      onEquipWeapon(nextWeaponId);
      syncScopeForWeapon(nextWeaponId);
    },
    [clearReloadTimer, onEquipWeapon, stopAutoFire, syncScopeForWeapon]
  );

  const handleAssignSlot = useCallback(
    (slot: 0 | 1, weaponId: PvpWeaponId) => {
      if (!unlockedWeapons.includes(weaponId)) return;
      stopAutoFire();
      clearReloadTimer();
      reloadingRef.current = false;
      setReloading(false);
      const nextLoadout = assignWeaponLoadoutSlot(profile, slot, weaponId);
      loadoutRef.current = nextLoadout;
      setLoadout(nextLoadout);
      const nextAmmo: [number, number] = [
        PVP_WEAPONS[nextLoadout[0]].magSize,
        PVP_WEAPONS[nextLoadout[1]].magSize,
      ];
      ammoBySlotRef.current = nextAmmo;
      setAmmoBySlot(nextAmmo);
      activeSlotRef.current = slot;
      selectedWeaponRef.current = nextLoadout[slot];
      ammoRef.current = nextAmmo[slot];
      setActiveSlot(slot);
      onEquipWeapon(nextLoadout[slot]);
      syncScopeForWeapon(nextLoadout[slot]);
    },
    [clearReloadTimer, onEquipWeapon, profile, stopAutoFire, syncScopeForWeapon, unlockedWeapons]
  );

  const handleSelectWeapon = useCallback(
    (weaponId: PvpWeaponId) => {
      handleAssignSlot(activeSlotRef.current, weaponId);
    },
    [handleAssignSlot]
  );

  const handleToggleScope = useCallback(() => {
    stopAutoFire();
    if (!weaponHasScope) {
      soundEngine.playTap();
      setArmoryOpen(true);
      pushPop(`BUY ${activeWeapon.scopeLabel.toUpperCase()}`, '#38BDF8', 50, 28);
      return;
    }
    const next = !scopeActiveRef.current;
    scopeActiveRef.current = next;
    setScopeActive(next);
    soundEngine.playScopeToggle(next);
    if (next) {
      updateAim({ xPct: 50, yPct: 50 });
      const defaultAds =
        weaponScopeMaxZoom >= 8
          ? 5
          : weaponScopeMaxZoom >= 6
          ? 4
          : weaponScopeMaxZoom >= 4
          ? 3
          : weaponScopeMaxZoom >= 3
          ? 2.5
          : 2;
      applyCameraZoom(Math.min(weaponScopeMaxZoom, defaultAds), weaponScopeMaxZoom);
    } else {
      panRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
      applyCameraZoom(1, 1);
    }
  }, [activeWeapon.scopeLabel, applyCameraZoom, pushPop, stopAutoFire, updateAim, weaponHasScope, weaponScopeMaxZoom]);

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
    setActiveAmmo(nextAmmo);

    const shotX = aimPosRef.current.xPct;
    const shotY = aimPosRef.current.yPct;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pxX = (shotX / 100) * vw;
    const pxY = (shotY / 100) * vh;

    soundEngine.unlock();
    soundEngine.playGunshot(w.id, autoFiringRef.current);
    spawnShotPulse(w.id, shotX, shotY);
    setFiringFlash(true);
    setFireCount((n) => n + 1);
    if (w.shakeIntensity >= 5) triggerShake();
    window.setTimeout(() => setFiringFlash(false), Math.min(180, w.fireIntervalMs * 0.85));

    // Allow shooting incoming zombie fireballs out of the sky to block them!
    if (fireballsRef.current.length > 0) {
      const hitIdx = fireballsRef.current.findIndex((fb) => {
        const state = getFireballScreenState(fb, now, playerLaneRef.current);
        if (state.rawP >= 0.94) return false;
        const fbPxX = (state.xPct / 100) * vw;
        const fbPxY = (state.yPct / 100) * vh;
        return Math.hypot(pxX - fbPxX, pxY - fbPxY) <= Math.max(28, state.sizePx * 0.58);
      });
      if (hitIdx !== -1) {
        fireballsRef.current.splice(hitIdx, 1);
        setFireballs([...fireballsRef.current]);
        soundEngine.playFireballDodge();
        killCoinsRef.current += 10;
        setKillCoins(killCoinsRef.current);
        pushPop('BLOCKED! +10', '#FDE047', shotX, Math.max(14, shotY - 4));
        setHitmarker('crit');
        window.setTimeout(() => setHitmarker('none'), 200);
        if (settings.vibrationEnabled && navigator.vibrate) navigator.vibrate(25);
        if (nextAmmo <= 0) {
          stopAutoFire();
          const emptyId = w.id;
          window.setTimeout(() => triggerReload(emptyId), 140);
        }
        return;
      }
    }

    // Hit detection against closest (highest-z) alive zombie under the reticle
    const candidates = zombiesRef.current
      .filter((z) => !z.dying)
      .sort((a, b) => b.z - a.z);

    let hitTarget: ZombieEntity | null = null;
    let isCrit = false;

    for (const z of candidates) {
      const box = getZombieScreenBox(z, now, vw, vh, digitalScale, worldPanRef.current.x, worldPanRef.current.y);
      const tol = Math.max(18, w.aimTolerancePx * 0.58);
      const inHead = isPointInZombieHead(pxX, pxY, box, 6);
      const inBody =
        pxX >= box.left - tol * 0.6 &&
        pxX <= box.left + box.width + tol * 0.6 &&
        pxY >= box.top - tol * 0.35 &&
        pxY <= box.top + box.height + tol * 0.4;
      if (inHead || inBody) {
        hitTarget = z;
        isCrit = inHead;
        break;
      }
    }

    if (hitTarget) {
      const dmg = isCrit ? Math.round(w.critDamage * 1.15) : w.damage;
      hitTarget.hp = Math.max(0, hitTarget.hp - dmg);
      hitTarget.hitFlashUntil = now + 135;
      const isKill = hitTarget.hp <= 0;
      const isBoss = Boolean(hitTarget.isBoss);
      const bossVariant = hitTarget.bossVariant;
      const isBloater = hitTarget.kind === 'bloater' || bossVariant === 'venom_titan';
      const primaryTone: 'crimson' | 'toxic' = isBloater ? 'toxic' : 'crimson';
      const targetKind = hitTarget.kind;

      // Audio: caliber bullet-flesh impact + distinct zombie or MASSIVE boss voice reaction!
      window.setTimeout(() => soundEngine.playBloodImpact(isCrit, w.id), 45);
      if (isBoss && bossVariant) {
        window.setTimeout(() => soundEngine.playBossSound(bossVariant, isKill ? 'death' : 'hit'), 65);
      } else {
        window.setTimeout(() => soundEngine.playZombieSound(targetKind, isKill ? 'death' : 'hit'), 70);
      }

      // Detailed multi-layered blood / toxic bile & flying gore chunks
      spawnBloodBurst(shotX, shotY, isCrit || isBoss, w.id, primaryTone, isCrit || isKill || isBoss);

      if (w.id === 'shotgun') {
        window.setTimeout(() => {
          spawnBloodBurst(
            shotX + (Math.random() - 0.5) * 14,
            shotY + (Math.random() - 0.5) * 11,
            false,
            'pistol',
            primaryTone,
            true
          );
        }, 28);
        window.setTimeout(() => {
          spawnBloodBurst(
            shotX + (Math.random() - 0.5) * 16,
            shotY + (Math.random() - 0.5) * 12,
            false,
            'smg',
            primaryTone,
            false
          );
        }, 62);
      } else if (w.id === 'sniper' || w.id === 'm24') {
        window.setTimeout(() => {
          spawnBloodBurst(
            shotX + (Math.random() > 0.5 ? 6 : -6),
            shotY + (Math.random() - 0.5) * 5,
            isCrit,
            'rifle',
            primaryTone,
            true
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

      if (isKill) {
        hitTarget.dying = true;
        hitTarget.dyingAt = now;
        if (lockedTargetRef.current?.id === hitTarget.id) {
          clearTargetLock();
        }

        // Extra visceral kill explosion burst (COLOSSAL multi-explosion for Bosses!)
        if (isBoss) {
          triggerShake();
          for (let ex = 0; ex < 4; ex++) {
            window.setTimeout(() => {
              spawnBloodBurst(
                shotX + (Math.random() - 0.5) * 20,
                shotY + (Math.random() - 0.5) * 18,
                true,
                'sniper',
                ex % 2 === 0 ? primaryTone : 'crimson',
                true
              );
            }, ex * 95);
          }
        } else {
          window.setTimeout(() => {
            spawnBloodBurst(
              shotX + (Math.random() - 0.5) * 5,
              shotY + (Math.random() - 0.5) * 4,
              true,
              isBloater ? 'sniper' : w.id,
              isBloater ? 'toxic' : 'crimson',
              true
            );
            if (isBloater) {
              spawnBloodBurst(
                shotX + (Math.random() - 0.5) * 10,
                shotY + (Math.random() - 0.5) * 8,
                false,
                'shotgun',
                'crimson',
                true
              );
            }
          }, 55);
        }

        const reward = hitTarget.coinReward + (isCrit ? 10 : 0);
        killCoinsRef.current += reward;
        setKillCoins(killCoinsRef.current);
        setKills((k) => k + 1);
        pushPop(
          isBoss
            ? `BOSS SLAIN! +${reward}`
            : isCrit
            ? `HEADSHOT +${reward}`
            : `KILL +${reward}`,
          isBoss ? '#FFD066' : isCrit ? '#FFD066' : isBloater ? '#BEF264' : '#6EE7B7',
          shotX,
          shotY - 4
        );
      } else {
        pushPop(
          isCrit ? `-${dmg} HEAD!` : `-${dmg}`,
          isCrit ? '#FFD066' : isBloater ? '#A3E635' : '#F87171',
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
    clearTargetLock,
    digitalScale,
    pushPop,
    settings.vibrationEnabled,
    spawnBloodBurst,
    spawnShotPulse,
    stopAutoFire,
    triggerHeadshotBanner,
    triggerReload,
    triggerShake,
    setActiveAmmo,
  ]);

  useEffect(() => {
    handleFireRef.current = handleFire;
  }, [handleFire]);

  // Frag Bomb splash detonation across all zombies & bosses near target
  const detonateFrag = useCallback(
    (blastXPct: number, blastYPct: number) => {
      if (runPhaseRef.current !== 'playing') return;
      const expId = vfxIdRef.current++;
      setExplosions((prev) => [
        ...prev.slice(-2),
        { id: expId, xPct: blastXPct, yPct: blastYPct, startedAtMs: Date.now() },
      ]);
      const rmTimer = window.setTimeout(() => {
        setExplosions((prev) => prev.filter((ex) => ex.id !== expId));
      }, 1250);
      throwTimersRef.current.push(rmTimer);

      soundEngine.playFragExplosion();
      triggerShake();
      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate([120, 40, 80]);
      }

      const now = Date.now();
      const vwNow = Math.max(1, window.innerWidth);
      const vhNow = Math.max(1, window.innerHeight);
      const BLAST_RADIUS_PCT = 30;
      let hitCount = 0;

      for (const z of zombiesRef.current) {
        if (z.dying) continue;
        const box = getZombieScreenBox(z, now, vwNow, vhNow, digitalScaleRef.current, worldPanRef.current.x, worldPanRef.current.y);
        const zxPct = (box.centerX / vwNow) * 100;
        const zyPct = ((box.top + box.height * 0.5) / vhNow) * 100;
        const dist = Math.hypot(zxPct - blastXPct, zyPct - blastYPct);
        if (dist > BLAST_RADIUS_PCT) continue;

        hitCount += 1;
        const falloff = Math.max(0.45, 1 - dist / (BLAST_RADIUS_PCT * 1.15));
        const dmg = Math.round((z.isBoss ? 220 : 185) * falloff);
        z.hp = Math.max(0, z.hp - dmg);
        z.hitFlashUntil = now + 220;
        // Blast shockwave pushes zombies back!
        z.z = Math.max(0.1, z.z - (z.isBoss ? 0.14 : 0.28));

        const primaryTone: 'crimson' | 'toxic' =
          z.kind === 'bloater' || z.bossVariant === 'venom_titan' ? 'toxic' : 'crimson';
        spawnBloodBurst(zxPct, zyPct, true, 'shotgun', primaryTone, true);

        if (z.hp <= 0) {
          z.dying = true;
          z.dyingAt = now;
          const reward = z.coinReward + 15;
          killCoinsRef.current += reward;
          setKillCoins(killCoinsRef.current);
          setKills((k) => k + 1);
          pushPop(
            z.isBoss ? `BOOM! BOSS +${reward}` : `BOOM +${reward}`,
            '#FFD066',
            zxPct,
            Math.max(14, zyPct - 6)
          );
          if (z.isBoss && z.bossVariant) {
            soundEngine.playBossSound(z.bossVariant, 'death');
          } else {
            soundEngine.playZombieSound(z.kind, 'death');
          }
        } else {
          pushPop(`-${dmg}`, '#FB923C', zxPct, Math.max(14, zyPct - 5));
        }
      }

      if (hitCount > 0) {
        setHitmarker('crit');
        window.setTimeout(() => setHitmarker('none'), 260);
        setZombies(zombiesRef.current.map((z) => ({ ...z })));
      }
    },
    [pushPop, settings.vibrationEnabled, spawnBloodBurst, triggerShake]
  );

  const handleThrowFrag = useCallback(() => {
    if (cameraState !== 'live' || runPhaseRef.current !== 'playing' || armoryOpenRef.current) return;
    if (fragCount <= 0 || throwCooldown) return;
    soundEngine.unlock();
    soundEngine.playPinPull();
    setFragCount((c) => Math.max(0, c - 1));
    setThrowCooldown(true);
    setHintVisible(false);

    const toXPct = aimPosRef.current.xPct;
    const toYPct = aimPosRef.current.yPct;
    const fid = vfxIdRef.current++;
    const now = Date.now();
    setFlights((prev) => [
      ...prev,
      {
        id: fid,
        kind: 'frag',
        fromXPct: 22,
        fromYPct: 82,
        toXPct,
        toYPct,
        startedAtMs: now,
        durationMs: FRAG_FLIGHT_MS,
        fuseEndMs: now + FRAG_FLIGHT_MS + FRAG_FUSE_MS,
      },
    ]);

    const t1 = window.setTimeout(() => soundEngine.playThrowWhoosh(), 80);
    const t2 = window.setTimeout(() => soundEngine.playGrenadeBounce(), FRAG_FLIGHT_MS - 30);
    const t3 = window.setTimeout(() => soundEngine.playFragFuseBeep(false), FRAG_FLIGHT_MS + 40);
    const t4 = window.setTimeout(() => soundEngine.playFragFuseBeep(true), FRAG_FLIGHT_MS + 250);
    const t5 = window.setTimeout(() => {
      setFlights((prev) => prev.filter((f) => f.id !== fid));
      detonateFrag(toXPct, toYPct);
    }, FRAG_FLIGHT_MS + FRAG_FUSE_MS);
    const t6 = window.setTimeout(() => setThrowCooldown(false), THROW_COOLDOWN_MS);
    throwTimersRef.current.push(t1, t2, t3, t4, t5, t6);
  }, [cameraState, detonateFrag, fragCount, throwCooldown]);

  const handleThrowSmoke = useCallback(() => {
    if (cameraState !== 'live' || runPhaseRef.current !== 'playing' || armoryOpenRef.current) return;
    if (smokeCount <= 0 || throwCooldown) return;
    soundEngine.unlock();
    soundEngine.playPinPull();
    setSmokeCount((c) => Math.max(0, c - 1));
    setThrowCooldown(true);
    setHintVisible(false);

    const toXPct = aimPosRef.current.xPct;
    const toYPct = aimPosRef.current.yPct;
    const fid = vfxIdRef.current++;
    const now = Date.now();
    setFlights((prev) => [
      ...prev,
      {
        id: fid,
        kind: 'smoke',
        fromXPct: 26,
        fromYPct: 82,
        toXPct,
        toYPct,
        startedAtMs: now,
        durationMs: SMOKE_FLIGHT_MS,
      },
    ]);

    const t1 = window.setTimeout(() => soundEngine.playThrowWhoosh(), 70);
    const t2 = window.setTimeout(() => soundEngine.playGrenadeBounce(), SMOKE_FLIGHT_MS - 30);
    const t3 = window.setTimeout(() => {
      setFlights((prev) => prev.filter((f) => f.id !== fid));
      soundEngine.playSmokePopAndHiss();
      const sid = vfxIdRef.current++;
      const deployAt = Date.now();
      const cloud: ActiveSmokeCloud = {
        id: sid,
        xPct: toXPct,
        yPct: toYPct,
        radiusPct: 26,
        startedAtMs: deployAt,
        endsAtMs: deployAt + SMOKE_CLOUD_DURATION_MS,
      };
      setSmokes((prev) => [...prev.slice(-2), cloud]);
      pushPop('SMOKE OUT', '#E2E8F0', toXPct, Math.max(18, toYPct - 8));
      const rm = window.setTimeout(() => {
        setSmokes((prev) => prev.filter((s) => s.id !== sid));
      }, SMOKE_CLOUD_DURATION_MS + 100);
      throwTimersRef.current.push(rm);
    }, SMOKE_FLIGHT_MS);
    const t4 = window.setTimeout(() => setThrowCooldown(false), THROW_COOLDOWN_MS);
    throwTimersRef.current.push(t1, t2, t3, t4);
  }, [cameraState, pushPop, smokeCount, throwCooldown]);

  const handleFireBtnStart = useCallback((pointerId: number) => {
    if (cameraState !== 'live' || runPhaseRef.current !== 'playing' || armoryOpenRef.current) return;
    soundEngine.unlock();
    setHintVisible(false);
    stopAutoFire();
    fireBtnPointerRef.current = pointerId;
    setFirePressed(true);
    const gun = PVP_WEAPONS[selectedWeaponRef.current];
    handleFireRef.current();
    if (gun.auto) {
      autoFiringRef.current = true;
      autoFireTimerRef.current = window.setInterval(() => {
        handleFireRef.current();
      }, gun.fireIntervalMs);
    }
  }, [cameraState, stopAutoFire]);

  const handleFireBtnEnd = useCallback((pointerId: number) => {
    if (fireBtnPointerRef.current !== null && fireBtnPointerRef.current !== pointerId) return;
    stopAutoFire();
  }, [stopAutoFire]);

  const handleRestart = useCallback(
    (startAtLevel = 1) => {
      soundEngine.playTap();
      soundEngine.unlock();
      stopAutoFire();
      clearReloadTimer();
      coinsAwardedRef.current = false;
      killCoinsRef.current = 0;
      reloadingRef.current = false;
      const resetPair: [number, number] = [
        PVP_WEAPONS[loadoutRef.current[0]].magSize,
        PVP_WEAPONS[loadoutRef.current[1]].magSize,
      ];
      ammoBySlotRef.current = resetPair;
      ammoRef.current = resetPair[activeSlotRef.current];

      setKills(0);
      setHeadshots(0);
      setKillCoins(0);
      setBossesDefeated(0);
      setAmmoBySlot(resetPair);
      setReloading(false);
      setBloodBursts([]);
      setTracers([]);
      setShells([]);
      setPops([]);
      fireballsRef.current = [];
      setFireballs([]);
      setBurnFlashKey(0);
      setDodgeFlash(null);
      setRunWon(false);
      startLevel(startAtLevel, false);
    },
    [clearReloadTimer, startLevel, stopAutoFire]
  );

  // PURE PUBG-style full-screen drag-to-aim (NO tap-to-shoot, NO tap-to-lock zombies!)
  // Multi-touch safe: ignores fingers pressing Fire/Bomb/Gas/Reload/Scope/Slot buttons
  const handleArenaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cameraState !== 'live' || runPhase !== 'playing' || armoryOpen) return;
    if (e.pointerId === fireBtnPointerRef.current) return;
    if (gestureRef.current.pointerId !== null) return;
    soundEngine.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsAimDragging(true);
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: Date.now(),
      moved: false,
    };
  };

  const handleArenaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 3) {
      g.moved = true;
      setHintVisible(false);
      clearTargetLock();
    }
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (scopeActiveRef.current) {
      // Directly drag the floating PUBG scope across the screen with crisp finger control
      const scopeSens = autoFiringRef.current ? 0.88 : 1.02;
      updateAim({
        xPct: Math.max(10, Math.min(90, aimPosRef.current.xPct + (dx / w) * 100 * scopeSens)),
        yPct: Math.max(16, Math.min(84, aimPosRef.current.yPct + (dy / h) * 100 * scopeSens)),
      });
      // Subtle counter-pan when digitally zoomed so sweeping toward an edge reveals more world
      if (digitalScale > 1.04) {
        clampAndSetPan(panRef.current.x - dx * 0.28, panRef.current.y - dy * 0.28);
      }
    } else {
      const zoomDamp = 1 / Math.min(3.2, 0.72 + zoomRef.current * 0.35);
      const sens = (autoFiringRef.current ? 1.05 : 1.32) * zoomDamp;
      updateAim({
        xPct: aimPosRef.current.xPct + (dx / w) * 100 * sens,
        yPct: aimPosRef.current.yPct + (dy / h) * 100 * sens,
      });
    }
    g.lastX = e.clientX;
    g.lastY = e.clientY;
  };

  const handleArenaPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    g.pointerId = null;
    g.moved = false;
    setIsAimDragging(false);
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 400;
  const nowMs = Date.now();
  const aimPxX = (aimPos.xPct / 100) * vw;
  const aimPxY = (aimPos.yPct / 100) * vh;
  const worldPanX = pan.x - playerLane * vw * 0.16;
  const videoDodgeScale = Math.max(digitalScale, 1 + Math.abs(playerLane) * 0.34);

  let dangerSide: 'left' | 'right' | 'center' | null = null;
  for (const fb of fireballs) {
    const dist = Math.abs(fb.targetLaneOffset - playerLane);
    if (dist <= 0.42) {
      if (playerLane < -0.35) dangerSide = 'left';
      else if (playerLane > 0.35) dangerSide = 'right';
      else dangerSide = 'center';
      break;
    }
  }

  let reticleLocked = false;
  let reticleHeadLocked = false;
  for (const z of zombies) {
    if (z.dying) continue;
    const box = getZombieScreenBox(z, nowMs, vw, vh, digitalScale, worldPanX, pan.y);
    const tol = Math.max(18, activeWeapon.aimTolerancePx * 0.58);
    const inHead = isPointInZombieHead(aimPxX, aimPxY, box, 6);
    const inBody =
      aimPxX >= box.left - tol * 0.6 &&
      aimPxX <= box.left + box.width + tol * 0.6 &&
      aimPxY >= box.top - tol * 0.35 &&
      aimPxY <= box.top + box.height + tol * 0.4;
    if (inHead) {
      reticleLocked = true;
      reticleHeadLocked = true;
      break;
    }
    if (inBody) reticleLocked = true;
  }

  const totalEarnedCoins = killCoins + (runWon ? 200 : LOSE_COINS_BONUS);

  return (
    <div
      className={`fixed inset-0 overflow-hidden bg-[#08090F] text-white select-none ${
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
          transform: `translate3d(${worldPanX}px, ${pan.y}px, 0) scale(${videoDodgeScale})`,
          transformOrigin: 'center center',
        }}
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover will-change-transform ${
          isZoomDragging || isAimDragging || movingDir !== 0 ? '' : 'transition-transform duration-150 ease-out'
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

      {/* LIVE 3D ZOMBIES RENDERED IN HARDWARE WEBGL DEPTH ORDER */}
      {cameraState === 'live' && runPhase !== 'results' && (
        <>
          <Zombie3dLayer
            zombiesRef={zombiesRef}
            digitalScaleRef={digitalScaleRef}
            panRef={worldPanRef}
            getBox={getZombieScreenBox}
          />
          <div className="pointer-events-none absolute inset-0 z-[16] overflow-hidden">
            {zombies
              .slice()
              .sort((a, b) => a.z - b.z)
              .map((z) => {
                const box = getZombieScreenBox(z, nowMs, vw, vh, digitalScale, worldPanX, pan.y);
                const hpRatio = Math.max(0, Math.min(1, z.hp / z.maxHp));
                const isDanger = z.z >= 0.85 && !z.dying;
                const isChargingFire = !z.dying && (z.fireChargeUntil ?? 0) > nowMs;
                const chargeProgress = isChargingFire
                  ? Math.max(0, Math.min(1, 1 - ((z.fireChargeUntil ?? 0) - nowMs) / 720))
                  : 0;
                const isLocked = !z.dying && lockedTarget?.id === z.id;
                const isHeadLock = isLocked && lockedTarget?.zone === 'head';
                const lockColor = isHeadLock ? '#FFD066' : '#EF4444';
                return (
                  <div
                    key={z.id}
                    style={{
                      left: `${box.left}px`,
                      top: `${box.top}px`,
                      width: `${box.width}px`,
                      height: `${box.height}px`,
                      opacity: z.dying ? 0 : 1,
                    }}
                    className="absolute transition-opacity duration-200"
                  >
                    {/* Target-lock corner brackets */}
                    {isLocked && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-1.5"
                      >
                        <span
                          style={{ borderColor: lockColor }}
                          className="absolute left-0 top-0 h-3.5 w-3.5 rounded-tl-md border-l-2 border-t-2 drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]"
                        />
                        <span
                          style={{ borderColor: lockColor }}
                          className="absolute right-0 top-0 h-3.5 w-3.5 rounded-tr-md border-r-2 border-t-2 drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]"
                        />
                        <span
                          style={{ borderColor: lockColor }}
                          className="absolute bottom-0 left-0 h-3.5 w-3.5 rounded-bl-md border-b-2 border-l-2 drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]"
                        />
                        <span
                          style={{ borderColor: lockColor }}
                          className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-br-md border-b-2 border-r-2 drop-shadow-[0_0_6px_rgba(0,0,0,0.9)]"
                        />
                        {isHeadLock && (
                          <span
                            style={{
                              borderColor: lockColor,
                              top: `${Math.max(4, Math.round((box.headCenterY - box.top) - box.headRadiusY))}px`,
                              height: `${Math.max(18, Math.round(box.headRadiusY * 2))}px`,
                              width: `${Math.max(18, Math.round(box.headRadiusX * 2))}px`,
                            }}
                            className="absolute left-1/2 -translate-x-1/2 rounded-full border border-dashed shadow-[0_0_12px_rgba(255,208,102,0.55)]"
                          />
                        )}
                      </div>
                    )}
                    {/* Glowing orange charging ember orb while zombie prepares to throw fire */}
                    {isChargingFire && (
                      <div
                        style={{
                          width: `${Math.max(18, box.width * (0.28 + chargeProgress * 0.34))}px`,
                          height: `${Math.max(18, box.width * (0.28 + chargeProgress * 0.34))}px`,
                          top: '36%',
                          background:
                            'radial-gradient(circle, #FFFFFF 0%, #FEF08A 28%, #F97316 62%, rgba(220,38,38,0) 100%)',
                        }}
                        className="animate-fireball-flicker pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_24px_rgba(249,115,22,0.95)]"
                      />
                    )}
                    {/* Overhead HP bar anchored above the 3D zombie skull (non-boss zombies; boss uses top HUD bar too) */}
                    {!z.dying && !z.isBoss && (
                      <div className="absolute -top-6 left-1/2 flex w-[78%] -translate-x-1/2 flex-col items-center gap-0.5">
                        {isLocked && (
                          <span
                            style={{ backgroundColor: lockColor }}
                            className="rounded px-1.5 py-[1px] text-[8px] font-black uppercase tracking-wider text-[#08090F] shadow-sm"
                          >
                            {isHeadLock ? 'HEAD LOCK' : 'LOCKED'}
                          </span>
                        )}
                        <div className="flex items-center gap-1">
                          {z.kind !== 'walker' && (
                            <span
                              className={`rounded px-1.5 text-[7.5px] font-black uppercase tracking-wider ${
                                z.kind === 'brute'
                                  ? 'bg-[#EF4444]/90 text-white'
                                  : z.kind === 'bloater'
                                  ? 'bg-[#A3E635]/95 text-[#08090F]'
                                  : z.kind === 'crawler'
                                  ? 'bg-[#F97316]/95 text-[#08090F]'
                                  : 'bg-[#FB7185]/95 text-[#08090F]'
                              }`}
                            >
                              {z.kind === 'bloater'
                                ? 'FAT BLOATER'
                                : z.kind === 'crawler'
                                ? 'CRAWLER'
                                : z.kind === 'brute'
                                ? 'BRUTE'
                                : 'RUNNER'}
                            </span>
                          )}
                          {z.canThrowFire && (
                            <span
                              className={`inline-flex items-center gap-0.5 rounded px-1 text-[7px] font-black uppercase tracking-wider ${
                                isChargingFire
                                  ? 'animate-pulse bg-[#FB923C] text-[#08090F] shadow-[0_0_10px_rgba(249,115,22,0.9)]'
                                  : 'bg-[#7C2D12]/90 text-[#FDBA74]'
                              }`}
                            >
                              <Flame className="h-2.5 w-2.5 fill-current" />
                              FIRE
                            </span>
                          )}
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full border border-white/25 bg-black/65">
                          <div
                            style={{ width: `${hpRatio * 100}%` }}
                            className={`h-full rounded-full transition-all duration-100 ${
                              isDanger
                                ? 'bg-[#EF4444]'
                                : z.kind === 'bloater'
                                ? 'bg-[#A3E635]'
                                : z.kind === 'crawler'
                                ? 'bg-[#F97316]'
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
                  </div>
                );
              })}
          </div>
        </>
      )}

      {/* Bullet tracers & spinning shell casings */}
      <BulletTracersLayer tracers={tracers} shells={shells} />

      {/* Weapon-matched arterial blood splatter bursts */}
      <BloodSplatterLayer bursts={bloodBursts} sparks={[]} />

      {/* Frag grenade flights, explosions & PUBG-style billowing smoke clouds */}
      <ThrowablesVfxLayer flights={flights} explosions={explosions} smokes={smokes} />

      {/* Growing approaching zombie fireballs */}
      {cameraState === 'live' && runPhase === 'playing' && (
        <ZombieFireballLayer fireballs={fireballs} playerLane={playerLane} nowMs={nowMs} />
      )}

      {/* Scorch burn hit flash, dodge edge whoosh & FIRE INCOMING alert */}
      <BurnAndDodgeOverlays
        burnFlashKey={burnFlashKey}
        dodgeFlash={dodgeFlash}
        dangerFireball={cameraState === 'live' && runPhase === 'playing' && dangerSide !== null}
      />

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
        <div className="animate-headshot-banner pointer-events-none fixed left-1/2 top-[19%] z-[42] flex items-center gap-2 rounded-2xl border border-[#EF4444]/85 bg-[#450A0A]/92 px-5 py-1.5 shadow-[0_0_32px_rgba(220,38,38,0.9)]">
          <Crosshair className="h-5 w-5 text-[#FFD066]" />
          <span className="font-outcome text-2xl uppercase tracking-[0.1em] text-[#FFD066] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] sm:text-4xl">
            HEADSHOT!
          </span>
        </div>
      )}

      {/* Level / BOSS COMING warning banner (centered only before boss spawns; slim bottom pill when fighting) */}
      {cameraState === 'live' && runPhase === 'playing' && levelBanner && (
        <div
          className={`pointer-events-none fixed left-1/2 z-[40] -translate-x-1/2 rounded-2xl border px-5 py-2 text-center shadow-2xl ${
            bossStage === 'incoming'
              ? 'top-[22%] animate-pulse border-[#EF4444] bg-[#450A0A]/94 shadow-[0_0_40px_rgba(239,68,68,0.85)]'
              : 'bottom-14 border-[#F5B942]/45 bg-[#0B0D16]/88 py-1 px-4 sm:bottom-16'
          }`}
        >
          <p
            className={`font-outcome uppercase tracking-[0.1em] ${
              bossStage === 'incoming'
                ? 'text-xl text-[#FFD066] sm:text-3xl'
                : 'text-sm text-[#FCA5A5] sm:text-base'
            }`}
          >
            {levelBanner}
          </p>
          {bossStage === 'incoming' && (
            <p className="mt-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FECACA]">
              {currentPlan.boss.title}
            </p>
          )}
        </div>
      )}

      {/* Gun-matched Optic / Sniper Scope Overlay when ADS is active */}
      {cameraState === 'live' && runPhase === 'playing' && scopeActive && weaponHasScope && (
        <SniperScopeOverlay
          zoom={zoom}
          maxZoom={weaponScopeMaxZoom || activeWeapon.scopeMaxZoom}
          aimXPct={aimPos.xPct}
          aimYPct={aimPos.yPct}
          isDragging={isAimDragging}
          personLocked={reticleLocked}
          headLocked={reticleHeadLocked}
          weaponId={activeWeapon.id}
          weaponLabel={activeWeapon.shortName}
          scopeStyle={activeWeapon.scopeStyle}
          scopeLabel={activeWeapon.scopeLabel}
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

      {/* Right-Edge Smooth Zoom Slider — ONLY shown while gun scope is active */}
      {cameraState === 'live' && runPhase === 'playing' && scopeActive && weaponHasScope && weaponScopeMaxZoom > 1 && (
        <SideZoomSlider
          zoom={zoom}
          minZoom={1}
          maxZoom={weaponScopeMaxZoom}
          scopeActive={scopeActive}
          onDraggingChange={setIsZoomDragging}
          onChangeZoom={(next) => applyCameraZoom(next, weaponScopeMaxZoom)}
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
              <span className="rounded bg-[#F5B942]/20 px-1.5 py-[1px] font-mono text-[#FFD066]">
                LVL {level}
              </span>
              <span className="truncate max-w-[110px] sm:max-w-[160px]">{currentPlan.name}</span>
              <span className="text-white/30">·</span>
              <span className="font-mono text-[#7DD3FC]">
                {bossStage === 'horde' ? `${zombiesRemainingInWave} Left` : 'BOSS'}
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

        {/* Center Top-Edge Slot: BOSS HP Bar when fighting a boss (never covers boss!), else Kills/Left/Coins */}
        {cameraState === 'live' && runPhase === 'playing' && activeBoss && !activeBoss.dying ? (
          <div className="pointer-events-none mx-1 flex min-w-0 flex-1 max-w-[290px] flex-col rounded-xl border border-white/25 bg-[#090B12]/90 px-2.5 py-1 shadow-[0_6px_22px_rgba(0,0,0,0.72)] sm:max-w-[340px]">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className={`inline-flex min-w-0 items-center gap-1 truncate rounded border px-1.5 py-[0.5px] text-[8px] font-black uppercase tracking-wider ${currentPlan.boss.badgeClass}`}
              >
                <Crown className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{currentPlan.boss.name}</span>
              </span>
              <span className="shrink-0 font-mono text-[9.5px] font-extrabold text-white tabular-nums">
                {activeBoss.hp}/{activeBoss.maxHp}
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-white/20 bg-black/75">
              <div
                style={{ width: `${Math.max(0, Math.min(100, (activeBoss.hp / activeBoss.maxHp) * 100))}%` }}
                className={`h-full rounded-full bg-gradient-to-r transition-all duration-100 ${currentPlan.boss.barClass}`}
              />
            </div>
          </div>
        ) : (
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
        )}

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
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-[32] -translate-x-1/2 whitespace-nowrap rounded-xl bg-[#0B0D16]/78 px-3 py-1 text-[10px] font-bold text-[#E5E7EB]">
          Drag to aim · FIRE · ◄ ► Dodge fire · BOM / GAS
        </div>
      )}

      {/* PUBG-style Bottom Controls: Bomb & Smoke Left · Dual Weapon Switcher Center · Scope/Reload/FIRE Right */}
      {cameraState === 'live' && runPhase === 'playing' && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-[34] flex items-end justify-between gap-2 px-3 pb-2.5 pb-safe px-safe sm:px-5">
          {/* Left: Dodge Left/Right + Throwables (Frag Bomb & Smoke Gas) + Compact Kill Counter */}
          <div className="flex flex-col items-start gap-1.5">
            <div className="pointer-events-none flex items-center gap-2 rounded-lg border border-white/12 bg-[#0B0D16]/78 px-2 py-0.5 text-[10px] font-extrabold md:hidden">
              <span className="inline-flex items-center gap-1 text-[#FCA5A5] tabular-nums">
                <Skull className="h-3 w-3" />
                {kills}
              </span>
              <span className="text-white/25">·</span>
              <span className="text-[#CBD2E6] tabular-nums">{zombiesRemainingInWave}</span>
            </div>
            <DodgeControls
              playerLane={playerLane}
              movingDir={movingDir}
              dangerSide={dangerSide}
              onMoveStart={handleMoveStart}
              onMoveEnd={handleMoveEnd}
            />
            <ThrowableButtons
              fragCount={fragCount}
              smokeCount={smokeCount}
              cooldownActive={throwCooldown}
              onThrowFrag={handleThrowFrag}
              onThrowSmoke={handleThrowSmoke}
            />
          </div>

          {/* Center: Dual Weapon Slot Switcher (Slot 1 & Slot 2 with independent mag ammo) */}
          <DualWeaponBar
            loadout={loadout}
            activeSlot={activeSlot}
            ammoBySlot={ammoBySlot}
            reloading={reloading}
            onSelectSlot={handleSwitchSlot}
          />

          {/* Right: Dedicated PUBG FIRE Thumb Cluster (Scope + Reload + Big FIRE Button) */}
          <PubgFireCluster
            firing={firePressed}
            reloading={reloading}
            auto={activeWeapon.auto}
            scopeActive={scopeActive}
            scopeLabel={`${activeWeapon.scopeMaxZoom}×`}
            weaponHasScope={weaponHasScope}
            onFireStart={handleFireBtnStart}
            onFireEnd={handleFireBtnEnd}
            onReload={() => triggerReload()}
            onToggleScope={handleToggleScope}
          />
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

      {/* Gun Shop Modal (assign Slot 1 & Slot 2 guns, buy guns & scopes) */}
      {armoryOpen && (
        <WeaponArmoryModal
          selectedId={selectedWeapon}
          unlockedIds={unlockedWeapons}
          attachedScopes={attachedScopes}
          coins={profile.totalCoins}
          loadout={loadout}
          onSelectSlot={handleAssignSlot}
          onSelect={handleSelectWeapon}
          onBuy={(id) => {
            const ok = onBuyWeapon(id);
            if (ok) {
              const slot = activeSlotRef.current;
              const nextLoadout: [PvpWeaponId, PvpWeaponId] = [loadoutRef.current[0], loadoutRef.current[1]];
              nextLoadout[slot] = id;
              loadoutRef.current = nextLoadout;
              setLoadout(nextLoadout);
              const nextPair: [number, number] = [ammoBySlotRef.current[0], ammoBySlotRef.current[1]];
              nextPair[slot] = PVP_WEAPONS[id].magSize;
              ammoBySlotRef.current = nextPair;
              setAmmoBySlot(nextPair);
              selectedWeaponRef.current = id;
              ammoRef.current = nextPair[slot];
            }
            return ok;
          }}
          onBuyScope={onBuyScope}
          onClose={() => setArmoryOpen(false)}
        />
      )}

      {/* LEVEL CLEAR -> AUTO NEXT LEVEL (plays YOU WIN + fanfare!) */}
      {runPhase === 'levelClear' && (
        <MatchOutcomeOverlay
          outcome="win"
          subtitle={`LEVEL ${level} CLEARED · ${currentPlan.boss.name} SLAIN · +${lastBannerCoinsRef.current} COINS → NEXT LEVEL ${level + 1}`}
          durationMs={3400}
          playSound={false}
          onContinue={() => startLevel(level + 1, true)}
        />
      )}

      {/* Cup-Free Live-Camera Win/Lose Outcome Overlay (4.2s hold, tap to skip) */}
      {runPhase === 'outcome' && (
        <MatchOutcomeOverlay
          outcome={runWon ? 'win' : 'lose'}
          subtitle={
            runWon
              ? `Level ${level} Cleared · +${totalEarnedCoins} Coins`
              : `Defeated on Level ${level} · +${totalEarnedCoins} Coins`
          }
          durationMs={4200}
          playSound
          onContinue={() => setRunPhase('results')}
        />
      )}

      {/* Cup-Free Zombie Results Card */}
      {runPhase === 'results' && (
        <div
          style={{
            background: runWon
              ? 'radial-gradient(circle at 50% 42%, rgba(245,185,66,0.24) 0%, rgba(36,24,8,0.88) 54%, #06070C 100%)'
              : 'radial-gradient(circle at 50% 42%, rgba(220,38,38,0.28) 0%, rgba(42,8,10,0.90) 56%, #070304 100%)',
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-sm"
        >
          <div
            className={`w-full max-w-md rounded-3xl border p-6 text-center shadow-2xl ${
              runWon
                ? 'border-[#F5B942]/45 bg-gradient-to-b from-[#231B0E] via-[#131522] to-[#0C0F18]'
                : 'border-[#EF4444]/45 bg-gradient-to-b from-[#261013] via-[#14111B] to-[#0C0A10]'
            }`}
          >
            <MatchOutcomeBanner
              outcome={runWon ? 'win' : 'lose'}
              subtitle={`Reached Level ${level} · Best Level ${bestLevel} · ${bossesDefeated} Bosses Slain`}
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

            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleRestart(level)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#EF4444] px-4 font-display text-xs font-extrabold uppercase tracking-wide text-white active:scale-95 sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Retry Level {level}</span>
              </button>
              {level > 1 && (
                <button
                  type="button"
                  onClick={() => handleRestart(1)}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-[#F5B942]/45 bg-[#F5B942]/15 px-3.5 text-xs font-extrabold uppercase text-[#FFD066] active:scale-95"
                >
                  Lvl 1
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopCamera();
                  onExit();
                }}
                className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-white/20 bg-white/5 px-4 text-xs font-bold text-[#CBD2E6] active:scale-95 sm:text-sm"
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
