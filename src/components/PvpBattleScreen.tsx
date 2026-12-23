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
import { GAME_IMAGES, GameSettings, TreasureKind } from '../types/game';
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
  finalizePvpTimeout,
  firePvpShot,
  launchPvpRematch,
  subscribePvpMatch,
  syncPvpPosition,
  votePvpRematch,
} from '../lib/pvpBattleService';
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

const MAX_AMMO = 6;
const RELOAD_MS = 1400;
const SHIELD_COOLDOWN_MS = 7000;
const DODGE_COOLDOWN_MS = 3200;

interface DamagePop {
  id: number;
  text: string;
  color: string;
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

  // Live combat state
  const [localPosX, setLocalPosX] = useState(0);
  const [ammo, setAmmo] = useState(MAX_AMMO);
  const [reloading, setReloading] = useState(false);
  const [shieldReadyAt, setShieldReadyAt] = useState(0);
  const [dodgeReadyAt, setDodgeReadyAt] = useState(0);
  const [laserFlash, setLaserFlash] = useState(false);
  const [hitFlash, setHitFlash] = useState(false);
  const [recoil, setRecoil] = useState(false);
  const [pops, setPops] = useState<DamagePop[]>([]);
  const [personRect, setPersonRect] = useState<ScreenRect | null>(null);

  const [preCountdown, setPreCountdown] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(90);
  const [voting, setVoting] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const localPosRef = useRef(0);
  const lastSyncPosRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const prevHitAtRef = useRef(0);
  const timeoutSentRef = useRef(false);
  const popIdRef = useRef(1);
  const keysRef = useRef<Set<string>>(new Set());

