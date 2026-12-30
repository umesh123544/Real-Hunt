import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Coins,
  Compass,
  Crosshair,
  FlipHorizontal2,
  Hand,
  LocateFixed,
  RotateCcw,
  Shield,
  ShoppingBag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { GameSettings, PlayerProfile } from '../types/game';
import { MatchOutcomeBanner, MatchOutcomeOverlay } from './MatchOutcomeBanner';
import {
  assignWeaponLoadoutSlot,
  getAttachedScopes,
  getEquippedWeapon,
  getUnlockedWeapons,
  getWeaponLoadout,
  getWeaponScopeMaxZoom,
  hasScopeAttached,
} from '../lib/storage';
import {
  ScreenRect,
  detectPeople,
  getPersonHeadEllipse,
  isPointInHeadZone,
  isPointInRect,
  loadObjectScanner,
  mapBboxToCoverScreen,
} from '../lib/objectScanner';
import {
  PvpMatchDoc,
  activatePvpShield,
  applyPvpFragDamage,
  clearPvpLeaveNotice,
  finalizePvpElimination,
  firePvpShot,
  getOutcomeRevealDelayMs,
  launchPvpRematch,
  notifyPvpPlayerLeft,
  restartPvpMatch,
  selectPvpWeapon,
  subscribePvpMatch,
  syncPvpThrow,
  votePvpRematch,
} from '../lib/pvpBattleService';
import {
  PVP_WEAPONS,
  PvpWeaponId,
  isValidPvpWeaponId,
} from '../lib/pvpWeapons';
import {
  BloodSplatterLayer,
  BulletTracersLayer,
  SelfBloodOverlay,
  ShellEject,
  SparkBurst,
  TracerBurst,
  WeaponArmoryModal,
} from './PvpCombatVfx';
import { SideZoomSlider, SniperScopeOverlay } from './PvpScopeOverlay';
import { ActiveThrowHandAnim, FirstPersonGunHand } from './FirstPersonGunHand';
import {
  ActiveFragExplosion,
  ActiveSmokeCloud,
  ActiveThrowableFlight,
  DualWeaponBar,
  FRAG_EXPLOSION_VISUAL_MS,
  FRAG_FLIGHT_MS,
  FRAG_FUSE_MS,
  PubgFireCluster,
  SMOKE_CLOUD_DURATION_MS,
  SMOKE_FLIGHT_MS,
  THROW_COOLDOWN_MS,
  ThrowAimPreview,
  ThrowableButtons,
  ThrowableKind,
  ThrowablesVfxLayer,
} from './ThrowablesLayer';
import { AvatarBadge } from './AvatarBadge';
import { requestLandscapeFullscreen } from '../lib/orientation';
import { soundEngine } from '../lib/audio';

interface PvpBattleScreenProps {
  matchId: string;
  roomCode: string;
  profile: PlayerProfile;
  authUser: User;
  settings: GameSettings;
  onBuyWeapon: (weaponId: PvpWeaponId) => boolean;
  onBuyScope: (weaponId: PvpWeaponId) => boolean;
  onEquipWeapon: (weaponId: PvpWeaponId) => void;
  onAwardMatchCoins: (coins: number, won: boolean) => void;
  onToggleMute: () => void;
  onToggleShowGunHand: () => void;
  onSwitchMatch: (nextMatchId: string) => void;
  onExit: () => void;
}

const SHIELD_COOLDOWN_MS = 7000;
const PVP_WIN_COINS = 180;
const PVP_TIE_COINS = 100;
const PVP_PLAY_COINS = 60;

interface DamagePop {
  id: number;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
}

interface ShotPulse {
  id: number;
  xPct: number;
  yPct: number;
  hit: boolean;
}

interface AimPoint {
  xPct: number;
  yPct: number;
}

interface DeviceOrientationEventWithPermission extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function clampAim(xPct: number, yPct: number): AimPoint {
  return {
    xPct: Math.max(8, Math.min(92, xPct)),
    yPct: Math.max(14, Math.min(88, yPct)),
  };
}

