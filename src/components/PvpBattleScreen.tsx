import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  Crown,
  FlipHorizontal2,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { GAME_IMAGES, GameSettings } from '../types/game';
import {
  ScreenRect,
  detectPeople,
  isRectAimedAtCenter,
  loadObjectScanner,
  mapBboxToCoverScreen,
} from '../lib/objectScanner';
import {
  PvpMatchDoc,
  activatePvpDodge,
  activatePvpShield,
  firePvpShot,
  launchPvpRematch,
  selectPvpWeapon,
  subscribePvpMatch,
  syncPvpPosition,
  votePvpRematch,
} from '../lib/pvpBattleService';
import {
  PVP_WEAPONS,
  PvpWeaponId,
  isValidPvpWeaponId,
} from '../lib/pvpWeapons';
import { FirstPersonWeapon, WeaponIconSvg } from './PvpWeaponGraphics';
import {
  BloodBurst,
  BloodSplatterLayer,
  BulletTracersLayer,
  SelfBloodOverlay,
  ShellEject,
  SparkBurst,
  TracerBurst,
  WeaponArmoryModal,
} from './PvpCombatVfx';
import { MovementJoystick, MovementVector } from './LandscapeControls';
import { LandscapeFullscreenButton } from './LandscapeGuard';
import { AvatarBadge } from './AvatarBadge';
import { requestLandscapeFullscreen } from '../lib/orientation';
import { soundEngine } from '../lib/audio';

interface PvpBattleScreenProps {
  matchId: string;
  roomCode: string;
  authUser: User;
  settings: GameSettings;
  onToggleMute: () => void;
  onSwitchMatch: (nextMatchId: string) => void;
  onExit: () => void;
}

const WEAPON_STORAGE_KEY = 'real_hunt_pvp_weapon_v1';
const SHIELD_COOLDOWN_MS = 7000;
const DODGE_COOLDOWN_MS = 3200;

interface DamagePop {
  id: number;
  text: string;
  color: string;
}