  const pushPop = useCallback((text: string, color: string) => {
    const id = popIdRef.current++;
    setPops((p) => [...p.slice(-3), { id, text, color }]);
    window.setTimeout(() => {
      setPops((p) => p.filter((x) => x.id !== id));
    }, 850);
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
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to PvP match
  useEffect(() => {
    timeoutSentRef.current = false;
    prevHitAtRef.current = 0;
    setAmmo(MAX_AMMO);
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
  }, [matchId, onSwitchMatch]);

  // Trigger red damage flash & vibration when we get hit
  useEffect(() => {
    if (!match) return;
    const me = match.players[authUser.uid];
    if (!me) return;
    if (prevHitAtRef.current > 0 && me.lastHitAtMs > prevHitAtRef.current) {
      setHitFlash(true);
      soundEngine.playRoundEnd();
      if (settings.vibrationEnabled && navigator.vibrate) {
        navigator.vibrate([60, 30, 40]);
      }
      window.setTimeout(() => setHitFlash(false), 260);
    }
    prevHitAtRef.current = me.lastHitAtMs;
  }, [match, authUser.uid, settings.vibrationEnabled]);

  // Match countdown & timer
  useEffect(() => {
    if (!match) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now < match.startAtMs) {
        setPreCountdown(Math.max(1, Math.ceil((match.startAtMs - now) / 1000)));
        setTimeLeft(match.durationSec);
        return;
      }
      setPreCountdown(null);
      const rem = Math.max(0, Math.ceil((match.endAtMs - now) / 1000));
      setTimeLeft(rem);
      if (rem <= 0 && match.status === 'active' && !timeoutSentRef.current) {
        timeoutSentRef.current = true;
        void finalizePvpTimeout(match.matchId);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [match]);

  // Optional live camera person-lock detection (same-room PvP bonus!)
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
        const people = await detectPeople(modelRef.current, videoRef.current, 0.45);
        if (people.length > 0) {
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
        } else {
          setPersonRect(null);
        }
      } catch {
        // ignore frame glitch
      } finally {
        running = false;
      }
    }, 550);
    return () => window.clearInterval(id);
  }, [cameraState, facingMode, match, scannerReady]);

  // Strafe movement loop (joystick + keyboard) synced cleanly to Firestore
  useEffect(() => {
    if (!match || match.status !== 'active') return;
    const id = window.setInterval(() => {
      let mx = movementRef.current.x;
      if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) mx -= 1;
      if (keysRef.current.has('d') || keysRef.current.has('arrowright')) mx += 1;
      mx = Math.max(-1, Math.min(1, mx));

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

  const triggerReload = useCallback(() => {
    if (reloading || ammo >= MAX_AMMO) return;
    setReloading(true);
    soundEngine.playTap();
    window.setTimeout(() => {
      setAmmo(MAX_AMMO);
      setReloading(false);
    }, RELOAD_MS);
  }, [ammo, reloading]);

  const oppId = match?.playerIds.find((id) => id !== authUser.uid) ?? '';
  const me = match?.players[authUser.uid];
  const opp = oppId ? match?.players[oppId] : undefined;

  // Hologram rival screen position (shifts opposite our strafe so strafing feels real!)
  const oppScreenOffsetPct = opp
    ? Math.max(-40, Math.min(40, (opp.posX - localPosX * 0.72) * 38))
    : 0;
  const hologramLocked = Math.abs(oppScreenOffsetPct) <= 13;
  const personLocked =
    personRect !== null &&
    isRectAimedAtCenter(personRect, window.innerWidth, window.innerHeight, 36);
  const isLocked = personLocked || hologramLocked;

  const handleFire = useCallback(async () => {
    if (!match || match.status !== 'active' || preCountdown !== null) return;
    if (reloading) return;
    if (ammo <= 0) {
      triggerReload();
      return;
    }

    const nextAmmo = ammo - 1;
    setAmmo(nextAmmo);
    setLaserFlash(true);
    setRecoil(true);
    soundEngine.playTap();
    window.setTimeout(() => setLaserFlash(false), 110);
    window.setTimeout(() => setRecoil(false), 130);

    if (settings.vibrationEnabled && navigator.vibrate) navigator.vibrate(20);

    if (nextAmmo <= 0) {
      setReloading(true);
      window.setTimeout(() => {
        setAmmo(MAX_AMMO);
        setReloading(false);
      }, RELOAD_MS);
    }

    const crit = personLocked || Math.abs(oppScreenOffsetPct) <= 5.5;
    const res = await firePvpShot(match.matchId, isLocked, crit);
    if (res.dodged) {
      pushPop('DODGED!', '#60A5FA');
    } else if (res.hit) {
      soundEngine.playCollect(crit ? TreasureKind.Chest : TreasureKind.Diamond, crit ? 3 : 1);
      pushPop(
        res.blocked ? `-${res.damage} BLOCKED` : crit ? `-${res.damage} CRIT!` : `-${res.damage}`,
        res.blocked ? '#60A5FA' : crit ? '#FFD066' : '#F87171'
      );
    } else {
      pushPop('MISS', '#9CA3AF');
    }
  }, [
    ammo,
    isLocked,
    match,
    oppScreenOffsetPct,
    personLocked,
    preCountdown,
    pushPop,
    reloading,
    settings.vibrationEnabled,
    triggerReload,
  ]);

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

  // Desktop keyboard shortcuts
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
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [handleDash, handleFire, handleShield, triggerReload]);

  const myShieldActive = Boolean(me && me.shieldUntilMs > nowMs);
  const oppShieldActive = Boolean(opp && opp.shieldUntilMs > nowMs);
  const oppDodging = Boolean(opp && opp.dodgeUntilMs > nowMs);
  const shieldCdSec = Math.max(0, Math.ceil((shieldReadyAt - nowMs) / 1000));
  const dodgeCdSec = Math.max(0, Math.ceil((dodgeReadyAt - nowMs) / 1000));
  const formattedTime = `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;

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
                    {isTie ? 'Draw!' : iWon ? 'Victory · KO!' : 'Defeat'}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {isTie ? 'Evenly Matched' : iWon ? me.username : opp.username}
                  </h1>
                  <p className="text-xs text-[#9CA6C2]">
                    Room {roomCode} · 1v1 PvP Virtual Shooter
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
                            {p.damageDealt} dmg · {p.shotsHit}/{p.shotsFired} hits
                          </div>
                        </div>
                      </div>
                      <div className="font-mono text-lg font-bold text-[#34D399] tabular-nums">
                        {p.hp} HP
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
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#08090F] select-none">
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

      {/* Shield / Hit Screen Edge Flash */}
      {myShieldActive && (
        <div className="pointer-events-none absolute inset-0 z-10 border-[6px] border-[#60A5FA]/65 shadow-[inset_0_0_55px_rgba(96,165,250,0.35)]" />
      )}
      {hitFlash && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-[#EF4444]/30" />
      )}

      {/* Real-Camera Person Lock Bracket (same-room bonus!) */}
      {personRect && (
        <div
          style={{
            left: Math.max(8, personRect.left),
            top: Math.max(8, personRect.top),
            width: Math.max(56, personRect.width),
            height: Math.max(80, personRect.height),
          }}
          className={`pointer-events-none absolute z-20 rounded-2xl border-2 transition-colors ${
            personLocked
              ? 'border-[#EF4444] shadow-[0_0_24px_rgba(239,68,68,0.65)]'
              : 'border-[#F5B942]/75'
          }`}
        >
          <span className="absolute -top-6 left-1 rounded-md bg-[#0B0D16]/90 px-2 py-0.5 text-[10px] font-bold text-[#FCA5A5]">
            {personLocked ? 'LOCKED · ' : ''}
            {opp.username}
          </span>
        </div>
      )}

      {/* Synchronized Rival Hologram Target (works everywhere, remote or close!) */}
      {!personRect && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <div
            style={{
              transform: `translateX(${oppScreenOffsetPct}vw)`,
            }}
            className={`flex flex-col items-center transition-transform duration-150 ${
              oppDodging ? 'opacity-45 scale-90' : 'opacity-100 scale-100'
            }`}
          >
            <div className="mb-1.5 w-24 rounded-full bg-[#0B0D16]/90 p-0.5 border border-white/15">
              <div
                style={{ width: `${(opp.hp / opp.maxHp) * 100}%` }}
                className="h-2 rounded-full bg-gradient-to-r from-[#EF4444] to-[#F59E0B] transition-all"
              />
            </div>
            <div
              className={`relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-2 transition-all ${
                oppShieldActive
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
            <div className="mt-1.5 rounded-lg border border-white/15 bg-[#0B0D16]/88 px-2.5 py-0.5 text-[10px] font-bold text-white">
              {opp.username} · {opp.hp} HP
            </div>
          </div>
        </div>
      )}

      {/* Laser Shot Tracer */}
      {laserFlash && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center">
          <div className="h-[54vh] w-1.5 rounded-full bg-gradient-to-t from-[#FFD066] via-[#F87171] to-white shadow-[0_0_18px_#EF4444]" />
        </div>
      )}

      {/* Pre-Match Countdown */}
      {preCountdown !== null && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#08090F]/78">
          <p className="text-xs font-semibold tracking-wider text-[#FFD066]">
            1v1 PvP Battle Starting
          </p>
          <div className="mt-2 font-display text-8xl font-extrabold text-white tabular-nums">
            {preCountdown}
          </div>
        </div>
      )}

      {/* Landscape HUD */}
      <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-3 sm:p-4 pt-safe pb-safe px-safe">
        {/* Top Row: My HP · Timer · Rival HP + Controls */}
        <div className="flex items-start justify-between gap-2">
          <div className="w-[155px] sm:w-[200px] rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span className="truncate text-white">{me.username}</span>
              <span className="font-mono text-[#34D399] tabular-nums">{me.hp}</span>
            </div>
            <div className="mt-1 h-2 w-full rounded-full bg-white/12">
              <div
                style={{ width: `${(me.hp / me.maxHp) * 100}%` }}
                className="h-2 rounded-full bg-[#34D399] transition-all"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3.5 py-1 text-center">
            <div className="text-[9px] font-semibold text-[#FCA5A5]">1v1 PvP</div>
            <div className={`font-mono text-base sm:text-lg font-bold tabular-nums ${timeLeft <= 15 ? 'text-[#F87171]' : 'text-white'}`}>
              {formattedTime}
            </div>
          </div>

          <div className="flex items-start gap-1.5">
            <div className="hidden sm:block w-[160px] rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold">
                <span className="truncate text-[#FCA5A5]">{opp.username}</span>
                <span className="font-mono text-[#F87171] tabular-nums">{opp.hp}</span>
              </div>
              <div className="mt-1 h-2 w-full rounded-full bg-white/12">
                <div
                  style={{ width: `${(opp.hp / opp.maxHp) * 100}%` }}
                  className="h-2 rounded-full bg-[#EF4444] transition-all"
                />
              </div>
            </div>
            <div className="pointer-events-auto flex items-center gap-1">
              <LandscapeFullscreenButton className="!h-9 !w-9 !bg-[#0B0D16]/90" />
              <button
                onClick={onToggleMute}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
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
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-[#60A5FA]"
              >
                {cameraState === 'live' ? <FlipHorizontal2 className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              </button>
              <button
                onClick={() => {
                  stopCamera();
                  onExit();
                }}
                aria-label="Leave PvP"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#0B0D16]/90 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Center Crosshair + Floating Hit Popups */}
        <div className="relative flex flex-col items-center justify-center">
          <div className="absolute -top-10 flex flex-col items-center gap-0.5">
            {pops.map((p) => (
              <span
                key={p.id}
                style={{ color: p.color }}
                className="font-display text-lg font-extrabold drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
              >
                {p.text}
              </span>
            ))}
          </div>

          <div
            className={`flex items-center justify-center rounded-full border-2 transition-transform duration-100 ${
              recoil ? 'scale-125' : 'scale-100'
            } ${
              isLocked
                ? 'h-12 w-12 border-[#EF4444] shadow-[0_0_20px_rgba(239,68,68,0.65)]'
                : 'h-9 w-9 border-white/45'
            }`}
          >
            <Crosshair className={`h-5 w-5 ${isLocked ? 'text-[#EF4444]' : 'text-white/70'}`} />
          </div>
        </div>

        {/* Bottom Landscape Controls: Left Strafe Joystick + Dash · Right Ammo + Shield + FIRE */}
        <div className="flex items-end justify-between gap-3">
          <div className="flex items-end gap-2.5">
            <MovementJoystick movementRef={movementRef} disabled={preCountdown !== null} />
            <button
              type="button"
              onClick={handleDash}
              disabled={dodgeCdSec > 0 || preCountdown !== null}
              className="pointer-events-auto flex h-12 min-w-[54px] flex-col items-center justify-center rounded-2xl border border-[#A78BFA]/50 bg-[#0B0D16]/90 px-2.5 text-[#C4B5FD] disabled:opacity-45"
            >
              <Wind className="h-4 w-4" />
              <span className="text-[9px] font-bold uppercase">
                {dodgeCdSec > 0 ? `${dodgeCdSec}s` : 'Dash'}
              </span>
            </button>
          </div>

          <div className="flex items-end gap-2">
            {/* Ammo Strip */}
            <button
              type="button"
              onClick={triggerReload}
              className="pointer-events-auto flex flex-col items-center rounded-2xl border border-white/12 bg-[#0B0D16]/90 px-3 py-1.5"
            >
              <div className="flex items-center gap-1">
                {Array.from({ length: MAX_AMMO }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-3 w-1.5 rounded-full ${
                      reloading ? 'bg-[#60A5FA]/50 animate-pulse' : idx < ammo ? 'bg-[#FFD066]' : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
              <span className="mt-0.5 text-[9px] font-bold uppercase text-[#CBD2E6]">
                {reloading ? 'Reload...' : `${ammo}/${MAX_AMMO}`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShield}
              disabled={shieldCdSec > 0 || preCountdown !== null}
              className={`pointer-events-auto flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold uppercase disabled:opacity-45 ${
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
              onClick={() => void handleFire()}
              disabled={preCountdown !== null}
              className={`pointer-events-auto flex h-16 w-16 sm:h-[74px] sm:w-[74px] flex-col items-center justify-center rounded-full border-2 font-display transition-transform active:scale-90 ${
                isLocked
                  ? 'border-[#FCA5A5] bg-[#EF4444] text-white shadow-[0_0_26px_rgba(239,68,68,0.65)]'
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