export const PvpBattleScreen: React.FC<PvpBattleScreenProps> = ({
  matchId,
  roomCode,
  profile,
  authUser,
  settings,
  onBuyWeapon,
  onBuyScope,
  onEquipWeapon,
  onAwardMatchCoins,
  onToggleMute,
  onToggleShowGunHand,
  onSwitchMatch,
  onExit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<Awaited<ReturnType<typeof loadObjectScanner>> | null>(null);
  const hwZoomCapsRef = useRef<{ min: number; max: number } | null>(null);
  const lastHwZoomAtRef = useRef(0);

  const [match, setMatch] = useState<PvpMatchDoc | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'denied'>('starting');
  const [scannerReady, setScannerReady] = useState(false);

  // Owned guns, 2-gun loadout & attached scopes from Gun Shop
  const unlockedWeapons = getUnlockedWeapons(profile);
  const attachedScopes = getAttachedScopes(profile);
  const [loadout, setLoadout] = useState<[PvpWeaponId, PvpWeaponId]>(() =>
    getWeaponLoadout(profile)
  );
  const [activeSlot, setActiveSlot] = useState<0 | 1>(() => {
    const init = getWeaponLoadout(profile);
    const eq = getEquippedWeapon(profile);
    return init[0] === eq ? 0 : init[1] === eq ? 1 : 0;
  });
  const selectedWeapon = loadout[activeSlot];
  const [armoryOpen, setArmoryOpen] = useState(false);
  const activeWeapon = PVP_WEAPONS[selectedWeapon];
  const weaponHasScope = hasScopeAttached(profile, selectedWeapon);
  const weaponScopeMaxZoom = getWeaponScopeMaxZoom(profile, selectedWeapon);

  // Camera zoom + Scope ADS + Pan state (pure GPU scale ensures buttery 60fps zoom from bottom to top)
  const [scopeActive, setScopeActive] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [zoomDragging, setZoomDragging] = useState(false);
  const [isAimDragging, setIsAimDragging] = useState(false);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const scopeActiveRef = useRef(false);
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  // Base 1.18× overscan lets the camera smoothly pan with the target in both hipfire AND scoped modes
  const digitalScale = scopeActive && weaponHasScope ? 1.18 : Math.max(1.18, zoom);
  const maxAllowedZoom = scopeActive && weaponScopeMaxZoom > 0 ? weaponScopeMaxZoom : 1;
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [outcomeDoneMatchId, setOutcomeDoneMatchId] = useState<string | null>(null);
  const [outcomeReadyMatchId, setOutcomeReadyMatchId] = useState<string | null>(null);

  // Movable target reticle (controlled by finger drag + mobile tilt gesture)
  const [aimPos, setAimPos] = useState<AimPoint>({ xPct: 50, yPct: 50 });
  const aimPosRef = useRef<AimPoint>({ xPct: 50, yPct: 50 });
  const [gyroEnabled, setGyroEnabled] = useState(true);
  const gyroBaselineRef = useRef<{ beta: number; gamma: number } | null>(null);
  const lastGyroAtRef = useRef(0);
  const [hintVisible, setHintVisible] = useState(true);

  // Active gesture tracking (distinguish finger drag aim vs tap-to-fire)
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

  // Live combat state (per-slot ammo so swapping guns keeps each magazine intact)
  const [ammoBySlot, setAmmoBySlot] = useState<[number, number]>(() => {
    const init = getWeaponLoadout(profile);
    return [PVP_WEAPONS[init[0]].magSize, PVP_WEAPONS[init[1]].magSize];
  });
  const ammo = ammoBySlot[activeSlot];
  const [reloading, setReloading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [fireCount, setFireCount] = useState(0);
  const [firePressed, setFirePressed] = useState(false);
  const [shieldReadyAt, setShieldReadyAt] = useState(0);
  const [hitFlash, setHitFlash] = useState(0);
  const [headshotBannerId, setHeadshotBannerId] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [hitmarker, setHitmarker] = useState<'none' | 'normal' | 'crit' | 'blocked'>('none');
  const [recoil, setRecoil] = useState(false);
  const [pops, setPops] = useState<DamagePop[]>([]);
  const [pulses, setPulses] = useState<ShotPulse[]>([]);
  const [sparkBursts, setSparkBursts] = useState<SparkBurst[]>([]);
  const [tracers, setTracers] = useState<TracerBurst[]>([]);
  const [shells, setShells] = useState<ShellEject[]>([]);
  const [rawPersonRect, setRawPersonRect] = useState<ScreenRect | null>(null);
  const [oppDamagedFlash, setOppDamagedFlash] = useState(false);
  const headshotTimerRef = useRef<number | null>(null);

  // Throwables: Frag Grenades (BOM) & PUBG Smoke Gas Canisters (GAS)
  const [fragCount, setFragCount] = useState(2);
  const [smokeCount, setSmokeCount] = useState(2);
  const [throwCooldown, setThrowCooldown] = useState(false);
  const [flights, setFlights] = useState<ActiveThrowableFlight[]>([]);
  const [explosions, setExplosions] = useState<ActiveFragExplosion[]>([]);
  const [smokes, setSmokes] = useState<ActiveSmokeCloud[]>([]);
  const [activeThrow, setActiveThrow] = useState<ActiveThrowHandAnim | null>(null);
  const [throwPreview, setThrowPreview] = useState<ThrowAimPreview | null>(null);
  const [holdingThrow, setHoldingThrow] = useState<ThrowableKind | null>(null);
  const activeThrowRef = useRef<ActiveThrowHandAnim | null>(null);
  const holdingThrowRef = useRef<ThrowableKind | null>(null);
  const throwPreviewRef = useRef<ThrowAimPreview | null>(null);
  const throwTargetRef = useRef<{
    kind: ThrowableKind;
    handFromX: number;
    handFromY: number;
    toXPct: number;
    toYPct: number;
    arcPeakPct: number;
    depthScale: number;
  } | null>(null);
  const prevOppThrowsRef = useRef<Record<string, number>>({});
  const lastPoisonTickRef = useRef(0);
  const throwTimersRef = useRef<number[]>([]);
  const fireBtnPointerRef = useRef<number | null>(null);

  const [preCountdown, setPreCountdown] = useState<number | null>(null);
  const [voting, setVoting] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const prevHitAtRef = useRef(0);
  const prevOppHitAtRef = useRef(0);
  const prevOppShotAtRef = useRef(0);
  const lastPersonSeenMsRef = useRef(0);
  const lastFireMsRef = useRef(0);
  const loadoutRef = useRef<[PvpWeaponId, PvpWeaponId]>(loadout);
  const activeSlotRef = useRef<0 | 1>(activeSlot);
  const ammoBySlotRef = useRef<[number, number]>(ammoBySlot);
  const ammoRef = useRef(ammo);
  const reloadingRef = useRef(false);
  const reloadTimerRef = useRef<number | null>(null);
  const holdFireTimerRef = useRef<number | null>(null);
  const autoFireTimerRef = useRef<number | null>(null);
  const autoFiringRef = useRef(false);
  const selectedWeaponRef = useRef<PvpWeaponId>(selectedWeapon);
  const handleFireRef = useRef<() => Promise<void>>(async () => {});
  const rewardedMatchRef = useRef<string | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);
  const popIdRef = useRef(1);
  const vfxIdRef = useRef(1);
  const keysRef = useRef<Set<string>>(new Set());
  const [personLockMode, setPersonLockMode] = useState<'none' | 'body' | 'head'>('none');
  const personLockModeRef = useRef<'none' | 'body' | 'head'>('none');
  const rawPersonRectRef = useRef<ScreenRect | null>(null);
  rawPersonRectRef.current = rawPersonRect;
  const digitalScaleRef = useRef(1);
  digitalScaleRef.current = digitalScale;

  const setActiveAmmo = useCallback((nextVal: number) => {
    const slot = activeSlotRef.current;
    ammoRef.current = nextVal;
    const nextPair: [number, number] = [ammoBySlotRef.current[0], ammoBySlotRef.current[1]];
    nextPair[slot] = nextVal;
    ammoBySlotRef.current = nextPair;
    setAmmoBySlot(nextPair);
  }, []);

  const stopAutoFire = useCallback(() => {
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
    autoFiringRef.current = false;
    soundEngine.stopGunshot();
  }, []);

  const triggerShake = useCallback(() => {
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
      shakeRafRef.current = null;
    }
    setShaking(false);
    shakeRafRef.current = window.requestAnimationFrame(() => {
      shakeRafRef.current = null;
      setShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setShaking(false);
        shakeTimerRef.current = null;
      }, 190);
    });
  }, []);

  const updateAim = useCallback((next: AimPoint) => {
    const clamped = clampAim(next.xPct, next.yPct);
    aimPosRef.current = clamped;
    setAimPos(clamped);
  }, []);

  const clearPersonLock = useCallback(() => {
    if (personLockModeRef.current !== 'none') {
      personLockModeRef.current = 'none';
      setPersonLockMode('none');
    }
  }, []);

  const recenterTarget = useCallback(() => {
    clearPersonLock();
    gyroBaselineRef.current = null;
    updateAim({ xPct: 50, yPct: 50 });
  }, [clearPersonLock, updateAim]);

  useEffect(() => {
    ammoBySlotRef.current = ammoBySlot;
    ammoRef.current = ammoBySlot[activeSlot];
  }, [ammoBySlot, activeSlot]);

  useEffect(() => {
    reloadingRef.current = reloading;
  }, [reloading]);

  useEffect(() => {
    loadoutRef.current = loadout;
    activeSlotRef.current = activeSlot;
    selectedWeaponRef.current = loadout[activeSlot];
  }, [loadout, activeSlot]);

  useEffect(() => {
    if (armoryOpen) stopAutoFire();
  }, [armoryOpen, stopAutoFire]);

  // Auto-hide gesture hint after 7 seconds of active battle
  useEffect(() => {
    if (preCountdown !== null || !match || match.status !== 'active') return;
    const t = window.setTimeout(() => setHintVisible(false), 7000);
    return () => window.clearTimeout(t);
  }, [match, preCountdown]);

  const clearReloadTimer = useCallback(() => {
    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
  }, []);

  const pushPop = useCallback(
    (text: string, color: string, xPct?: number, yPct?: number) => {
      const id = popIdRef.current++;
      const px = xPct ?? aimPosRef.current.xPct;
      const py = yPct ?? aimPosRef.current.yPct;
      setPops((p) => [...p.slice(-3), { id, text, color, xPct: px, yPct: py }]);
      window.setTimeout(() => {
        setPops((p) => p.filter((x) => x.id !== id));
      }, 850);
    },
    []
  );

  const spawnShotPulse = useCallback((xPct: number, yPct: number, hit: boolean) => {
    const id = vfxIdRef.current++;
    setPulses((prev) => [...prev.slice(-3), { id, xPct, yPct, hit }]);
    window.setTimeout(() => {
      setPulses((prev) => prev.filter((p) => p.id !== id));
    }, 260);

    const w = PVP_WEAPONS[selectedWeaponRef.current];
    const tracerId = vfxIdRef.current++;
    const angles =
      w.id === 'shotgun'
        ? [-9, -5, -1.8, 1.8, 5, 9]
        : [(Math.random() - 0.5) * 1.4];
    setTracers((prev) => [
      ...prev.slice(-5),
      {
        id: tracerId,
        angles,
        color: w.tracerColor,
        glow: w.tracerGlow,
        widthPx: w.tracerWidthPx,
        fromXPct: scopeActiveRef.current ? xPct : 62,
        fromYPct: scopeActiveRef.current ? Math.min(96, yPct + 38) : 76,
        toXPct: xPct,
        toYPct: yPct,
        weaponId: w.id,
      },
    ]);
    const shellId = vfxIdRef.current++;
    setShells((prev) => [
      ...prev.slice(-4),
      { id: shellId, color: w.shellColor, isShotgun: w.id === 'shotgun' },
    ]);
    window.setTimeout(() => {
      setTracers((prev) => prev.filter((t) => t.id !== tracerId));
    }, 170);
    window.setTimeout(() => {
      setShells((prev) => prev.filter((s) => s.id !== shellId));
    }, 480);
  }, []);

  const triggerHeadshotBanner = useCallback(() => {
    if (headshotTimerRef.current !== null) {
      window.clearTimeout(headshotTimerRef.current);
      headshotTimerRef.current = null;
    }
    setHeadshotBannerId((n) => n + 1);
    headshotTimerRef.current = window.setTimeout(() => {
      setHeadshotBannerId(0);
      headshotTimerRef.current = null;
    }, 1260);
  }, []);

  const spawnSparkBurst = useCallback((xPct: number, yPct: number) => {
    const id = vfxIdRef.current++;
    setSparkBursts((prev) => [...prev.slice(-3), { id, xPct, yPct }]);
    window.setTimeout(() => {
      setSparkBursts((prev) => prev.filter((s) => s.id !== id));
    }, 520);
  }, []);

  const applyCameraZoom = useCallback(
    (nextZoomRaw: number, forceMax?: number) => {
      const cap = forceMax ?? maxAllowedZoom;
      const clamped = Math.max(1, Math.min(cap, Number(nextZoomRaw.toFixed(2))));
      zoomRef.current = clamped;
      setZoom(clamped);

      // Re-clamp pan offset so no black edge ever appears around zoomed video
      const nextDigital = scopeActiveRef.current ? 1.18 : Math.max(1.18, clamped);
      if (typeof window !== 'undefined') {
        const maxPanX = ((nextDigital - 1) * window.innerWidth) / 2;
        const maxPanY = ((nextDigital - 1) * window.innerHeight) / 2;
        const clampedPan = {
          x: Math.max(-maxPanX, Math.min(maxPanX, panRef.current.x)),
          y: Math.max(-maxPanY, Math.min(maxPanY, panRef.current.y)),
        };
        panRef.current = clampedPan;
        setPan(clampedPan);
      }
    },
    [maxAllowedZoom]
  );

  const clampAndSetPan = useCallback(
    (nextX: number, nextY: number) => {
      const vwNow = typeof window !== 'undefined' ? window.innerWidth : 800;
      const vhNow = typeof window !== 'undefined' ? window.innerHeight : 400;
      const maxPanX = ((digitalScale - 1) * vwNow) / 2;
      const maxPanY = ((digitalScale - 1) * vhNow) / 2;
      const clamped = {
        x: Math.max(-maxPanX, Math.min(maxPanX, nextX)),
        y: Math.max(-maxPanY, Math.min(maxPanY, nextY)),
      };
      panRef.current = clamped;
      setPan(clamped);
    },
    [digitalScale]
  );

  // Smooth aim-linked camera follow: moving target smoothly pans the live camera + optical lens in lockstep
  useEffect(() => {
    let rafId = 0;
    let lastPerf = performance.now();
    let lastPush = 0;

    const step = (nowPerf: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (nowPerf - lastPerf) / 1000));
      lastPerf = nowPerf;
      const vwNow = Math.max(1, window.innerWidth);
      const vhNow = Math.max(1, window.innerHeight);
      const curScale = digitalScaleRef.current;
      const ox = Math.max(-1, Math.min(1, (aimPosRef.current.xPct - 50) / 44));
      const oy = Math.max(-1, Math.min(1, (aimPosRef.current.yPct - 50) / 36));
      const maxX = Math.max(0, ((curScale - 1) * vwNow) / 2) * 0.9;
      const maxY = Math.max(0, ((curScale - 1) * vhNow) / 2) * 0.9;
      const tx = -ox * maxX;
      const ty = -oy * maxY;
      const k = 1 - Math.exp(-dtSec * 12);
      const nx = panRef.current.x + (tx - panRef.current.x) * k;
      const ny = panRef.current.y + (ty - panRef.current.y) * k;
      const moved = Math.hypot(nx - panRef.current.x, ny - panRef.current.y) > 0.08;
      panRef.current = { x: nx, y: ny };
      if (moved && nowPerf - lastPush >= 16) {
        lastPush = nowPerf;
        setPan({ x: nx, y: ny });
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const computeMappedPersonRect = useCallback(
    (raw: ScreenRect | null, scale: number, p: { x: number; y: number }): ScreenRect | null => {
      if (!raw) return null;
      const vwNow = typeof window !== 'undefined' ? window.innerWidth : 800;
      const vhNow = typeof window !== 'undefined' ? window.innerHeight : 400;
      const left = (raw.left - vwNow / 2) * scale + vwNow / 2 + p.x;
      const top = (raw.top - vhNow / 2) * scale + vhNow / 2 + p.y;
      const width = raw.width * scale;
      const height = raw.height * scale;
      return {
        left,
        top,
        width,
        height,
        centerX: left + width / 2,
        centerY: top + height / 2,
      };
    },
    []
  );

  const snapAimToPersonRect = useCallback(
    (rect: ScreenRect, zone: 'body' | 'head') => {
      const vwNow = Math.max(1, window.innerWidth);
      const vhNow = Math.max(1, window.innerHeight);
      const head = getPersonHeadEllipse(rect);
      const targetX = zone === 'head' ? head.centerX : rect.centerX;
      const targetY = zone === 'head' ? head.centerY : rect.top + rect.height * 0.46;
      const sc = digitalScaleRef.current;

      if (scopeActiveRef.current && sc > 1.04) {
        clampAndSetPan(
          panRef.current.x + (vwNow / 2 - targetX),
          panRef.current.y + (vhNow / 2 - targetY)
        );
        updateAim({ xPct: 50, yPct: 50 });
        return { xPct: 50, yPct: 50 };
      }

      updateAim({
        xPct: (targetX / vwNow) * 100,
        yPct: (targetY / vhNow) * 100,
      });
      return aimPosRef.current;
    },
    [clampAndSetPan, updateAim]
  );

  const stopCamera = useCallback(() => {
    hwZoomCapsRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(
    async (desired: 'environment' | 'user') => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('denied');
        return;
      }
      setCameraState('starting');
      stopCamera();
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

        // Read optional hardware camera zoom range (Android Chrome rear/front lenses)
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min?: number; max?: number };
          };
          if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
            hwZoomCapsRef.current = {
              min: Math.max(1, caps.zoom.min ?? 1),
              max: caps.zoom.max,
            };
          }
        }
        setZoom(1);
        zoomRef.current = 1;
        panRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
      } catch {
        setCameraState('denied');
      }
    },
    [stopCamera]
  );

  // Fullscreen landscape + live camera + on-device real-person detector
  useEffect(() => {
    void requestLandscapeFullscreen();
    void startCamera(facingMode);
    let cancelled = false;
    void (async () => {
      try {
        const model = await loadObjectScanner();
        if (!cancelled) {
          modelRef.current = model;
          setScannerReady(true);
        }
      } catch {
        // Retry allowed by leaving/re-entering if model fails to load
      }
    })();
    return () => {
      cancelled = true;
      clearReloadTimer();
      stopAutoFire();
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      if (shakeRafRef.current !== null) {
        window.cancelAnimationFrame(shakeRafRef.current);
      }
      if (headshotTimerRef.current !== null) {
        window.clearTimeout(headshotTimerRef.current);
      }
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guarantee active camera stream stays attached to <video> across match state transitions
  useEffect(() => {
    if (
      cameraState === 'live' &&
      streamRef.current &&
      videoRef.current &&
      videoRef.current.srcObject !== streamRef.current
    ) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraState, match?.status, match?.matchId]);

  // Subscribe to PvP match
  useEffect(() => {
    prevHitAtRef.current = 0;
    prevOppHitAtRef.current = 0;
    prevOppShotAtRef.current = 0;
    prevOppThrowsRef.current = {};
    throwTimersRef.current.forEach((t) => window.clearTimeout(t));
    throwTimersRef.current = [];
    clearReloadTimer();
    stopAutoFire();
    const initLoadout = getWeaponLoadout(profile);
    const eq = getEquippedWeapon(profile);
    const initSlot: 0 | 1 = initLoadout[0] === eq ? 0 : initLoadout[1] === eq ? 1 : 0;
    const initAmmo: [number, number] = [
      PVP_WEAPONS[initLoadout[0]].magSize,
      PVP_WEAPONS[initLoadout[1]].magSize,
    ];
    loadoutRef.current = initLoadout;
    activeSlotRef.current = initSlot;
    ammoBySlotRef.current = initAmmo;
    selectedWeaponRef.current = initLoadout[initSlot];
    ammoRef.current = initAmmo[initSlot];
    setLoadout(initLoadout);
    setActiveSlot(initSlot);
    setAmmoBySlot(initAmmo);
    setFragCount(2);
    setSmokeCount(2);
    setFlights([]);
    setExplosions([]);
    setSmokes([]);
    setReloading(false);
    setSyncError(null);
    return subscribePvpMatch(
      matchId,
      (m) => {
        setMatch(m);
        if (m && m.status === 'active') {
          let aliveA = 0;
          let aliveB = 0;
          m.playerIds.forEach((pid, idx) => {
            const p = m.players[pid];
            if (!p || p.hp <= 0) return;
            const t = p.team ?? (idx % 2 === 0 ? 'A' : 'B');
            if (t === 'A') aliveA += 1;
            else aliveB += 1;
          });
          if (aliveA === 0 || aliveB === 0) {
            void finalizePvpElimination(m);
          }
        }
        if (m && m.status === 'ended' && m.nextMatchId) {
          onSwitchMatch(m.nextMatchId);
        }
      },
      (msg) => setSyncError(msg)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearReloadTimer, matchId, onSwitchMatch, stopAutoFire]);

  // Synchronize YOU WIN / YOU LOSE reveal instant across both mobiles using server timestamp
  useEffect(() => {
    if (!match || match.status !== 'ended') return;
    if (outcomeReadyMatchId === match.matchId) return;
    stopAutoFire();
    clearReloadTimer();
    soundEngine.stopGunshot();
    const delayMs = getOutcomeRevealDelayMs(match);
    if (delayMs <= 0) {
      setOutcomeReadyMatchId(match.matchId);
      return;
    }
    const timer = window.setTimeout(() => {
      setOutcomeReadyMatchId(match.matchId);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [clearReloadTimer, match, outcomeReadyMatchId, stopAutoFire]);

  // Immediately lock weapon audio & auto-fire the moment our HP drops to 0 (losing/eliminated mobile)
  useEffect(() => {
    const myHp = match?.players[authUser.uid]?.hp;
    if (myHp !== undefined && myHp <= 0) {
      stopAutoFire();
      clearReloadTimer();
      soundEngine.stopGunshot();
    }
  }, [authUser.uid, clearReloadTimer, match, stopAutoFire]);

  // Award PvP coin reward once per completed match (win/lose sound plays synced inside MatchOutcomeOverlay)
  useEffect(() => {
    if (!match || match.status !== 'ended') return;
    if (rewardedMatchRef.current === match.matchId) return;
    rewardedMatchRef.current = match.matchId;
    stopAutoFire();
    const myPlayerTeam = match.players[authUser.uid]?.team ?? 'A';
    const isTie = match.winnerId === 'tie' || match.winnerTeam === 'tie';
    const iWon =
      !isTie &&
      (match.winnerTeam
        ? match.winnerTeam === myPlayerTeam
        : match.winnerId === authUser.uid);
    const reward = isTie ? PVP_TIE_COINS : iWon ? PVP_WIN_COINS : PVP_PLAY_COINS;
    onAwardMatchCoins(reward, iWon);
  }, [authUser.uid, match, onAwardMatchCoins, stopAutoFire]);

  // Sync initial preferred sound/caliber profile to Firestore once match loads
  useEffect(() => {
    if (!match || match.status !== 'active') return;
    const me = match.players[authUser.uid];
    if (me && me.weaponId !== selectedWeapon) {
      void selectPvpWeapon(match.matchId, selectedWeapon);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.matchId]);

  // Trigger blood vignette, shake, pain audio & vibration when WE get hit
  useEffect(() => {
    if (!match) return;
    const me = match.players[authUser.uid];
    if (!me) return;
    if (prevHitAtRef.current > 0 && me.lastHitAtMs > prevHitAtRef.current) {
      setHitFlash((n) => n + 1);
      triggerShake();
      soundEngine.playPlayerHitPain();
      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate(me.lastHitCrit ? [95, 35, 70] : [55, 25, 35]);
      }
      if (me.lastHitDamage > 0) {
        pushPop(
          me.lastHitCrit ? `-${me.lastHitDamage} HIT!` : `-${me.lastHitDamage}`,
          '#EF4444',
          50,
          24
        );
      }
      window.setTimeout(() => setHitFlash(0), 520);
    }
    prevHitAtRef.current = me.lastHitAtMs;
  }, [match, authUser.uid, pushPop, settings.vibrationEnabled, triggerShake]);

  // Play opponent's shot audio & flash their health bar when damaged
  useEffect(() => {
    if (!match) return;
    const enemyId = match.playerIds.find((id) => id !== authUser.uid);
    const enemy = enemyId ? match.players[enemyId] : undefined;
    if (!enemy) return;

    if (prevOppShotAtRef.current > 0 && enemy.lastShotAtMs > prevOppShotAtRef.current) {
      const oppGun: PvpWeaponId = isValidPvpWeaponId(enemy.lastShotWeapon)
        ? enemy.lastShotWeapon
        : isValidPvpWeaponId(enemy.weaponId)
        ? enemy.weaponId
        : 'rifle';
      soundEngine.playGunshot(oppGun);
    }
    prevOppShotAtRef.current = enemy.lastShotAtMs;

    if (prevOppHitAtRef.current > 0 && enemy.lastHitAtMs > prevOppHitAtRef.current) {
      setOppDamagedFlash(true);
      window.setTimeout(() => setOppDamagedFlash(false), 300);
    }
    prevOppHitAtRef.current = enemy.lastHitAtMs;

    // Live multiplayer sync for opponent Frag Bomb & PUBG Smoke Gas throws!
    match.playerIds.forEach((pid) => {
      if (pid === authUser.uid) return;
      const p = match.players[pid];
      if (!p || !p.lastThrowAtMs || !p.lastThrowType) return;
      const prevSeen = prevOppThrowsRef.current[pid] ?? 0;
      if (prevSeen === 0) {
        prevOppThrowsRef.current[pid] = p.lastThrowAtMs;
        return;
      }
      if (p.lastThrowAtMs <= prevSeen) return;
      prevOppThrowsRef.current[pid] = p.lastThrowAtMs;

      const tx = typeof p.lastThrowX === 'number' ? p.lastThrowX : 50;
      const ty = typeof p.lastThrowY === 'number' ? p.lastThrowY : 50;
      if (p.lastThrowType === 'frag') {
        const expId = vfxIdRef.current++;
        const dt = window.setTimeout(() => {
          soundEngine.playFragExplosion();
          triggerShake();
          setExplosions((prev) => [...prev.slice(-2), { id: expId, xPct: tx, yPct: ty, startedAtMs: Date.now() }]);
          const rm = window.setTimeout(() => {
            setExplosions((prev) => prev.filter((ex) => ex.id !== expId));
          }, FRAG_EXPLOSION_VISUAL_MS);
          throwTimersRef.current.push(rm);
        }, FRAG_FLIGHT_MS + 180);
        throwTimersRef.current.push(dt);
      } else if (p.lastThrowType === 'smoke') {
        const dt = window.setTimeout(() => {
          soundEngine.playSmokePopAndHiss();
          const sid = vfxIdRef.current++;
          const now = Date.now();
          setSmokes((prev) => [
            ...prev.slice(-2),
            { id: sid, xPct: tx, yPct: ty, radiusPct: 26, startedAtMs: now, endsAtMs: now + SMOKE_CLOUD_DURATION_MS },
          ]);
          const rm = window.setTimeout(() => {
            setSmokes((prev) => prev.filter((s) => s.id !== sid));
          }, SMOKE_CLOUD_DURATION_MS + 100);
          throwTimersRef.current.push(rm);
        }, SMOKE_FLIGHT_MS);
        throwTimersRef.current.push(dt);
      }
    });
  }, [match, authUser.uid, triggerShake]);

  // Gradual poison gas HP drain for opponents caught inside my green poison cloud
  useEffect(() => {
    if (!match || match.status !== 'active' || smokes.length === 0) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      if (now - lastPoisonTickRef.current < 1050) return;
      const myClouds = smokes.filter((s) => s.ownerIsMe && now < s.endsAtMs);
      if (myClouds.length === 0) return;
      const liveRect = computeMappedPersonRect(
        rawPersonRectRef.current,
        digitalScaleRef.current,
        panRef.current
      );
      if (!liveRect) return;
      const vwNow = Math.max(1, window.innerWidth);
      const vhNow = Math.max(1, window.innerHeight);
      const pxPct = (liveRect.centerX / vwNow) * 100;
      const pyPct = (liveRect.centerY / vhNow) * 100;
      const inside = myClouds.some(
        (s) => Math.hypot(pxPct - s.xPct, pyPct - s.yPct) <= s.radiusPct + 4
      );
      if (!inside) return;
      lastPoisonTickRef.current = now;
      void applyPvpFragDamage(match.matchId, 8, match).then((res) => {
        if (res.hit) {
          setHitmarker('normal');
          window.setTimeout(() => setHitmarker('none'), 180);
          pushPop(
            `-${res.damage}`,
            '#4ADE80',
            pxPct,
            Math.max(14, pyPct - 6)
          );
        }
      });
    }, 520);
    return () => window.clearInterval(id);
  }, [computeMappedPersonRect, match, pushPop, smokes]);

  // Pre-match countdown (no time limit during battle — last standing wins!)
  useEffect(() => {
    if (!match) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now < match.startAtMs) {
        setPreCountdown(Math.max(1, Math.ceil((match.startAtMs - now) / 1000)));
        return;
      }
      setPreCountdown(null);
    }, 200);
    return () => window.clearInterval(id);
  }, [match]);

  // Real-time camera person detection (raw camera coordinates; scaled below for digital zoom)
  useEffect(() => {
    if (cameraState !== 'live' || !scannerReady || !match || match.status !== 'active') {
      setRawPersonRect(null);
      return;
    }
    let running = false;
    const id = window.setInterval(async () => {
      if (running || !modelRef.current || !videoRef.current) return;
      running = true;
      try {
        const people = await detectPeople(modelRef.current, videoRef.current, 0.32);
        if (people.length > 0) {
          lastPersonSeenMsRef.current = Date.now();
          setRawPersonRect(
            mapBboxToCoverScreen(
              people[0].bbox,
              videoRef.current.videoWidth,
              videoRef.current.videoHeight,
              window.innerWidth,
              window.innerHeight,
              facingMode === 'user'
            )
          );
        } else if (Date.now() - lastPersonSeenMsRef.current > 950) {
          setRawPersonRect(null);
        }
      } catch {
        // ignore transient frame error
      } finally {
        running = false;
      }
    }, 220);
    return () => window.clearInterval(id);
  }, [cameraState, facingMode, match, scannerReady]);

  // Continuously track locked real person as they move in camera view
  useEffect(() => {
    const mode = personLockModeRef.current;
    if (mode === 'none') return;
    if (!rawPersonRect) {
      clearPersonLock();
      return;
    }
    const mapped = computeMappedPersonRect(
      rawPersonRect,
      digitalScaleRef.current,
      panRef.current
    );
    if (mapped) {
      snapAimToPersonRect(mapped, mode);
    }
  }, [clearPersonLock, computeMappedPersonRect, digitalScale, rawPersonRect, snapAimToPersonRect]);

  // Mobile tilt / gyroscope gesture aiming (auto-works on Android Chrome)
  useEffect(() => {
    if (!gyroEnabled || !match || match.status !== 'active' || preCountdown !== null) {
      gyroBaselineRef.current = null;
      return;
    }

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      const now = Date.now();
      if (now - lastGyroAtRef.current < 32) return;
      lastGyroAtRef.current = now;

      // Skip tilt nudge while user is actively dragging with a finger or locked onto a person
      if (
        (gestureRef.current.pointerId !== null && gestureRef.current.moved) ||
        personLockModeRef.current !== 'none'
      ) {
        gyroBaselineRef.current = { beta: e.beta, gamma: e.gamma };
        return;
      }

      if (!gyroBaselineRef.current) {
        gyroBaselineRef.current = { beta: e.beta, gamma: e.gamma };
        return;
      }

      const dBeta = e.beta - gyroBaselineRef.current.beta;
      const dGamma = e.gamma - gyroBaselineRef.current.gamma;
      const angle = window.screen?.orientation?.angle ?? 0;

      let deltaX = 0;
      let deltaY = 0;
      if (angle === 90) {
        deltaX = dBeta * 0.42;
        deltaY = -dGamma * 0.42;
      } else if (angle === 270 || angle === -90) {
        deltaX = -dBeta * 0.42;
        deltaY = dGamma * 0.42;
      } else {
        deltaX = dGamma * 0.42;
        deltaY = dBeta * 0.42;
      }

      // Update baseline smoothly so small natural hand drift doesn't pin target to an edge
      gyroBaselineRef.current = {
        beta: gyroBaselineRef.current.beta + dBeta * 0.08,
        gamma: gyroBaselineRef.current.gamma + dGamma * 0.08,
      };

      // Smoothly reduce aim speed when zoomed in so sniper shots stay rock-steady
      const zoomDamp = 1 / Math.min(3.2, 0.72 + zoomRef.current * 0.35);
      if (Math.abs(deltaX) > 0.08 || Math.abs(deltaY) > 0.08) {
        updateAim({
          xPct: aimPosRef.current.xPct + deltaX * zoomDamp,
          yPct: aimPosRef.current.yPct + deltaY * zoomDamp,
        });
      }
    };

    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [gyroEnabled, match, preCountdown, updateAim]);

  const handleToggleGyro = useCallback(async () => {
    soundEngine.playTap();
    if (gyroEnabled) {
      setGyroEnabled(false);
      return;
    }
    const ev = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission | undefined;
    if (ev && typeof ev.requestPermission === 'function') {
      try {
        const res = await ev.requestPermission();
        if (res !== 'granted') return;
      } catch {
        return;
      }
    }
    gyroBaselineRef.current = null;
    setGyroEnabled(true);
  }, [gyroEnabled]);

  // Keyboard target aiming support on desktop (WASD / Arrow keys)
  useEffect(() => {
    if (!match || match.status !== 'active') return;
    const id = window.setInterval(() => {
      let dx = 0;
      let dy = 0;
      if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) dx -= 2.2;
      if (keysRef.current.has('d') || keysRef.current.has('arrowright')) dx += 2.2;
      if (keysRef.current.has('w') || keysRef.current.has('arrowup')) dy -= 2.2;
      if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) dy += 2.2;
      if (dx !== 0 || dy !== 0) {
        clearPersonLock();
        updateAim({
          xPct: aimPosRef.current.xPct + dx,
          yPct: aimPosRef.current.yPct + dy,
        });
      }
    }, 32);
    return () => window.clearInterval(id);
  }, [clearPersonLock, match, updateAim]);

  const syncScopeForWeapon = useCallback(
    (weaponId: PvpWeaponId) => {
      const nextHasScope = hasScopeAttached(profile, weaponId);
      if (!nextHasScope && scopeActiveRef.current) {
        scopeActiveRef.current = false;
        setScopeActive(false);
        panRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
        applyCameraZoom(1, 1);
      } else if (nextHasScope && scopeActiveRef.current) {
        const nextMax = PVP_WEAPONS[weaponId].scopeMaxZoom;
        applyCameraZoom(Math.min(zoomRef.current, nextMax), nextMax);
      }
    },
    [applyCameraZoom, profile]
  );

  const handleSwitchSlot = useCallback(
    (slot: 0 | 1) => {
      if (slot === activeSlotRef.current) return;
      clearReloadTimer();
      stopAutoFire();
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
      syncScopeForWeapon(nextWeaponId);
      onEquipWeapon(nextWeaponId);
      if (match && match.status === 'active') {
        void selectPvpWeapon(match.matchId, nextWeaponId);
      }
    },
    [clearReloadTimer, match, onEquipWeapon, stopAutoFire, syncScopeForWeapon]
  );

  const handleAssignSlot = useCallback(
    (slot: 0 | 1, weaponId: PvpWeaponId) => {
      if (!unlockedWeapons.includes(weaponId)) return;
      clearReloadTimer();
      stopAutoFire();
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
      lastFireMsRef.current = 0;
      syncScopeForWeapon(nextLoadout[slot]);
      onEquipWeapon(nextLoadout[slot]);
      if (match && match.status === 'active') {
        void selectPvpWeapon(match.matchId, nextLoadout[slot]);
      }
    },
    [clearReloadTimer, match, onEquipWeapon, profile, stopAutoFire, syncScopeForWeapon, unlockedWeapons]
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
      // Snap crosshair to center and jump straight to the gun scope's exact magnification (2×/3×/4×/6×/8×)
      updateAim({ xPct: 50, yPct: 50 });
      applyCameraZoom(weaponScopeMaxZoom, weaponScopeMaxZoom);
    } else {
      panRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
      applyCameraZoom(1, 1);
    }
  }, [activeWeapon.scopeLabel, applyCameraZoom, pushPop, stopAutoFire, updateAim, weaponHasScope, weaponScopeMaxZoom]);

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

  const me = match?.players[authUser.uid];
  const myTeam = me?.team ?? 'A';
  const formatLabel =
    match?.teamFormat ??
    ((match?.playerIds.length ?? 2) >= 6
      ? '4v4'
      : (match?.playerIds.length ?? 2) >= 3
      ? '2v2'
      : '1v1');
  const enemyPlayers = match
    ? match.playerIds
        .map((id) => match.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p && p.uid !== authUser.uid && (p.team ?? (p.uid === match.playerIds[0] ? 'A' : 'B')) !== myTeam))
    : [];
  const teamAAlive = match
    ? match.playerIds.filter((id, idx) => {
        const p = match.players[id];
        return p && (p.team ?? (idx % 2 === 0 ? 'A' : 'B')) === 'A' && p.hp > 0;
      }).length
    : 1;
  const teamBAlive = match
    ? match.playerIds.filter((id, idx) => {
        const p = match.players[id];
        return p && (p.team ?? (idx % 2 === 0 ? 'A' : 'B')) === 'B' && p.hp > 0;
      }).length
    : 1;
  const opp =
    enemyPlayers.find((p) => p.hp > 0) ??
    enemyPlayers[0] ??
    match?.players[match.playerIds.find((id) => id !== authUser.uid) ?? ''];

  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 400;

  // Map raw camera person bounds through CSS digitalScale + pan so lock box, HP bar & blood align pixel-perfectly
  const personRect: ScreenRect | null = rawPersonRect
    ? (() => {
        const left = (rawPersonRect.left - vw / 2) * digitalScale + vw / 2 + pan.x;
        const top = (rawPersonRect.top - vh / 2) * digitalScale + vh / 2 + pan.y;
        const width = rawPersonRect.width * digitalScale;
        const height = rawPersonRect.height * digitalScale;
        return {
          left,
          top,
          width,
          height,
          centerX: left + width / 2,
          centerY: top + height / 2,
        };
      })()
    : null;

  const aimPxX = (aimPos.xPct / 100) * vw;
  const aimPxY = (aimPos.yPct / 100) * vh;

  const personLocked =
    personRect !== null &&
    isPointInRect(aimPxX, aimPxY, personRect, activeWeapon.aimTolerancePx);
  const headLocked =
    personRect !== null &&
    isPointInHeadZone(aimPxX, aimPxY, personRect, 8);

  const canPlayerFire = Boolean(
    match &&
      match.status === 'active' &&
      me &&
      me.hp > 0 &&
      teamAAlive > 0 &&
      teamBAlive > 0 &&
      preCountdown === null &&
      !armoryOpen
  );

  const handleFire = useCallback(async () => {
    if (!canPlayerFire || !match) return;
    if (reloadingRef.current || activeThrowRef.current) return;

    const now = Date.now();
    if (now - lastFireMsRef.current < activeWeapon.fireIntervalMs) return;

    if (ammoRef.current <= 0) {
      soundEngine.playEmptyClick();
      triggerReload();
      return;
    }

    lastFireMsRef.current = now;
    const nextAmmo = ammoRef.current - 1;
    setActiveAmmo(nextAmmo);

    const shotX = aimPosRef.current.xPct;
    const shotY = aimPosRef.current.yPct;
    const pxX = (shotX / 100) * window.innerWidth;
    const pxY = (shotY / 100) * window.innerHeight;
    const livePersonRect = computeMappedPersonRect(
      rawPersonRectRef.current,
      digitalScaleRef.current,
      panRef.current
    );
    const hitRealPerson =
      livePersonRect !== null &&
      isPointInRect(pxX, pxY, livePersonRect, activeWeapon.aimTolerancePx);
    const critHit =
      livePersonRect !== null &&
      isPointInHeadZone(pxX, pxY, livePersonRect, 8);

    // Unlock audio on user gesture, play weapon sound + reticle recoil pulse
    soundEngine.unlock();
    soundEngine.playGunshot(activeWeapon.id, autoFiringRef.current);
    spawnShotPulse(shotX, shotY, hitRealPerson);
    setRecoil(true);
    setFireCount((n) => n + 1);
    if (activeWeapon.shakeIntensity >= 5) {
      triggerShake();
    }
    window.setTimeout(() => setRecoil(false), Math.min(180, activeWeapon.fireIntervalMs * 0.85));

    if (settings.vibrationEnabled && navigator.vibrate) {
      navigator.vibrate(
        hitRealPerson
          ? activeWeapon.id === 'sniper' || activeWeapon.id === 'shotgun'
            ? 55
            : 28
          : 12
      );
    }

    if (nextAmmo <= 0) {
      stopAutoFire();
      const emptyWeaponId = activeWeapon.id;
      window.setTimeout(() => triggerReload(emptyWeaponId), 140);
    }

    const oppCurrentlyShielded = Boolean(opp && opp.shieldUntilMs > now);
    let playedLocalImpact = false;
    let playedHeadshotCallout = false;
    if (hitRealPerson) {
      playedLocalImpact = true;
      if (oppCurrentlyShielded) {
        window.setTimeout(() => soundEngine.playShieldDeflect(), 42);
        spawnSparkBurst(shotX, shotY);
        setHitmarker('blocked');
      } else {
        // PvP (1v1/2v2/4v4): clean non-blood hit tick (blood splatters & flesh sound are Zombie-only)
        window.setTimeout(() => soundEngine.playPvpHitTick(critHit), 42);
        if (critHit) {
          playedHeadshotCallout = true;
          window.setTimeout(() => soundEngine.playHeadshotVoice(), 110);
          triggerHeadshotBanner();
        }
        setHitmarker(critHit ? 'crit' : 'normal');
      }
      window.setTimeout(() => setHitmarker('none'), 210);
    }

    const res = await firePvpShot(
      match.matchId,
      hitRealPerson,
      critHit,
      activeWeapon.id,
      match
    );

    if (res.dodged) {
      pushPop('DODGED', '#60A5FA', shotX, shotY);
    } else if (res.hit) {
      if (res.blocked) {
        if (!playedLocalImpact || !oppCurrentlyShielded) {
          soundEngine.playShieldDeflect();
          spawnSparkBurst(shotX, shotY);
          setHitmarker('blocked');
        }
        pushPop(`-${res.damage}`, '#60A5FA', shotX, shotY);
      } else {
        if (!playedLocalImpact || oppCurrentlyShielded) {
          soundEngine.playPvpHitTick(res.crit);
          setHitmarker(res.crit ? 'crit' : 'normal');
        }
        if (res.crit && !playedHeadshotCallout) {
          soundEngine.playHeadshotVoice();
          triggerHeadshotBanner();
        }
        // Small compact point-loss floating number on opponent hit
        pushPop(
          `-${res.damage}`,
          res.crit ? '#FFD066' : '#FCA5A5',
          shotX,
          shotY
        );
      }
      window.setTimeout(() => setHitmarker('none'), 190);
    } else if (!personRect) {
      pushPop('NO TARGET', '#9CA3AF', shotX, shotY);
    } else {
      pushPop('MISS', '#9CA3AF', shotX, shotY);
    }
  }, [
    activeWeapon,
    canPlayerFire,
    computeMappedPersonRect,
    match,
    opp,
    personRect,
    pushPop,
    settings.vibrationEnabled,
    spawnShotPulse,
    spawnSparkBurst,
    stopAutoFire,
    triggerHeadshotBanner,
    triggerReload,
    triggerShake,
    setActiveAmmo,
  ]);

  useEffect(() => {
    handleFireRef.current = handleFire;
  }, [handleFire]);

  const computePvpThrowTarget = useCallback((kind: ThrowableKind, screenXPct: number, screenYPct: number) => {
    const aimShiftX = ((screenXPct - 50) / 50) * 14;
    const aimShiftY = ((screenYPct - 50) / 50) * 7;
    const handFromX = 64 + aimShiftX;
    const handFromY = 58 + aimShiftY;
    const toXPct = Math.max(10, Math.min(90, screenXPct));
    const toYPct =
      kind === 'smoke'
        ? Math.max(18, Math.min(58, screenYPct))
        : Math.max(16, Math.min(82, screenYPct));
    const arcPeakPct = kind === 'smoke' ? 26 : 22;
    const depthScale = kind === 'smoke' ? 0.72 : 0.9;
    return { kind, handFromX, handFromY, toXPct, toYPct, arcPeakPct, depthScale };
  }, []);

  const cancelHeldThrow = useCallback(() => {
    if (!holdingThrowRef.current) return;
    holdingThrowRef.current = null;
    setHoldingThrow(null);
    throwPreviewRef.current = null;
    throwTargetRef.current = null;
    setThrowPreview(null);
    if (activeThrowRef.current?.mode === 'aim') {
      activeThrowRef.current = null;
      setActiveThrow(null);
    }
    soundEngine.playTap();
  }, []);

  const startHoldThrow = useCallback(
    (kind: ThrowableKind) => {
      if (!canPlayerFire || !match || throwCooldown) return;
      if (holdingThrowRef.current === kind) {
        cancelHeldThrow();
        return;
      }
      if (activeThrowRef.current && activeThrowRef.current.mode !== 'aim') return;
      const available = kind === 'frag' ? fragCount : smokeCount;
      if (available <= 0) return;

      soundEngine.unlock();
      stopAutoFire();
      setHintVisible(false);

      if (scopeActiveRef.current) {
        scopeActiveRef.current = false;
        setScopeActive(false);
        panRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
        applyCameraZoom(1, 1);
      }

      const fid = vfxIdRef.current++;
      const now = Date.now();
      const target = computePvpThrowTarget(kind, aimPosRef.current.xPct, aimPosRef.current.yPct);
      const preview: ThrowAimPreview = {
        id: fid,
        kind,
        fromXPct: target.handFromX + 3,
        fromYPct: target.handFromY + 5,
        toXPct: target.toXPct,
        toYPct: target.toYPct,
        arcPeakPct: target.arcPeakPct,
        depthScale: target.depthScale,
      };
      const anim: ActiveThrowHandAnim = {
        id: fid,
        kind,
        startedAtMs: now,
        releaseMs: 99999,
        totalMs: 99999,
        mode: 'aim',
      };

      holdingThrowRef.current = kind;
      setHoldingThrow(kind);
      throwTargetRef.current = target;
      throwPreviewRef.current = preview;
      setThrowPreview(preview);
      activeThrowRef.current = anim;
      setActiveThrow(anim);
      soundEngine.playTap();
    },
    [applyCameraZoom, canPlayerFire, cancelHeldThrow, computePvpThrowTarget, fragCount, match, smokeCount, stopAutoFire, throwCooldown]
  );

  const confirmHeldThrow = useCallback(() => {
    const kind = holdingThrowRef.current;
    if (!kind || !canPlayerFire || !match || throwCooldown) return;
    const available = kind === 'frag' ? fragCount : smokeCount;
    if (available <= 0) {
      cancelHeldThrow();
      return;
    }

    soundEngine.unlock();
    stopAutoFire();
    const target = throwTargetRef.current ?? computePvpThrowTarget(kind, aimPosRef.current.xPct, aimPosRef.current.yPct);

    holdingThrowRef.current = null;
    setHoldingThrow(null);
    throwPreviewRef.current = null;
    throwTargetRef.current = null;
    setThrowPreview(null);
    setThrowCooldown(true);
    if (kind === 'frag') {
      setFragCount((c) => Math.max(0, c - 1));
    } else {
      setSmokeCount((c) => Math.max(0, c - 1));
    }

    const fid = vfxIdRef.current++;
    const now = Date.now();
    const releaseMs = 300;
    const totalMs = 940;
    const anim: ActiveThrowHandAnim = {
      id: fid,
      kind,
      startedAtMs: now,
      releaseMs,
      totalMs,
      mode: 'release',
    };
    activeThrowRef.current = anim;
    setActiveThrow(anim);

    const tPin = window.setTimeout(() => soundEngine.playPinPull(), 35);
    const tRel = window.setTimeout(() => {
      soundEngine.playThrowWhoosh();
      const launchAt = Date.now();
      const flightMs = kind === 'frag' ? FRAG_FLIGHT_MS : SMOKE_FLIGHT_MS;
      setFlights((prev) => [
        ...prev,
        {
          id: fid,
          kind,
          fromXPct: target.handFromX,
          fromYPct: target.handFromY,
          toXPct: target.toXPct,
          toYPct: target.toYPct,
          startedAtMs: launchAt,
          durationMs: flightMs,
          fuseEndMs: kind === 'frag' ? launchAt + FRAG_FLIGHT_MS + FRAG_FUSE_MS : undefined,
        },
      ]);
      void syncPvpThrow(match.matchId, kind, target.toXPct, target.toYPct);
    }, releaseMs);

    const flightMs = kind === 'frag' ? FRAG_FLIGHT_MS : SMOKE_FLIGHT_MS;
    const tBounce = window.setTimeout(
      () => soundEngine.playGrenadeBounce(),
      releaseMs + flightMs - 30
    );

    if (kind === 'frag') {
      const tBeep1 = window.setTimeout(
        () => soundEngine.playFragFuseBeep(false),
        releaseMs + FRAG_FLIGHT_MS + 40
      );
      const tBeep2 = window.setTimeout(
        () => soundEngine.playFragFuseBeep(true),
        releaseMs + FRAG_FLIGHT_MS + 250
      );
      const tExplode = window.setTimeout(() => {
        setFlights((prev) => prev.filter((f) => f.id !== fid));
        const expId = vfxIdRef.current++;
        setExplosions((prev) => [...prev.slice(-2), { id: expId, xPct: target.toXPct, yPct: target.toYPct, startedAtMs: Date.now() }]);
        const rm = window.setTimeout(() => {
          setExplosions((prev) => prev.filter((ex) => ex.id !== expId));
        }, FRAG_EXPLOSION_VISUAL_MS);
        throwTimersRef.current.push(rm);
        soundEngine.playFragExplosion();
        triggerShake();
        if (settings.vibrationEnabled && navigator.vibrate) {
          navigator.vibrate([120, 40, 80]);
        }

        const liveRect = computeMappedPersonRect(
          rawPersonRectRef.current,
          digitalScaleRef.current,
          panRef.current
        );
        if (liveRect && match.status === 'active') {
          const vwNow = Math.max(1, window.innerWidth);
          const vhNow = Math.max(1, window.innerHeight);
          const pxPct = (liveRect.centerX / vwNow) * 100;
          const pyPct = (liveRect.centerY / vhNow) * 100;
          const dist = Math.hypot(pxPct - target.toXPct, pyPct - target.toYPct);
          if (dist <= 34) {
            const dmg = Math.round(62 * Math.max(0.45, 1 - dist / 42));
            void applyPvpFragDamage(match.matchId, dmg, match).then((res) => {
              if (res.hit) {
                setHitmarker(res.blocked ? 'blocked' : 'crit');
                window.setTimeout(() => setHitmarker('none'), 240);
                pushPop(
                  `-${res.damage}`,
                  res.blocked ? '#60A5FA' : '#FFD066',
                  pxPct,
                  Math.max(14, pyPct - 6)
                );
              }
            });
          }
        }
      }, releaseMs + FRAG_FLIGHT_MS + FRAG_FUSE_MS);
      throwTimersRef.current.push(tBeep1, tBeep2, tExplode);
    } else {
      const tSmoke = window.setTimeout(() => {
        setFlights((prev) => prev.filter((f) => f.id !== fid));
        soundEngine.playSmokePopAndHiss();
        const sid = vfxIdRef.current++;
        const deployAt = Date.now();
        setSmokes((prev) => [
          ...prev.slice(-2),
          {
            id: sid,
            xPct: target.toXPct,
            yPct: target.toYPct,
            radiusPct: 26,
            startedAtMs: deployAt,
            endsAtMs: deployAt + SMOKE_CLOUD_DURATION_MS,
            depthScale: 0.72,
            ownerIsMe: true,
          },
        ]);
        const rm = window.setTimeout(() => {
          setSmokes((prev) => prev.filter((s) => s.id !== sid));
        }, SMOKE_CLOUD_DURATION_MS + 100);
        throwTimersRef.current.push(rm);
      }, releaseMs + SMOKE_FLIGHT_MS);
      throwTimersRef.current.push(tSmoke);
    }

    const tClearHand = window.setTimeout(() => {
      if (activeThrowRef.current?.id === fid) {
        activeThrowRef.current = null;
        setActiveThrow(null);
      }
    }, totalMs);
    const tCooldown = window.setTimeout(() => setThrowCooldown(false), THROW_COOLDOWN_MS);
    throwTimersRef.current.push(tPin, tRel, tBounce, tClearHand, tCooldown);
  }, [canPlayerFire, cancelHeldThrow, computeMappedPersonRect, computePvpThrowTarget, fragCount, match, pushPop, settings.vibrationEnabled, smokeCount, stopAutoFire, throwCooldown, triggerShake]);

  // Multiplayer-synced Frag Grenade & Smoke Gas throw toggles (1v1 / 2v2 / 4v4)
  const handleThrowFrag = useCallback(() => startHoldThrow('frag'), [startHoldThrow]);
  const handleThrowSmoke = useCallback(() => startHoldThrow('smoke'), [startHoldThrow]);

  const handleFireBtnStart = useCallback(
    (pointerId: number) => {
      if (!canPlayerFire) return;
      soundEngine.unlock();
      setHintVisible(false);
      stopAutoFire();
      fireBtnPointerRef.current = pointerId;
      setFirePressed(true);
      const gun = PVP_WEAPONS[selectedWeaponRef.current];
      void handleFireRef.current();
      if (gun.auto) {
        autoFiringRef.current = true;
        autoFireTimerRef.current = window.setInterval(() => {
          void handleFireRef.current();
        }, gun.fireIntervalMs);
      }
    },
    [canPlayerFire, stopAutoFire]
  );

  const handleFireBtnEnd = useCallback(
    (pointerId: number) => {
      if (fireBtnPointerRef.current !== null && fireBtnPointerRef.current !== pointerId) return;
      stopAutoFire();
    },
    [stopAutoFire]
  );

  // PURE PUBG-style full-screen drag-to-aim (NO tap-to-shoot, NO tap-to-lock players!)
  // Multi-touch safe: ignores fingers pressing Fire/Bomb/Gas/Reload/Scope/Slot buttons
  const handleArenaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlayerFire) return;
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
      clearPersonLock();
    }
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    const isScoped = scopeActiveRef.current && weaponHasScope;
    const zoomDamp = isScoped
      ? 1 / Math.min(2.1, 0.85 + zoomRef.current * 0.14)
      : 1 / Math.min(3.2, 0.72 + zoomRef.current * 0.35);
    const sens = (autoFiringRef.current ? 1.02 : 1.24) * zoomDamp;
    const nextX = aimPosRef.current.xPct + (dx / w) * 100 * sens;
    const nextY = aimPosRef.current.yPct + (dy / h) * 100 * sens;
    updateAim({
      xPct: nextX,
      yPct: nextY,
    });
    const heldKind = holdingThrowRef.current;
    if (heldKind) {
      const clampedX = Math.max(6, Math.min(94, nextX));
      const clampedY = Math.max(10, Math.min(90, nextY));
      const target = computePvpThrowTarget(heldKind, clampedX, clampedY);
      throwTargetRef.current = target;
      const curPrev = throwPreviewRef.current;
      throwPreviewRef.current = {
        id: curPrev?.id ?? 1,
        kind: heldKind,
        fromXPct: target.handFromX + 3,
        fromYPct: target.handFromY + 5,
        toXPct: target.toXPct,
        toYPct: target.toYPct,
        arcPeakPct: target.arcPeakPct,
        depthScale: target.depthScale,
      };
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

  const handleArenaPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current.pointerId === e.pointerId) {
      gestureRef.current.pointerId = null;
      gestureRef.current.moved = false;
      setIsAimDragging(false);
    }
  };

  const handleShield = useCallback(() => {
    if (!canPlayerFire || !match) return;
    if (Date.now() < shieldReadyAt) return;
    soundEngine.playTap();
    setShieldReadyAt(Date.now() + SHIELD_COOLDOWN_MS);
    pushPop('SHIELD UP!', '#60A5FA', 50, 26);
    void activatePvpShield(match.matchId);
  }, [canPlayerFire, match, pushPop, shieldReadyAt]);

  // Desktop keyboard shortcuts (WASD/Arrows move target, Space fires, Q scope, R reload, E shield, 1-7 guns)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.add(k);
      if (k === ' ') {
        e.preventDefault();
        void handleFire();
      } else if (k === 'q') {
        handleToggleScope();
      } else if (k === 'e') {
        handleShield();
      } else if (k === 'r') {
        triggerReload();
      } else if (k === 'c') {
        recenterTarget();
        panRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
      } else if (k === '1') handleSelectWeapon('pistol');
      else if (k === '2') handleSelectWeapon('m24');
      else if (k === '3') handleSelectWeapon('smg');
      else if (k === '4') handleSelectWeapon('shotgun');
      else if (k === '5') handleSelectWeapon('rifle');
      else if (k === '6') handleSelectWeapon('lmg');
      else if (k === '7') handleSelectWeapon('sniper');
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [handleFire, handleSelectWeapon, handleShield, handleToggleScope, recenterTarget, triggerReload]);

  const myShieldActive = Boolean(me && me.shieldUntilMs > nowMs);
  const oppShieldActive = Boolean(opp && opp.shieldUntilMs > nowMs);
  const shieldCdSec = Math.max(0, Math.ceil((shieldReadyAt - nowMs) / 1000));
  const oppHpPct = opp ? Math.max(0, Math.min(100, (opp.hp / opp.maxHp) * 100)) : 0;
  const oppHpColor =
    oppHpPct > 55 ? '#34D399' : oppHpPct > 25 ? '#F59E0B' : '#EF4444';

  if (!match || !me || !opp) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#08090F] p-6 text-center px-safe">
        <p className="font-display text-xl font-bold text-white">Entering Battle Ground...</p>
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

  // ---- RESULTS & REMATCH (shown after synchronized YOU WIN / YOU LOSE reveal finishes) ----
  const isOutcomeRevealed =
    match.status === 'ended' && outcomeReadyMatchId === match.matchId;
  const showOutcomeIntro =
    isOutcomeRevealed && outcomeDoneMatchId !== match.matchId;

  if (isOutcomeRevealed && !showOutcomeIntro) {
    const isTie = match.winnerId === 'tie' || match.winnerTeam === 'tie';
    const iWon =
      !isTie &&
      (match.winnerTeam
        ? match.winnerTeam === myTeam
        : match.winnerId === authUser.uid);
    const rewardCoins = isTie ? PVP_TIE_COINS : iWon ? PVP_WIN_COINS : PVP_PLAY_COINS;
    const votedSet = new Set(match.rematchVotes);
    const iVoted = votedSet.has(authUser.uid);
    const canLaunch = match.rematchVotes.length >= 2 && !match.nextMatchId;

    const outcome = isTie ? 'draw' : iWon ? 'win' : 'lose';
    const cardBorder = isTie
      ? 'border-[#60A5FA]/35'
      : iWon
      ? 'border-[#F5B942]/45'
      : 'border-[#EF4444]/45';
    const allMatchPlayers = match.playerIds
      .map((id, idx) => {
        const p = match.players[id];
        return p ? { ...p, team: p.team ?? (idx % 2 === 0 ? 'A' : 'B') } : null;
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .sort((a, b) => b.hp - a.hp || b.damageDealt - a.damageDealt);

    const resultsBackdrop = isTie
      ? 'radial-gradient(circle at 50% 42%, rgba(59,130,246,0.22) 0%, rgba(8,12,24,0.92) 60%, #05070D 100%)'
      : iWon
      ? 'radial-gradient(circle at 50% 42%, rgba(245,185,66,0.24) 0%, rgba(36,24,8,0.88) 54%, #06070C 100%)'
      : 'radial-gradient(circle at 50% 42%, rgba(220,38,38,0.28) 0%, rgba(42,8,10,0.90) 56%, #070304 100%)';

    const resultsCardBg = isTie
      ? 'bg-gradient-to-b from-[#131C30] to-[#0B0F1A]'
      : iWon
      ? 'bg-gradient-to-b from-[#231B0E] via-[#131522] to-[#0C0F18]'
      : 'bg-gradient-to-b from-[#261013] via-[#14111B] to-[#0C0A10]';

    return (
      <div
        style={{ background: resultsBackdrop }}
        className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden landscape-shell"
      >
        <div
          className={`grid max-h-full w-full max-w-4xl grid-cols-1 gap-4 overflow-y-auto no-scrollbar rounded-3xl border shadow-2xl ${cardBorder} ${resultsCardBg} p-4 sm:grid-cols-12 sm:p-6`}
        >
          <div className="sm:col-span-7">
            <div className="flex items-start gap-3.5">
              <div className="min-w-0">
                <MatchOutcomeBanner
                  outcome={outcome}
                  size="lg"
                  labelStyle="victoryDefeat"
                  subtitle={
                    isTie
                      ? 'Evenly Matched'
                      : iWon
                      ? `Team ${myTeam} Victory · ${formatLabel}`
                      : `Team ${myTeam === 'A' ? 'B' : 'A'} Wins · Eliminated`
                  }
                />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#9CA6C2]">
                  <span>Battle Ground · {formatLabel} · Room {roomCode}</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#F5B942]/40 bg-[#F5B942]/14 px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#FFD066]">
                    <Coins className="h-3 w-3" />
                    +{rewardCoins} coins
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {allMatchPlayers.map((p, idx) => (
                  <div
                    key={p.uid}
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                      p.uid === authUser.uid
                        ? 'border-[#60A5FA]/50 bg-[#161B2D]'
                        : 'border-white/10 bg-[#0B0D16]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                          p.team === 'A'
                            ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                            : 'bg-[#EF4444]/20 text-[#FCA5A5]'
                        }`}
                      >
                        {p.team}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#FFD066]">#{idx + 1}</span>
                      <AvatarBadge avatarId={p.avatarId} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">
                          {p.username}
                          {p.uid === authUser.uid ? ' (You)' : ''}
                        </div>
                        <div className="text-[11px] text-[#9CA6C2]">
                          {p.damageDealt} dmg · {p.shotsHit}/{p.shotsFired} hits
                        </div>
                      </div>
                    </div>
                    <div
                      className={`shrink-0 font-mono text-lg font-bold tabular-nums ${
                        p.hp <= 0 ? 'text-[#F87171]' : 'text-[#34D399]'
                      }`}
                    >
                      {p.hp <= 0 ? 'KO' : `${p.hp} HP`}
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B0D16] p-4 sm:col-span-5">
            <div>
              <div className="flex items-center justify-between text-xs text-[#CBD2E6]">
                <span className="font-semibold">Rematch Votes</span>
                <span className="font-mono text-[#FFD066]">
                  {match.rematchVotes.length} / 2
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[me, opp].map((p) => (
                  <span
                    key={p.uid}
                    className={`rounded-lg px-2.5 py-1 text-xs ${
                      votedSet.has(p.uid)
                        ? 'bg-[#34D399]/18 text-[#6EE7B7]'
                        : 'bg-[#181C2C] text-[#8B93AC]'
                    }`}
                  >
                    {p.username}: {votedSet.has(p.uid) ? 'Ready' : 'Waiting'}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              {!iVoted ? (
                <button
                  disabled={voting}
                  onClick={async () => {
                    soundEngine.playTap();
                    setVoting(true);
                    try {
                      await votePvpRematch(match.matchId);
                    } finally {
                      setVoting(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{voting ? 'Sending...' : 'Request Rematch'}</span>
                </button>
              ) : canLaunch ? (
                <button
                  disabled={launching}
                  onClick={async () => {
                    soundEngine.playTap();
                    setLaunching(true);
                    try {
                      const next = await launchPvpRematch(match);
                      onSwitchMatch(next.matchId);
                    } finally {
                      setLaunching(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] text-sm font-bold text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{launching ? 'Starting...' : 'Start Rematch'}</span>
                </button>
              ) : (
                <div className="rounded-xl bg-[#161B2D] p-2.5 text-center text-xs text-[#A8B0C8]">
                  Waiting for opponent to accept rematch...
                </div>
              )}
              <button
                onClick={() => {
                  stopCamera();
                  onExit();
                }}
                className="min-h-[40px] w-full rounded-xl border border-white/12 text-xs font-semibold text-[#CBD2E6]"
              >
                Return to Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none">
      {/* Live Camera Feed ONLY — permanently mounted inside GPU zoom/pan transform wrapper */}
      <div
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${digitalScale})`,
          transformOrigin: 'center center',
        }}
        className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-cover ${
            cameraState === 'live' ? 'opacity-100' : 'opacity-0'
          } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
        />
      </div>

      {/* Camera permission required prompt if camera isn't live */}
      {cameraState === 'denied' && (
        <div className="pointer-events-auto absolute inset-0 z-[26] flex flex-col items-center justify-center bg-[#08090F]/92 p-6 text-center px-safe">
          <div className="max-w-sm rounded-3xl border border-white/12 bg-[#111420] p-5">
            <Camera className="mx-auto h-9 w-9 text-[#F5B942]" />
            <h2 className="mt-3 font-display text-lg font-bold text-white">
              Camera Required for Battle Ground
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A8B0C8]">
              Real-person camera detection needs camera permission to detect your opponent and trigger blood &amp; HP damage.
            </p>
            <button
              type="button"
              onClick={() => void startCamera(facingMode)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F]"
            >
              Enable Camera
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen PUBG-Style Drag-to-Aim Surface (NO tap-to-shoot on players!) */}
      <div
        role="application"
        aria-label="Drag anywhere to aim target, use FIRE button to shoot"
        onPointerDown={handleArenaPointerDown}
        onPointerMove={handleArenaPointerMove}
        onPointerUp={handleArenaPointerUp}
        onPointerCancel={handleArenaPointerCancel}
        className="absolute inset-0 z-[15] cursor-crosshair touch-none"
      />

      {/* Shield Screen Border when WE have shield active */}
      {myShieldActive && (
        <div className="pointer-events-none absolute inset-0 z-[16] border-[6px] border-[#60A5FA]/65 shadow-[inset_0_0_55px_rgba(96,165,250,0.35)]" />
      )}

      {/* Clean Opponent Name Tag + Vertical Health Bar (no bulky rectangle frame over camera) */}
      {personRect && (() => {
        const boxLeft = Math.max(12, Math.min(vw - 68, personRect.left));
        const boxTop = Math.max(60, Math.min(vh - 104, personRect.top));
        const boxWidth = Math.max(58, Math.min(vw - boxLeft - 12, personRect.width));
        const boxHeight = Math.max(92, Math.min(vh - boxTop - 24, personRect.height));
        const placeOnRight = boxLeft + boxWidth + 62 < vw;
        const barHeight = Math.max(88, Math.min(184, boxHeight));

        const isTapLocked = personLockMode !== 'none';
        const isTapHeadLock = personLockMode === 'head';

        return (
          <div
            style={{
              left: boxLeft,
              top: boxTop,
              width: boxWidth,
              height: boxHeight,
            }}
            className={`pointer-events-none absolute z-20 rounded-2xl transition-colors ${
              oppDamagedFlash ? 'bg-[#991B1B]/22' : ''
            }`}
          >
            {/* Compact Name / Lock Label above detected real person */}
            <span
              className={`absolute -top-6 left-0 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.65)] ${
                headLocked || isTapHeadLock
                  ? 'bg-[#FFD066] text-[#08090F]'
                  : personLocked || isTapLocked
                  ? 'bg-[#EF4444] text-white'
                  : 'bg-[#0B0D16]/88 text-[#FFD066]'
              }`}
            >
              {oppShieldActive && <Shield className="h-3 w-3 text-[#60A5FA]" />}
              {headLocked || isTapHeadLock
                ? 'HEAD LOCK · '
                : personLocked || isTapLocked
                ? 'LOCKED · '
                : ''}
              {opp.username}
            </span>

            {/* Vertical Health Bar right beside the real person */}
            <div
              style={{
                height: barHeight,
                ...(placeOnRight
                  ? { left: boxWidth + 8, top: Math.max(0, (boxHeight - barHeight) / 2) }
                  : { right: boxWidth + 8, top: Math.max(0, (boxHeight - barHeight) / 2) }),
              }}
              className="absolute flex flex-col items-center justify-between rounded-xl border border-white/20 bg-[#0B0D16]/90 px-1.5 py-1.5 shadow-[0_4px_18px_rgba(0,0,0,0.55)]"
            >
              <span
                style={{ color: opp.hp <= 0 ? '#F87171' : oppHpColor }}
                className="font-mono text-[10px] font-extrabold leading-none tabular-nums"
              >
                {opp.hp <= 0 ? 'KO' : opp.hp}
              </span>
              <div className="my-1.5 flex w-3.5 flex-1 items-end overflow-hidden rounded-full bg-white/15">
                <div
                  style={{
                    height: `${oppHpPct}%`,
                    backgroundColor: oppDamagedFlash ? '#EF4444' : oppHpColor,
                  }}
                  className="w-full rounded-full transition-all duration-150"
                />
              </div>
              <span className="text-[8px] font-bold uppercase tracking-wider text-[#CBD2E6]">
                HP
              </span>
            </div>
          </div>
        );
      })()}

      {/* Tap Shot Flash Rings right at target position */}
      <div
        className={`pointer-events-none absolute inset-0 z-[23] overflow-hidden ${
          shaking ? 'animate-pvp-shake' : ''
        }`}
      >
        {pulses.map((p) => (
          <div
            key={p.id}
            style={{
              left: `${p.xPct}%`,
              top: `${p.yPct}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className={`animate-collect-ring absolute h-14 w-14 rounded-full border-2 ${
              p.hit
                ? 'border-[#EF4444] shadow-[0_0_24px_rgba(239,68,68,0.85)]'
                : 'border-[#FFD066]/90 shadow-[0_0_16px_rgba(245,185,66,0.55)]'
            }`}
          />
        ))}
      </div>

      {/* Fixed Center Gun-Matched Optic / Sniper Scope Overlay when ADS is active */}
      {scopeActive && weaponHasScope && (
        <SniperScopeOverlay
          zoom={zoom}
          maxZoom={weaponScopeMaxZoom || activeWeapon.scopeMaxZoom}
          aimXPct={aimPos.xPct}
          aimYPct={aimPos.yPct}
          isDragging={isAimDragging}
          personLocked={personLocked}
          headLocked={headLocked}
          weaponLabel={activeWeapon.shortName}
          weaponId={activeWeapon.id}
          scopeStyle={activeWeapon.scopeStyle}
          scopeLabel={activeWeapon.scopeLabel}
          recoil={recoil}
          hitmarker={hitmarker}
          lensStream={streamRef.current}
          lensMirrored={facingMode === 'user'}
          cameraPanX={pan.x}
          cameraPanY={pan.y}
          outerScale={digitalScale}
        />
      )}

      {/* Movable hipfire crosshair (hidden when scope is ON or while aiming a held throwable) */}
      {!(scopeActive && weaponHasScope) && !holdingThrow && (
        <div
          style={{
            left: `${aimPos.xPct}%`,
            top: `${aimPos.yPct}%`,
            transform: `translate(-50%, -50%) scale(${recoil ? 1.28 : 1})`,
          }}
          className="pointer-events-none absolute z-[26] transition-transform duration-75"
        >
          <div
            className={`relative flex h-12 w-12 items-center justify-center ${
              shaking ? 'animate-pvp-shake' : ''
            }`}
          >
            {/* CS:GO-style crisp outlined 4-tick dynamic crosshair (green → red on lock → gold on headshot) */}
            {(() => {
              const tickColor = headLocked
                ? '#FFD066'
                : personLocked
                ? '#EF4444'
                : '#4ADE80';
              const gap = recoil ? 10 : 6;
              return (
                <svg viewBox="0 0 60 60" className="h-12 w-12 overflow-visible drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]">
                  {/* Top tick */}
                  <line x1="30" y1={30 - gap - 10} x2="30" y2={30 - gap} stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1="30" y1={30 - gap - 10} x2="30" y2={30 - gap} stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  {/* Bottom tick */}
                  <line x1="30" y1={30 + gap} x2="30" y2={30 + gap + 10} stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1="30" y1={30 + gap} x2="30" y2={30 + gap + 10} stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  {/* Left tick */}
                  <line x1={30 - gap - 10} y1="30" x2={30 - gap} y2="30" stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1={30 - gap - 10} y1="30" x2={30 - gap} y2="30" stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  {/* Right tick */}
                  <line x1={30 + gap} y1="30" x2={30 + gap + 10} y2="30" stroke="#000000" strokeWidth="4.4" strokeLinecap="square" />
                  <line x1={30 + gap} y1="30" x2={30 + gap + 10} y2="30" stroke={tickColor} strokeWidth="2.2" strokeLinecap="square" />
                  {/* Pinpoint center dot */}
                  <circle cx="30" cy="30" r="2.6" fill="#000000" />
                  <circle cx="30" cy="30" r="1.4" fill={tickColor} />
                </svg>
              );
            })()}
            {/* Hitmarker X confirmation */}
            {hitmarker !== 'none' && (
              <svg viewBox="0 0 40 40" className="absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)]">
                <path
                  d="M6 6 L14 14 M34 6 L26 14 M6 34 L14 26 M34 34 L26 26"
                  stroke={
                    hitmarker === 'crit'
                      ? '#FFD066'
                      : hitmarker === 'blocked'
                      ? '#60A5FA'
                      : '#EF4444'
                  }
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Optional First-Person Gun & Tactical Hand Viewmodel (toggleable in HUD & Settings) */}
      {settings.showGunHand &&
        !scopeActive &&
        !armoryOpen &&
        preCountdown === null &&
        canPlayerFire && (
          <FirstPersonGunHand
            weapon={activeWeapon}
            ammo={ammo}
            reloading={reloading}
            reloadKey={reloadKey}
            firing={recoil}
            fireCount={fireCount}
            aimXPct={aimPos.xPct}
            aimYPct={aimPos.yPct}
            targetLocked={personLocked}
            activeThrow={activeThrow}
          />
        )}

      {/* Compact side vertical zoom slider — ONLY shown while gun scope is active */}
      {preCountdown === null && !armoryOpen && scopeActive && weaponHasScope && weaponScopeMaxZoom > 1 && (
        <SideZoomSlider
          zoom={zoom}
          minZoom={1}
          maxZoom={weaponScopeMaxZoom}
          scopeActive={scopeActive}
          onChangeZoom={(next) => applyCameraZoom(next, weaponScopeMaxZoom)}
          onDraggingChange={setZoomDragging}
        />
      )}

      {/* Small compact floating point-loss numbers anchored above the hit point */}
      <div className="pointer-events-none absolute inset-0 z-[26] overflow-hidden">
        {pops.map((p) => (
          <span
            key={p.id}
            style={{
              left: `${p.xPct}%`,
              top: `${Math.max(12, p.yPct - 6)}%`,
              color: p.color,
              transform: 'translate(-50%, -100%)',
            }}
            className="animate-float-up absolute font-mono text-[11px] font-extrabold leading-none tracking-tight whitespace-nowrap drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] sm:text-xs"
          >
            {p.text}
          </span>
        ))}
      </div>

      {/* Detailed flying bullet tracers & tumbling ejected casings */}
      <BulletTracersLayer tracers={tracers} shells={shells} />

      {/* Blue shield deflect sparks ONLY (no blood splatters on opponents in 1v1/2v2/4v4) */}
      <BloodSplatterLayer bursts={[]} sparks={sparkBursts} />

      {/* Synced Frag Grenade explosions & PUBG-style Smoke Gas clouds */}
      <ThrowablesVfxLayer
        flights={flights}
        explosions={explosions}
        smokes={smokes}
        throwPreview={throwPreview}
        throwPreviewRef={throwPreviewRef}
      />

      {/* Bold HEADSHOT callout flash banner (never blocks camera or firing) */}
      {headshotBannerId > 0 && (
        <div
          key={headshotBannerId}
          className="animate-headshot-banner pointer-events-none fixed left-1/2 top-16 z-[36] flex items-center gap-2 rounded-2xl border border-[#EF4444]/80 bg-[#450A0A]/90 px-5 py-1.5 shadow-[0_0_32px_rgba(220,38,38,0.85)] sm:top-20"
        >
          <Crosshair className="h-5 w-5 text-[#FFD066]" />
          <span className="font-display text-lg font-extrabold tracking-[0.14em] text-[#FFD066] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:text-xl">
            HEADSHOT!
          </span>
        </div>
      )}

      {/* Full-Screen Blood Damage Vignette when WE get hit or drop low HP */}
      <SelfBloodOverlay hitIntensity={hitFlash} hpRatio={me.hp / me.maxHp} />

      {/* Full-screen cinematic YOU WIN / YOU LOSE right over live gameplay before results card */}
      {showOutcomeIntro && (() => {
        const isTieOverlay = match.winnerId === 'tie' || match.winnerTeam === 'tie';
        const iWonOverlay =
          !isTieOverlay &&
          (match.winnerTeam
            ? match.winnerTeam === myTeam
            : match.winnerId === authUser.uid);
        return (
          <MatchOutcomeOverlay
            outcome={isTieOverlay ? 'draw' : iWonOverlay ? 'win' : 'lose'}
            labelStyle="victoryDefeat"
            playSound={false}
            subtitle={
              isTieOverlay
                ? 'Evenly Matched'
                : iWonOverlay
                ? formatLabel === '1v1'
                  ? `${me.username} · KO Victory`
                  : `Team ${myTeam} Victory · ${formatLabel}`
                : formatLabel === '1v1'
                ? `${opp.username} Wins · Eliminated`
                : `Team ${myTeam === 'A' ? 'B' : 'A'} Wins · Eliminated`
            }
            onContinue={() => setOutcomeDoneMatchId(match.matchId)}
          />
        );
      })()}

      {/* Pre-Match Countdown */}
      {preCountdown !== null && !armoryOpen && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#08090F]/78 px-4 text-center">
          <p className="text-xs font-semibold tracking-wider text-[#FFD066]">
            Battle Ground · {formatLabel} · Real-Camera Match
          </p>
          <div className="mt-1 font-display text-7xl font-extrabold text-white tabular-nums sm:text-8xl">
            {preCountdown}
          </div>
          <p className="mt-2 max-w-xs text-xs text-[#CBD2E6]">
            Drag anywhere on screen to aim.
          </p>
        </div>
      )}

      {/* Real-time notification when opponent presses Back / Leaves match */}
      {match.leaveNotice && match.leaveNotice.uid !== authUser.uid && !armoryOpen && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 top-16 z-[45] flex w-[min(92vw,340px)] -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border border-[#F5B942]/55 bg-[#0F1320]/96 px-4 py-3 text-center shadow-[0_14px_38px_rgba(0,0,0,0.75)] sm:top-20"
        >
          <div>
            <p className="font-display text-sm font-extrabold text-[#FFD066]">
              {match.leaveNotice.username} left the match
            </p>
            <p className="mt-0.5 text-[11px] text-[#CBD2E6]">
              Restart this match or continue?
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2">
            <button
              type="button"
              disabled={leaveBusy}
              onClick={() => {
                soundEngine.playTap();
                setLeaveBusy(true);
                stopAutoFire();
                clearReloadTimer();
                const resetPair: [number, number] = [
                  PVP_WEAPONS[loadoutRef.current[0]].magSize,
                  PVP_WEAPONS[loadoutRef.current[1]].magSize,
                ];
                ammoBySlotRef.current = resetPair;
                ammoRef.current = resetPair[activeSlotRef.current];
                setAmmoBySlot(resetPair);
                setFragCount(2);
                setSmokeCount(2);
                setFlights([]);
                setExplosions([]);
                setSmokes([]);
                setReloading(false);
                applyCameraZoom(1, 1);
                clearPersonLock();
                scopeActiveRef.current = false;
                setScopeActive(false);
                void restartPvpMatch(match.matchId).finally(() => setLeaveBusy(false));
              }}
              className="inline-flex min-h-[38px] touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#F5B942] px-3 text-xs font-extrabold text-[#08090F] active:scale-95 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              disabled={leaveBusy}
              onClick={() => {
                soundEngine.playTap();
                setLeaveBusy(true);
                void clearPvpLeaveNotice(match.matchId).finally(() => setLeaveBusy(false));
              }}
              className="inline-flex min-h-[38px] touch-manipulation items-center justify-center rounded-xl border border-white/18 bg-[#1B2236] px-3 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {/* Gun Shop Modal (assign Slot 1 & Slot 2 guns, attach scopes, buy guns) */}
      {armoryOpen && (
        <WeaponArmoryModal
          selectedId={selectedWeapon}
          unlockedIds={unlockedWeapons}
          attachedScopes={attachedScopes}
          coins={profile.totalCoins}
          loadout={loadout}
          onSelectSlot={handleAssignSlot}
          onSelect={handleSelectWeapon}
          onBuyScope={onBuyScope}
          onBuy={(id) => {
            const ok = onBuyWeapon(id);
            if (ok) {
              clearReloadTimer();
              stopAutoFire();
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
              setReloading(false);
              lastFireMsRef.current = 0;
              if (match && match.status === 'active') {
                void selectPvpWeapon(match.matchId, id);
              }
            }
            return ok;
          }}
          onClose={() => setArmoryOpen(false)}
        />
      )}

      {/* Minimal Landscape HUD (No joystick, no giant fire button, no gun graphic!) */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-4 pt-safe pb-safe px-safe">
        {/* Top Row: My HP · Compact Mode Label · Quick Tools */}
        <div className="flex items-start justify-between gap-2">
          <div className="w-[148px] rounded-2xl border border-white/12 bg-[#0B0D16]/85 px-3 py-1.5 sm:w-[192px]">
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span className="truncate text-white">{me.username}</span>
              <span
                className={`font-mono tabular-nums ${
                  me.hp <= 30 ? 'text-[#EF4444]' : 'text-[#34D399]'
                }`}
              >
                {me.hp} HP
              </span>
            </div>
            <div className="mt-1 h-2 w-full rounded-full bg-white/12">
              <div
                style={{ width: `${(me.hp / me.maxHp) * 100}%` }}
                className={`h-2 rounded-full transition-all ${
                  me.hp <= 30
                    ? 'bg-[#EF4444]'
                    : me.hp <= 55
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#34D399]'
                }`}
              />
            </div>
          </div>

          {/* Center live scan status */}
          <div className="hidden rounded-2xl border border-white/12 bg-[#0B0D16]/80 px-3.5 py-1 text-center sm:block">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-[#FCA5A5]">
              {!scannerReady
                ? 'Loading Person Scanner...'
                : personRect
                ? headLocked
                  ? 'Headshot Locked'
                  : personLocked
                  ? 'Target Locked · Tap Fire'
                  : 'Person Detected'
                : 'Point Camera at Person'}
            </div>
            <div className="font-display text-xs font-bold tracking-wide text-[#FFD066]">
              BATTLE GROUND · {formatLabel}{' '}
              {formatLabel !== '1v1' && (
                <span className="ml-1 font-mono text-[10px]">
                  <span className="text-[#93C5FD]">A:{teamAAlive}</span>
                  {' '}·{' '}
                  <span className="text-[#FCA5A5]">B:{teamBAlive}</span>
                </span>
              )}
            </div>
          </div>

          {/* Right compact tool icons */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onToggleShowGunHand();
              }}
              aria-label={settings.showGunHand ? 'Hide gun and hand' : 'Show gun and hand'}
              title={settings.showGunHand ? 'Gun & Hand ON' : 'Gun & Hand OFF'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#0B0D16]/85 sm:h-11 sm:w-11 ${
                settings.showGunHand
                  ? 'border-[#FFD066]/65 text-[#FFD066]'
                  : 'border-white/12 text-[#9CA3AF]'
              }`}
            >
              <Hand className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleToggleGyro()}
              aria-label={gyroEnabled ? 'Disable tilt aim' : 'Enable tilt aim'}
              title={gyroEnabled ? 'Tilt aim ON' : 'Tilt aim OFF'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#0B0D16]/85 sm:h-11 sm:w-11 ${
                gyroEnabled
                  ? 'border-[#34D399]/60 text-[#6EE7B7]'
                  : 'border-white/12 text-[#9CA3AF]'
              }`}
            >
              <Compass className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                recenterTarget();
              }}
              aria-label="Center target"
              title="Center target"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/85 text-[#FFD066] sm:h-11 sm:w-11"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/85 text-white sm:h-11 sm:w-11"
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
                const next = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(next);
                void startCamera(next);
              }}
              aria-label="Flip camera"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/85 text-[#60A5FA] sm:h-11 sm:w-11"
            >
              <FlipHorizontal2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                clearReloadTimer();
                stopAutoFire();
                const matchToNotify = match?.status === 'active' ? match.matchId : null;
                const myName = me?.username ?? profile.username;
                stopCamera();
                if (matchToNotify) {
                  void Promise.race([
                    notifyPvpPlayerLeft(matchToNotify, myName),
                    new Promise((resolve) => window.setTimeout(resolve, 350)),
                  ]).finally(() => {
                    onExit();
                  });
                } else {
                  onExit();
                }
              }}
              aria-label="Leave PvP"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/85 text-white sm:h-11 sm:w-11"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Row: PUBG-style Controls — BOM/GAS + Shield Left · Dual Weapon Switcher Center · Scope/Reload/FIRE Right */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-2">
            {/* Left: Shop + Shield + Frag Bomb & Smoke Gas */}
            <div className="flex flex-col items-start gap-1.5">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    soundEngine.playTap();
                    stopAutoFire();
                    setArmoryOpen(true);
                  }}
                  aria-label="Open gun shop"
                  className="flex h-8 shrink-0 touch-manipulation items-center gap-1 rounded-xl border border-[#F5B942]/45 bg-[#0B0D16]/85 px-2 text-[9.5px] font-bold text-[#FFD066] active:scale-95"
                >
                  <ShoppingBag className="h-3 w-3 shrink-0" />
                  <span>SHOP</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    handleShield();
                  }}
                  disabled={shieldCdSec > 0 || preCountdown !== null || !canPlayerFire}
                  aria-label="Activate shield"
                  className={`flex h-8 shrink-0 touch-manipulation items-center gap-1 rounded-xl border px-2 text-[9.5px] font-bold uppercase active:scale-95 disabled:opacity-45 ${
                    myShieldActive
                      ? 'border-[#93C5FD] bg-[#3B82F6] text-white'
                      : 'border-[#60A5FA]/60 bg-[#0B0D16]/85 text-[#60A5FA]'
                  }`}
                >
                  <Shield className="h-3 w-3" />
                  <span>{shieldCdSec > 0 ? `${shieldCdSec}s` : 'SHLD'}</span>
                </button>
              </div>
              <ThrowableButtons
                fragCount={fragCount}
                smokeCount={smokeCount}
                cooldownActive={throwCooldown}
                disabled={!canPlayerFire}
                activeHold={holdingThrow}
                onThrowFrag={handleThrowFrag}
                onThrowSmoke={handleThrowSmoke}
              />
            </div>

            {/* Center: Dual Weapon Slot Switcher (Slot 1 & Slot 2) */}
            <DualWeaponBar
              loadout={loadout}
              activeSlot={activeSlot}
              ammoBySlot={ammoBySlot}
              reloading={reloading}
              onSelectSlot={(slot) => {
                cancelHeldThrow();
                handleSwitchSlot(slot);
              }}
            />

            {/* Right: Dedicated PUBG FIRE Thumb Cluster (disabled immediately on KO!) */}
            <PubgFireCluster
              firing={firePressed}
              reloading={reloading}
              auto={activeWeapon.auto}
              scopeActive={scopeActive}
              scopeLabel={`${activeWeapon.scopeMaxZoom}×`}
              weaponHasScope={weaponHasScope}
              disabled={!canPlayerFire}
              throwMode={holdingThrow}
              onConfirmThrow={confirmHeldThrow}
              onCancelThrow={cancelHeldThrow}
              onFireStart={handleFireBtnStart}
              onFireEnd={handleFireBtnEnd}
              onReload={() => triggerReload()}
              onToggleScope={handleToggleScope}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