function loadSavedWeapon(): PvpWeaponId {
  try {
    const raw = window.localStorage.getItem(WEAPON_STORAGE_KEY);
    if (isValidPvpWeaponId(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'rifle';
}

export const PvpBattleScreen: React.FC<PvpBattleScreenProps> = ({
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
  const movementRef = useRef<MovementVector>({ x: 0, y: 0 });

  const [match, setMatch] = useState<PvpMatchDoc | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [cameraState, setCameraState] = useState<'live' | 'fallback'>('fallback');
  const [scannerReady, setScannerReady] = useState(false);

  // Weapon selection & armory state
  const [selectedWeapon, setSelectedWeapon] = useState<PvpWeaponId>(loadSavedWeapon);
  const [armoryOpen, setArmoryOpen] = useState(false);
  const activeWeapon = PVP_WEAPONS[selectedWeapon];

  // Live combat state
  const [localPosX, setLocalPosX] = useState(0);
  const [ammo, setAmmo] = useState(() => PVP_WEAPONS[loadSavedWeapon()].magSize);
  const [reloading, setReloading] = useState(false);
  const [shieldReadyAt, setShieldReadyAt] = useState(0);
  const [dodgeReadyAt, setDodgeReadyAt] = useState(0);
  const [muzzleFlash, setMuzzleFlash] = useState(false);
  const [hitFlash, setHitFlash] = useState(0);
  const [shakeTick, setShakeTick] = useState(0);
  const [hitmarker, setHitmarker] = useState<'none' | 'normal' | 'crit' | 'blocked'>('none');
  const [recoil, setRecoil] = useState(false);
  const [swayX, setSwayX] = useState(0);
  const [pops, setPops] = useState<DamagePop[]>([]);
  const [bloodBursts, setBloodBursts] = useState<BloodBurst[]>([]);
  const [sparkBursts, setSparkBursts] = useState<SparkBurst[]>([]);
  const [tracers, setTracers] = useState<TracerBurst[]>([]);
  const [shells, setShells] = useState<ShellEject[]>([]);
  const [personRect, setPersonRect] = useState<ScreenRect | null>(null);
  const [targetMode, setTargetMode] = useState<'camera' | 'remote'>('camera');
  const [oppDamagedFlash, setOppDamagedFlash] = useState(false);

  const [preCountdown, setPreCountdown] = useState<number | null>(null);
  const [voting, setVoting] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const localPosRef = useRef(0);
  const lastSyncPosRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const prevHitAtRef = useRef(0);
  const prevOppHitAtRef = useRef(0);
  const prevOppShotAtRef = useRef(0);
  const lastPersonSeenMsRef = useRef(0);
  const lastFireMsRef = useRef(0);
  const ammoRef = useRef(ammo);
  const reloadingRef = useRef(false);
  const reloadTimerRef = useRef<number | null>(null);
  const autoFireTimerRef = useRef<number | null>(null);
  const firingHeldRef = useRef(false);
  const popIdRef = useRef(1);
  const vfxIdRef = useRef(1);
  const keysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    ammoRef.current = ammo;
  }, [ammo]);

  useEffect(() => {
    reloadingRef.current = reloading;
  }, [reloading]);

  const clearReloadTimer = useCallback(() => {
    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
  }, []);

  const stopAutoFire = useCallback(() => {
    firingHeldRef.current = false;
    if (autoFireTimerRef.current !== null) {
      window.clearInterval(autoFireTimerRef.current);
      autoFireTimerRef.current = null;
    }
  }, []);

  const pushPop = useCallback((text: string, color: string) => {
    const id = popIdRef.current++;
    setPops((p) => [...p.slice(-3), { id, text, color }]);
    window.setTimeout(() => {
      setPops((p) => p.filter((x) => x.id !== id));
    }, 850);
  }, []);

  const spawnBloodBurst = useCallback(
    (xPct: number, yPct: number, crit: boolean) => {
      const id = vfxIdRef.current++;
      const burst: BloodBurst = {
        id,
        xPct,
        yPct,
        crit,
        scale: 0.92 + Math.random() * 0.34,
        rotation: Math.floor(Math.random() * 360),
      };
      setBloodBursts((prev) => [...prev.slice(-4), burst]);
      window.setTimeout(() => {
        setBloodBursts((prev) => prev.filter((b) => b.id !== id));
      }, 860);
    },
    []
  );

  const spawnSparkBurst = useCallback((xPct: number, yPct: number) => {
    const id = vfxIdRef.current++;
    setSparkBursts((prev) => [...prev.slice(-3), { id, xPct, yPct }]);
    window.setTimeout(() => {
      setSparkBursts((prev) => prev.filter((s) => s.id !== id));
    }, 520);
  }, []);

  const spawnShotVfx = useCallback(
    (weaponId: PvpWeaponId) => {
      const spec = PVP_WEAPONS[weaponId];
      const id = vfxIdRef.current++;
      const baseAngle = -14; // aims from bottom-right gun barrel up to center crosshair
      const angles = Array.from({ length: spec.pellets }, () => {
        const spreadDeg = (spec.spreadPx / 46) * 14;
        return baseAngle + (Math.random() - 0.5) * spreadDeg * 2;
      });
      setTracers((prev) => [
        ...prev.slice(-4),
        {
          id,
          angles,
          color: spec.tracerColor,
          glow: spec.tracerGlow,
          widthPx: spec.tracerWidthPx,
        },
      ]);
      window.setTimeout(() => {
        setTracers((prev) => prev.filter((t) => t.id !== id));
      }, 130);

      const shellId = vfxIdRef.current++;
      setShells((prev) => [
        ...prev.slice(-5),
        {
          id: shellId,
          color: spec.shellColor,
          isShotgun: weaponId === 'shotgun',
        },
      ]);
      window.setTimeout(() => {
        setShells((prev) => prev.filter((s) => s.id !== shellId));
      }, 540);
    },
    []
  );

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

  // Fullscreen landscape + camera + lazy person scanner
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
        // Hologram rival works smoothly even without vision model
      }
    })();
    return () => {
      cancelled = true;
      stopAutoFire();
      clearReloadTimer();
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to PvP match
  useEffect(() => {
    prevHitAtRef.current = 0;
    prevOppHitAtRef.current = 0;
    prevOppShotAtRef.current = 0;
    clearReloadTimer();
    stopAutoFire();
    const initialWeapon = loadSavedWeapon();
    setSelectedWeapon(initialWeapon);
    setAmmo(PVP_WEAPONS[initialWeapon].magSize);
    setReloading(false);
    setSyncError(null);
    return subscribePvpMatch(
      matchId,
      (m) => {
        setMatch(m);
        if (m && m.status === 'ended' && m.nextMatchId) {
          onSwitchMatch(m.nextMatchId);
        }
      },
      (msg) => setSyncError(msg)
    );
  }, [clearReloadTimer, matchId, onSwitchMatch, stopAutoFire]);

  // Sync initial preferred weapon to Firestore once match loads
  useEffect(() => {
    if (!match || match.status !== 'active') return;
    const me = match.players[authUser.uid];
    if (me && me.weaponId !== selectedWeapon) {
      void selectPvpWeapon(match.matchId, selectedWeapon);
    }
    // Only on initial match join
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.matchId]);

  // Trigger blood vignette, shake, pain audio & vibration when WE get hit
  useEffect(() => {
    if (!match) return;
    const me = match.players[authUser.uid];
    if (!me) return;
    if (prevHitAtRef.current > 0 && me.lastHitAtMs > prevHitAtRef.current) {
      setHitFlash((n) => n + 1);
      setShakeTick((n) => n + 1);
      soundEngine.playPlayerHitPain();
      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate(me.lastHitCrit ? [95, 35, 70] : [55, 25, 35]);
      }
      if (me.lastHitDamage > 0) {
        pushPop(
          me.lastHitCrit ? `-${me.lastHitDamage} HIT!` : `-${me.lastHitDamage}`,
          '#EF4444'
        );
      }
      window.setTimeout(() => setHitFlash(0), 520);
    }
    prevHitAtRef.current = me.lastHitAtMs;
  }, [match, authUser.uid, pushPop, settings.vibrationEnabled]);

  // Play opponent's distinct weapon gunfire sound & flash their HP bar when damaged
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
  }, [match, authUser.uid]);

  // Pre-match 3-2-1 countdown & active clock (NO match time limit — last standing wins!)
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

  // Fast live camera person detection (shows health bar right beside detected person!)
  useEffect(() => {
    if (cameraState !== 'live' || !scannerReady || !match || match.status !== 'active') {
      setPersonRect(null);
      return;
    }
    let running = false;
    const id = window.setInterval(async () => {
      if (running || !modelRef.current || !videoRef.current) return;
      running = true;
      try {
        const people = await detectPeople(modelRef.current, videoRef.current, 0.35);
        if (people.length > 0) {
          lastPersonSeenMsRef.current = Date.now();
          setPersonRect(
            mapBboxToCoverScreen(
              people[0].bbox,
              videoRef.current.videoWidth,
              videoRef.current.videoHeight,
              window.innerWidth,
              window.innerHeight,
              facingMode === 'user'
            )
          );
        } else if (Date.now() - lastPersonSeenMsRef.current > 900) {
          setPersonRect(null);
        }
      } catch {
        // ignore frame glitch
      } finally {
        running = false;
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [cameraState, facingMode, match, scannerReady]);

  // Strafe movement loop (joystick + keyboard) + subtle gun sway
  useEffect(() => {
    if (!match || match.status !== 'active') return;
    const id = window.setInterval(() => {
      let mx = movementRef.current.x;
      if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) mx -= 1;
      if (keysRef.current.has('d') || keysRef.current.has('arrowright')) mx += 1;
      mx = Math.max(-1, Math.min(1, mx));
      setSwayX(mx);

      if (Math.abs(mx) > 0.08) {
        const next = Math.max(-1, Math.min(1, localPosRef.current + mx * 0.075));
        localPosRef.current = next;
        setLocalPosX(next);

        const now = Date.now();
        if (now - lastSyncAtRef.current > 240 && Math.abs(next - lastSyncPosRef.current) > 0.05) {
          lastSyncAtRef.current = now;
          lastSyncPosRef.current = next;
          void syncPvpPosition(match.matchId, next);
        }
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [match]);

  const handleSelectWeapon = useCallback(
    (weaponId: PvpWeaponId) => {
      if (weaponId === selectedWeapon) return;
      stopAutoFire();
      clearReloadTimer();
      setSelectedWeapon(weaponId);
      setAmmo(PVP_WEAPONS[weaponId].magSize);
      setReloading(false);
      lastFireMsRef.current = 0;
      try {
        window.localStorage.setItem(WEAPON_STORAGE_KEY, weaponId);
      } catch {
        // ignore storage errors
      }
      if (match && match.status === 'active') {
        void selectPvpWeapon(match.matchId, weaponId);
      }
    },
    [clearReloadTimer, match, selectedWeapon, stopAutoFire]
  );

  const triggerReload = useCallback(
    (forceWeaponId?: PvpWeaponId) => {
      const w = PVP_WEAPONS[forceWeaponId ?? selectedWeapon];
      if (reloadingRef.current || ammoRef.current >= w.magSize) return;
      reloadingRef.current = true;
      setReloading(true);
      soundEngine.playReload(w.id);
      clearReloadTimer();
      reloadTimerRef.current = window.setTimeout(() => {
        setAmmo(w.magSize);
        ammoRef.current = w.magSize;
        reloadingRef.current = false;
        setReloading(false);
        reloadTimerRef.current = null;
      }, w.reloadMs);
    },
    [clearReloadTimer, selectedWeapon]
  );

  const oppId = match?.playerIds.find((id) => id !== authUser.uid) ?? '';
  const me = match?.players[authUser.uid];
  const opp = oppId ? match?.players[oppId] : undefined;

  const useCameraPersonTargeting =
    targetMode === 'camera' && cameraState === 'live' && scannerReady;

  const oppScreenOffsetPct = opp
    ? Math.max(-40, Math.min(40, (opp.posX - localPosX * 0.72) * 38))
    : 0;
  const hologramLocked =
    !useCameraPersonTargeting && Math.abs(oppScreenOffsetPct) <= activeWeapon.holoLockPct;
  const personLocked =
    personRect !== null &&
    isRectAimedAtCenter(
      personRect,
      window.innerWidth,
      window.innerHeight,
      activeWeapon.aimTolerancePx
    );
  const isLocked = personLocked || hologramLocked;

  const getImpactPointPct = useCallback((): { xPct: number; yPct: number } => {
    if (personRect) {
      const cx = ((personRect.left + personRect.width / 2) / window.innerWidth) * 100;
      const cy = ((personRect.top + personRect.height * 0.4) / window.innerHeight) * 100;
      return {
        xPct: Math.max(15, Math.min(85, cx + (Math.random() - 0.5) * 6)),
        yPct: Math.max(18, Math.min(78, cy + (Math.random() - 0.5) * 8)),
      };
    }
    return {
      xPct: Math.max(15, Math.min(85, 50 + oppScreenOffsetPct + (Math.random() - 0.5) * 5)),
      yPct: 48 + (Math.random() - 0.5) * 8,
    };
  }, [oppScreenOffsetPct, personRect]);

  const handleFire = useCallback(async () => {
    if (!match || match.status !== 'active' || preCountdown !== null || armoryOpen) return;
    if (reloadingRef.current) return;

    const now = Date.now();
    if (now - lastFireMsRef.current < activeWeapon.fireIntervalMs) return;

    if (ammoRef.current <= 0) {
      soundEngine.playEmptyClick();
      triggerReload();
      return;
    }

    lastFireMsRef.current = now;
    const nextAmmo = ammoRef.current - 1;
    ammoRef.current = nextAmmo;
    setAmmo(nextAmmo);

    // Distinct gunfire audio, muzzle flash, flying tracer, shell casing & recoil!
    soundEngine.playGunshot(activeWeapon.id);
    spawnShotVfx(activeWeapon.id);
    setMuzzleFlash(true);
    setRecoil(true);
    if (activeWeapon.shakeIntensity >= 5) {
      setShakeTick((n) => n + 1);
    }
    window.setTimeout(() => setMuzzleFlash(false), 90);
    window.setTimeout(() => setRecoil(false), Math.min(180, activeWeapon.fireIntervalMs * 0.85));

    if (settings.vibrationEnabled && navigator.vibrate) {
      navigator.vibrate(
        activeWeapon.id === 'sniper' || activeWeapon.id === 'shotgun' ? 45 : 18
      );
    }

    if (nextAmmo <= 0) {
      triggerReload();
    }

    const crit =
      personLocked ||
      (!useCameraPersonTargeting &&
        Math.abs(oppScreenOffsetPct) <= activeWeapon.holoCritPct);

    const res = await firePvpShot(match.matchId, isLocked, crit, activeWeapon.id);

    if (res.dodged) {
      pushPop('DODGED!', '#60A5FA');
    } else if (res.hit) {
      const impact = getImpactPointPct();
      if (res.blocked) {
        soundEngine.playShieldDeflect();
        spawnSparkBurst(impact.xPct, impact.yPct);
        setHitmarker('blocked');
        pushPop(`-${res.damage} BLOCKED`, '#60A5FA');
      } else {
        // Real crimson blood splatter & fleshy hitmarker sound!
        soundEngine.playBloodImpact(res.crit);
        spawnBloodBurst(impact.xPct, impact.yPct, res.crit);
        if (res.crit) {
          spawnBloodBurst(
            impact.xPct + (Math.random() - 0.5) * 6,
            impact.yPct + (Math.random() - 0.5) * 6,
            false
          );
        }
        setHitmarker(res.crit ? 'crit' : 'normal');
        pushPop(
          res.crit ? `-${res.damage} CRIT!` : `-${res.damage}`,
          res.crit ? '#FFD066' : '#F87171'
        );
      }
      window.setTimeout(() => setHitmarker('none'), 170);
    } else if (useCameraPersonTargeting && !personRect) {
      pushPop('NO TARGET', '#9CA3AF');
    } else {
      pushPop('MISS', '#9CA3AF');
    }
  }, [
    activeWeapon,
    armoryOpen,
    getImpactPointPct,
    isLocked,
    match,
    oppScreenOffsetPct,
    personLocked,
    personRect,
    preCountdown,
    pushPop,
    settings.vibrationEnabled,
    spawnBloodBurst,
    spawnShotVfx,
    spawnSparkBurst,
    triggerReload,
    useCameraPersonTargeting,
  ]);

  const startFirePress = useCallback(() => {
    void handleFire();
    if (!activeWeapon.auto || firingHeldRef.current) return;
    firingHeldRef.current = true;
    autoFireTimerRef.current = window.setInterval(() => {
      if (!firingHeldRef.current) {
        stopAutoFire();
        return;
      }
      void handleFire();
    }, activeWeapon.fireIntervalMs + 8);
  }, [activeWeapon.auto, activeWeapon.fireIntervalMs, handleFire, stopAutoFire]);

  const handleShield = useCallback(() => {
    if (!match || match.status !== 'active' || preCountdown !== null) return;
    if (Date.now() < shieldReadyAt) return;
    soundEngine.playTap();
    setShieldReadyAt(Date.now() + SHIELD_COOLDOWN_MS);
    pushPop('SHIELD UP!', '#60A5FA');
    void activatePvpShield(match.matchId);
  }, [match, preCountdown, pushPop, shieldReadyAt]);

  const handleDash = useCallback(() => {
    if (!match || match.status !== 'active' || preCountdown !== null) return;
    if (Date.now() < dodgeReadyAt) return;
    soundEngine.playTap();
    const dir = movementRef.current.x >= 0 ? 1 : -1;
    const jumped = Math.max(-1, Math.min(1, localPosRef.current + dir * 0.45));
    localPosRef.current = jumped;
    setLocalPosX(jumped);
    setDodgeReadyAt(Date.now() + DODGE_COOLDOWN_MS);
    pushPop('DASH!', '#C4B5FD');
    void activatePvpDodge(match.matchId, jumped);
  }, [dodgeReadyAt, match, preCountdown, pushPop]);

  // Desktop keyboard shortcuts (1-5 switch guns, Space fire, R reload, E shield, Shift dash)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.add(k);
      if (k === ' ') {
        e.preventDefault();
        void handleFire();
      } else if (k === 'e') {
        handleShield();
      } else if (k === 'shift') {
        handleDash();
      } else if (k === 'r') {
        triggerReload();
      } else if (k === '1') handleSelectWeapon('pistol');
      else if (k === '2') handleSelectWeapon('rifle');
      else if (k === '3') handleSelectWeapon('shotgun');
      else if (k === '4') handleSelectWeapon('smg');
      else if (k === '5') handleSelectWeapon('sniper');
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [handleDash, handleFire, handleSelectWeapon, handleShield, triggerReload]);

  const myShieldActive = Boolean(me && me.shieldUntilMs > nowMs);
  const oppShieldActive = Boolean(opp && opp.shieldUntilMs > nowMs);
  const oppDodging = Boolean(opp && opp.dodgeUntilMs > nowMs);
  const shieldCdSec = Math.max(0, Math.ceil((shieldReadyAt - nowMs) / 1000));
  const dodgeCdSec = Math.max(0, Math.ceil((dodgeReadyAt - nowMs) / 1000));
  const oppHpPct = opp ? Math.max(0, Math.min(100, (opp.hp / opp.maxHp) * 100)) : 0;
  const oppHpColor =
    oppHpPct > 55 ? '#34D399' : oppHpPct > 25 ? '#F59E0B' : '#EF4444';
  const oppWeaponName = opp?.weaponId && isValidPvpWeaponId(opp.weaponId)
    ? PVP_WEAPONS[opp.weaponId].shortName
    : 'AK-47';

  if (!match || !me || !opp) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#08090F] p-6 text-center px-safe">
        <p className="font-display text-xl font-bold text-white">Entering 1v1 Arena...</p>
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

  // ---- RESULTS & REMATCH ----
  if (match.status === 'ended') {
    const isTie = match.winnerId === 'tie';
    const iWon = match.winnerId === authUser.uid;
    const votedSet = new Set(match.rematchVotes);
    const iVoted = votedSet.has(authUser.uid);
    const canLaunch = match.rematchVotes.length >= 2 && !match.nextMatchId;

    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#08090F] px-4 py-4 pt-safe pb-safe px-safe">
        <div className="mx-auto flex min-h-full w-full max-w-4xl items-center justify-center">
          <div className="grid w-full grid-cols-1 gap-5 rounded-3xl border border-white/12 bg-[#111420] p-5 sm:grid-cols-12 sm:p-6">
            <div className="sm:col-span-7">
              <div className="flex items-center gap-3.5">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#EF4444]/20 text-[#FCA5A5]">
                  {isTie ? <Crown className="h-7 w-7 text-[#FFD066]" /> : <Trophy className="h-7 w-7 text-[#FFD066]" />}
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#FFD066]">
                    {isTie ? 'Draw!' : iWon ? 'Last Standing · KO Victory!' : 'Eliminated · Defeat'}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {isTie ? 'Evenly Matched' : iWon ? `${me.username} Wins!` : `${opp.username} Wins!`}
                  </h1>
                  <p className="text-xs text-[#9CA6C2]">
                    Room {roomCode} · Unlimited Time · Last Survivor Wins
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {[me, opp]
                  .sort((a, b) => b.hp - a.hp)
                  .map((p, idx) => (
                    <div
                      key={p.uid}
                      className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 ${
                        p.uid === authUser.uid
                          ? 'border-[#60A5FA]/50 bg-[#161B2D]'
                          : 'border-white/10 bg-[#0B0D16]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-[#FFD066]">#{idx + 1}</span>
                        <AvatarBadge avatarId={p.avatarId} size="sm" />
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {p.username}
                            {p.uid === authUser.uid ? ' (You)' : ''}
                          </div>
                          <div className="text-[11px] text-[#9CA6C2]">
                            {p.damageDealt} dmg · {p.shotsHit}/{p.shotsFired} hits ·{' '}
                            {isValidPvpWeaponId(p.weaponId) ? PVP_WEAPONS[p.weaponId].shortName : 'AK-47'}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`font-mono text-lg font-bold tabular-nums ${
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
              <div className="flex flex-col gap-2.5">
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
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F]"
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
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] text-sm font-bold text-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{launching ? 'Starting...' : 'Start Rematch'}</span>
                  </button>
                ) : (
                  <div className="rounded-xl bg-[#161B2D] p-3 text-center text-xs text-[#A8B0C8]">
                    Waiting for opponent to accept rematch...
                  </div>
                )}
                <button
                  onClick={() => {
                    stopCamera();
                    onExit();
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-white/12 text-xs font-semibold text-[#CBD2E6]"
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

  return (
    <div
      key={shakeTick > 0 ? `arena-${shakeTick % 2}` : 'arena'}
      className={`fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none ${
        shakeTick > 0 ? 'animate-pvp-shake' : ''
      }`}
    >
      {/* Live Rear Camera Backdrop */}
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
            src={GAME_IMAGES.modeFriendBattle}
            alt="PvP arena backdrop"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#08090F]/80 via-[#0C0F1C]/55 to-[#08090F]/90" />
        </div>
      )}

      {/* Shield Screen Border */}
      {myShieldActive && (
        <div className="pointer-events-none absolute inset-0 z-10 border-[6px] border-[#60A5FA]/65 shadow-[inset_0_0_55px_rgba(96,165,250,0.35)]" />
      )}

      {/* Full-Screen Blood Damage Vignette + Corner Drips (when WE get hit or low HP) */}
      <SelfBloodOverlay hitIntensity={hitFlash} hpRatio={me.hp / me.maxHp} />

      {/* Bullet Tracers + Shotgun Spread + Ejecting Shell Casings */}
      <BulletTracersLayer tracers={tracers} shells={shells} />

      {/* Directional Blood Splatters on Hit Opponent / Blue Shield Sparks */}
      <BloodSplatterLayer bursts={bloodBursts} sparks={sparkBursts} />

      {/* Real-Camera Person Detection Bracket + Vertical Health Bar RIGHT BESIDE the Person */}
      {personRect && (() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const boxLeft = Math.max(12, Math.min(vw - 68, personRect.left));
        const boxTop = Math.max(64, Math.min(vh - 104, personRect.top));
        const boxWidth = Math.max(58, Math.min(vw - boxLeft - 12, personRect.width));
        const boxHeight = Math.max(92, Math.min(vh - boxTop - 28, personRect.height));
        const placeOnRight = boxLeft + boxWidth + 64 < vw;
        const barHeight = Math.max(88, Math.min(180, boxHeight));

        return (
          <div
            style={{
              left: boxLeft,
              top: boxTop,
              width: boxWidth,
              height: boxHeight,
            }}
            className={`pointer-events-none absolute z-20 rounded-2xl border-2 transition-colors ${
              oppDamagedFlash
                ? 'border-[#DC2626] bg-[#991B1B]/35 shadow-[0_0_32px_rgba(220,38,38,0.9)]'
                : personLocked
                ? 'border-[#EF4444] shadow-[0_0_24px_rgba(239,68,68,0.65)]'
                : oppShieldActive
                ? 'border-[#60A5FA] shadow-[0_0_22px_rgba(96,165,250,0.55)]'
                : 'border-[#F5B942]/85'
            }`}
          >
            {/* Top label tag with opponent's chosen weapon */}
            <span
              className={`absolute -top-6 left-0 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                personLocked
                  ? 'bg-[#EF4444] text-white'
                  : 'bg-[#0B0D16]/90 text-[#FFD066]'
              }`}
            >
              {oppShieldActive && <Shield className="h-3 w-3 text-[#60A5FA]" />}
              {personLocked ? 'LOCKED · ' : ''}
              {opp.username} · {oppWeaponName}
            </span>

            {/* Vertical Health Bar attached RIGHT BESIDE the detected person */}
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

      {/* Camera Scanning Hint when in Camera mode and no person detected yet */}
      {useCameraPersonTargeting && !personRect && (
        <div className="pointer-events-none absolute inset-x-0 top-16 sm:top-20 z-20 flex justify-center px-4">
          <div className="rounded-xl border border-[#F5B942]/45 bg-[#0B0D16]/88 px-3.5 py-1.5 text-center text-[11px] font-semibold text-[#FFD066]">
            Point camera at your opponent — health bar appears beside them!
          </div>
        </div>
      )}

      {/* Synchronized Rival Hologram Target (Remote mode or camera fallback) */}
      {!useCameraPersonTargeting && !personRect && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div
            style={{
              transform: `translateX(${oppScreenOffsetPct}vw)`,
            }}
            className={`flex items-center gap-3 transition-transform duration-150 ${
              oppDodging ? 'opacity-45 scale-90' : 'opacity-100 scale-100'
            }`}
          >
            <div className="flex flex-col items-center">
              <div
                className={`relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 transition-all ${
                  oppDamagedFlash
                    ? 'border-[#DC2626] bg-[#991B1B]/55'
                    : oppShieldActive
                    ? 'border-[#60A5FA] bg-[#3B82F6]/20 shadow-[0_0_32px_rgba(96,165,250,0.65)]'
                    : hologramLocked
                    ? 'border-[#EF4444] bg-[#EF4444]/18 shadow-[0_0_32px_rgba(239,68,68,0.6)]'
                    : 'border-[#F5B942]/75 bg-[#0B0D16]/55'
                }`}
              >
                <AvatarBadge avatarId={opp.avatarId} size="lg" />
                {oppShieldActive && (
                  <Shield className="absolute -bottom-2 -right-2 h-6 w-6 text-[#60A5FA] fill-[#0B0D16]" />
                )}
              </div>
              <div className="mt-1.5 rounded-lg border border-white/15 bg-[#0B0D16]/88 px-2.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                {opp.username} · {oppWeaponName}
              </div>
            </div>

            {/* Vertical Health Bar beside hologram rival too */}
            <div className="flex h-28 flex-col items-center justify-between rounded-xl border border-white/20 bg-[#0B0D16]/90 px-1.5 py-1.5">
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
        </div>
      )}

      {/* First-Person Animated Weapon Viewmodel (bottom-center-right above controls) */}
      <div className="pointer-events-none absolute bottom-12 right-[18%] sm:bottom-14 sm:right-[26%] z-20">
        <FirstPersonWeapon
          weaponId={activeWeapon.id}
          recoilKickPx={activeWeapon.recoilKickPx}
          recoilRotDeg={activeWeapon.recoilRotDeg}
          firing={muzzleFlash}
          reloading={reloading}
          swayX={swayX}
          muzzleColor={activeWeapon.muzzleColor}
          muzzleScale={activeWeapon.muzzleScale}
        />
      </div>

      {/* Pre-Match Countdown (with quick Gun selector access!) */}
      {preCountdown !== null && !armoryOpen && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#08090F]/78">
          <p className="text-xs font-semibold tracking-wider text-[#FFD066]">
            1v1 PvP Battle Starting
          </p>
          <div className="mt-1 font-display text-7xl sm:text-8xl font-extrabold text-white tabular-nums">
            {preCountdown}
          </div>
          <button
            type="button"
            onClick={() => setArmoryOpen(true)}
            className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#FFD066]/60 bg-[#141826] px-4 text-xs font-bold text-[#FFD066]"
          >
            <WeaponIconSvg weaponId={activeWeapon.id} className="h-6 w-12" />
            <span>{activeWeapon.shortName} · Change Gun</span>
          </button>
        </div>
      )}

      {/* Armory Gun Selector Modal */}
      {armoryOpen && (
        <WeaponArmoryModal
          selectedId={selectedWeapon}
          onSelect={handleSelectWeapon}
          onClose={() => setArmoryOpen(false)}
        />
      )}

      {/* Landscape HUD */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-4 pt-safe pb-safe px-safe">
        {/* Top Row: My HP · Status · Rival Controls */}
        <div className="flex items-start justify-between gap-2">
          <div className="w-[155px] sm:w-[200px] rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span className="truncate text-white">{me.username}</span>
              <span
                className={`font-mono tabular-nums ${
                  me.hp <= 30 ? 'text-[#EF4444]' : 'text-[#34D399]'
                }`}
              >
                {me.hp}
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

          <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3.5 py-1 text-center">
            <div className="text-[9px] font-semibold text-[#FCA5A5]">1v1 PvP</div>
            <div className="font-display text-xs sm:text-sm font-bold text-[#FFD066] tracking-wide">
              LAST STANDING
            </div>
          </div>

          <div className="flex shrink-0 items-start gap-1.5">
            {cameraState === 'live' && scannerReady && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setTargetMode((m) => (m === 'camera' ? 'remote' : 'camera'));
                }}
                className={`pointer-events-auto h-10 sm:h-11 shrink-0 rounded-xl border px-2.5 text-[10px] font-bold uppercase transition-colors whitespace-nowrap ${
                  targetMode === 'camera'
                    ? 'border-[#34D399]/55 bg-[#0B0D16]/90 text-[#6EE7B7]'
                    : 'border-[#A78BFA]/55 bg-[#0B0D16]/90 text-[#C4B5FD]'
                }`}
              >
                {targetMode === 'camera' ? 'Camera' : 'Remote'}
              </button>
            )}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1">
              <LandscapeFullscreenButton className="!h-10 !w-10 sm:!h-11 sm:!w-11 !bg-[#0B0D16]/90" />
              <button
                onClick={onToggleMute}
                aria-label={settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
                className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
              >
                {settings.sfxEnabled ? <Volume2 className="h-4 w-4 text-[#60A5FA]" /> : <VolumeX className="h-4 w-4 text-[#9CA3AF]" />}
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
                {cameraState === 'live' ? <FlipHorizontal2 className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              </button>
              <button
                onClick={() => {
                  stopAutoFire();
                  clearReloadTimer();
                  stopCamera();
                  onExit();
                }}
                aria-label="Leave PvP"
                className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Center Crosshair + Tactical Hitmarker + Floating Damage Popups */}
        <div className="relative flex flex-col items-center justify-center">
          <div className="absolute -top-11 flex flex-col items-center gap-0.5">
            {pops.map((p) => (
              <span
                key={p.id}
                style={{ color: p.color }}
                className="font-display text-lg font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
              >
                {p.text}
              </span>
            ))}
          </div>

          <div
            className={`relative flex items-center justify-center rounded-full border-2 transition-transform duration-100 ${
              recoil ? 'scale-125' : 'scale-100'
            } ${
              isLocked
                ? 'h-12 w-12 border-[#EF4444] shadow-[0_0_20px_rgba(239,68,68,0.65)]'
                : 'h-9 w-9 border-white/45'
            }`}
          >
            <Crosshair className={`h-5 w-5 ${isLocked ? 'text-[#EF4444]' : 'text-white/70'}`} />

            {/* Crisp diagonal X hitmarker confirmation */}
            {hitmarker !== 'none' && (
              <svg viewBox="0 0 40 40" className="absolute -inset-2 h-16 w-16">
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

        {/* Bottom Landscape Controls: Left Strafe Joystick + Dash + Gun Selector · Right Ammo + Shield + FIRE */}
        <div className="flex items-end justify-between gap-2">
          <div className="flex shrink-0 items-end gap-2">
            <MovementJoystick movementRef={movementRef} disabled={preCountdown !== null} />
            <button
              type="button"
              onClick={handleDash}
              disabled={dodgeCdSec > 0 || preCountdown !== null}
              className="pointer-events-auto flex h-12 min-w-[52px] shrink-0 flex-col items-center justify-center rounded-2xl border border-[#A78BFA]/50 bg-[#0B0D16]/90 px-2 text-[#C4B5FD] disabled:opacity-45"
            >
              <Wind className="h-4 w-4" />
              <span className="text-[9px] font-bold uppercase">
                {dodgeCdSec > 0 ? `${dodgeCdSec}s` : 'Dash'}
              </span>
            </button>

            {/* Gun Armory Selector Pill */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                stopAutoFire();
                setArmoryOpen(true);
              }}
              className="pointer-events-auto flex h-12 shrink-0 items-center gap-1.5 rounded-2xl border border-[#FFD066]/45 bg-[#0B0D16]/92 px-2.5 text-left"
            >
              <WeaponIconSvg weaponId={activeWeapon.id} className="h-7 w-12 shrink-0" />
              <div className="leading-tight">
                <div className="text-[10px] font-extrabold text-white whitespace-nowrap">
                  {activeWeapon.shortName}
                </div>
                <div className="text-[8px] font-mono text-[#FFD066] uppercase">
                  {activeWeapon.caliber} · Swap
                </div>
              </div>
            </button>
          </div>

          <div className="flex shrink-0 flex-nowrap items-end gap-1.5 sm:gap-2">
            {/* Ammo / Reload Button */}
            <button
              type="button"
              onClick={() => triggerReload()}
              className="pointer-events-auto flex min-h-[44px] min-w-[66px] shrink-0 flex-col items-center justify-center rounded-2xl border border-white/15 bg-[#0B0D16]/90 px-2.5 py-1.5"
            >
              <span className="font-mono text-sm font-extrabold leading-none text-[#FFD066] tabular-nums">
                {reloading ? '···' : ammo}
                <span className="text-[10px] font-semibold text-[#9CA6C2]">
                  /{activeWeapon.magSize}
                </span>
              </span>
              <span className="mt-1 text-[8px] font-bold uppercase text-[#CBD2E6]">
                {reloading ? 'Reload' : activeWeapon.auto ? 'Auto · R' : 'Reload'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShield}
              disabled={shieldCdSec > 0 || preCountdown !== null}
              className={`pointer-events-auto flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold uppercase disabled:opacity-45 ${
                myShieldActive
                  ? 'border-[#93C5FD] bg-[#3B82F6] text-white'
                  : 'border-[#60A5FA]/60 bg-[#0B0D16]/90 text-[#60A5FA]'
              }`}
            >
              <Shield className="h-5 w-5" />
              <span>{shieldCdSec > 0 ? `${shieldCdSec}s` : 'Shield'}</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                startFirePress();
              }}
              onPointerUp={stopAutoFire}
              onPointerCancel={stopAutoFire}
              onPointerLeave={stopAutoFire}
              disabled={preCountdown !== null}
              className={`pointer-events-auto flex h-16 w-16 sm:h-[74px] sm:w-[74px] shrink-0 touch-none flex-col items-center justify-center rounded-full border-2 font-display transition-transform active:scale-90 ${
                isLocked
                  ? 'border-[#FCA5A5] bg-[#EF4444] text-white shadow-[0_0_26px_rgba(239,68,68,0.7)]'
                  : 'border-[#FFD066]/70 bg-[#F5B942] text-[#08090F]'
              }`}
            >
              <Zap className="h-6 w-6" />
              <span className="text-[10px] font-extrabold uppercase">Fire</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
