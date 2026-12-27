import {
  Timestamp,
  doc,
  getDoc,
  getDocFromServer,
  increment,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { AvatarId } from '../types/game';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { MultiplayerRoomDoc, RoomPlayerDoc } from './multiplayerService';

import { PVP_WEAPONS, PvpWeaponId } from './pvpWeapons';

export type BattleTeam = 'A' | 'B';
export type BattleTeamFormat = '1v1' | '2v2' | '4v4';

export interface PvpPlayerState {
  uid: string;
  username: string;
  avatarId: AvatarId;
  team?: BattleTeam;
  hp: number;
  maxHp: number;
  posX: number; // -1..1 horizontal arena position
  weaponId?: PvpWeaponId;
  lastShotWeapon?: PvpWeaponId;
  lastHitCrit?: boolean;
  shieldUntilMs: number;
  dodgeUntilMs: number;
  lastShotAtMs: number;
  lastHitAtMs: number;
  lastHitDamage: number;
  shotsFired: number;
  shotsHit: number;
  damageDealt: number;
  lastThrowAtMs?: number;
  lastThrowType?: 'frag' | 'smoke';
  lastThrowX?: number;
  lastThrowY?: number;
}

export interface PvpLeaveNotice {
  uid: string;
  username: string;
  atMs: number;
}

export interface PvpMatchDoc {
  matchId: string;
  roomCode: string;
  hostId: string;
  status: 'active' | 'ended';
  durationSec: number;
  startAtMs: number;
  endAtMs: number;
  playerIds: string[];
  players: Record<string, PvpPlayerState>;
  winnerId: string; // uid or 'tie' or ''
  winnerTeam?: 'A' | 'B' | 'tie' | '';
  teamFormat?: BattleTeamFormat;
  rematchVotes: string[];
  nextMatchId: string;
  leaveNotice?: PvpLeaveNotice | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const PVP_DURATION_SEC = 0; // Unlimited time: last player standing wins!
export const PVP_MAX_HP = 100;
export const PVP_SHIELD_MS = 2200;
export const PVP_DODGE_MS = 650;

function safeName(raw: string): string {
  const cleaned = raw.trim().slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Hunter';
}

function makeInitialPlayer(
  uid: string,
  username: string,
  avatarId: AvatarId,
  team: BattleTeam = 'A'
): PvpPlayerState {
  return {
    uid,
    username: safeName(username),
    avatarId,
    team,
    hp: PVP_MAX_HP,
    maxHp: PVP_MAX_HP,
    posX: 0,
    weaponId: 'rifle',
    lastShotWeapon: 'rifle',
    lastHitCrit: false,
    shieldUntilMs: 0,
    dodgeUntilMs: 0,
    lastShotAtMs: 0,
    lastHitAtMs: 0,
    lastHitDamage: 0,
    shotsFired: 0,
    shotsHit: 0,
    damageDealt: 0,
  };
}

export async function createPvpMatch(
  room: MultiplayerRoomDoc,
  players: RoomPlayerDoc[]
): Promise<PvpMatchDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  if (players.length < 2) {
    throw new Error('Battle Ground requires at least 2 players in the room.');
  }

  // Idempotency guard
  const roomSnap = await getDoc(doc(db, 'rooms', room.code));
  if (roomSnap.exists()) {
    const latest = roomSnap.data() as MultiplayerRoomDoc;
    if (
      latest.currentMatchId &&
      (latest.status === 'starting' || latest.status === 'playing')
    ) {
      const existing = await getDoc(doc(db, 'pvpMatches', latest.currentMatchId));
      if (existing.exists()) {
        return existing.data() as PvpMatchDoc;
      }
    }
  }

  // Sort host first, then alternate players evenly into Team A and Team B
  const ordered = [...players]
    .sort((a, b) => Number(b.uid === room.hostId) - Number(a.uid === room.hostId))
    .slice(0, 8);

  const playerIds = ordered.map((p) => p.uid);
  const playerMap: Record<string, PvpPlayerState> = {};
  ordered.forEach((p, idx) => {
    const team: BattleTeam = idx % 2 === 0 ? 'A' : 'B';
    playerMap[p.uid] = makeInitialPlayer(p.uid, p.username, p.avatarId, team);
  });

  const teamFormat: BattleTeamFormat =
    room.maxPlayers >= 8 ? '4v4' : room.maxPlayers >= 4 ? '2v2' : '1v1';

  const now = Math.floor(Date.now());
  const matchId = `pvp_${room.code}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const startAtMs = now + 4000;
  const endAtMs = 0;

  const docData: PvpMatchDoc = {
    matchId,
    roomCode: room.code,
    hostId: room.hostId,
    status: 'active',
    durationSec: PVP_DURATION_SEC,
    startAtMs,
    endAtMs,
    playerIds,
    players: playerMap,
    winnerId: '',
    winnerTeam: '',
    teamFormat,
    rematchVotes: [],
    nextMatchId: '',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'pvpMatches', matchId), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'rooms', room.code), {
      status: 'starting',
      startAtMs,
      currentMatchId: matchId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return docData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pvpMatches/${matchId}`);
  }
}

// Per-match caches to eliminate read-modify-write transaction contention on mobile networks
const latestMatchCache = new Map<string, PvpMatchDoc>();
const predictedOppHp = new Map<string, { hp: number; atMs: number }>();
const lastMissSyncMs = new Map<string, number>();

// Estimated (Firestore server time - local device Date.now()) calibrated from fresh server snapshots
let serverClockOffsetMs = 0;
let serverClockCalibrated = false;
const OUTCOME_SYNC_WINDOW_MS = 650;

function recordServerClockSample(updatedAt?: Timestamp | null): void {
  if (!updatedAt || typeof updatedAt.toMillis !== 'function') return;
  const serverMs = updatedAt.toMillis();
  const sampleOffset = serverMs - Date.now();
  if (!serverClockCalibrated) {
    serverClockOffsetMs = sampleOffset;
    serverClockCalibrated = true;
  } else {
    // Smoothly track upward/minimal-latency server time so both phones align accurately
    serverClockOffsetMs = serverClockOffsetMs * 0.6 + sampleOffset * 0.4;
  }
}

/**
 * Returns how many ms this device should wait before revealing YOU WIN / YOU LOSE
 * so that the shooter (who receives the ACK first) and the opponent (who receives the
 * push slightly later) display the outcome at virtually the exact same real-world instant.
 */
export function getOutcomeRevealDelayMs(match: PvpMatchDoc): number {
  if (match.status !== 'ended') return 0;
  const endedAtServerMs =
    match.updatedAt && typeof match.updatedAt.toMillis === 'function'
      ? match.updatedAt.toMillis()
      : 0;
  if (endedAtServerMs <= 0 || !serverClockCalibrated) {
    return 0;
  }
  const targetRevealServerMs = endedAtServerMs + OUTCOME_SYNC_WINDOW_MS;
  const estimatedServerNowMs = Date.now() + serverClockOffsetMs;
  return Math.max(0, Math.min(750, Math.round(targetRevealServerMs - estimatedServerNowMs)));
}

function clearMatchPredictionCache(matchId: string): void {
  const prefix = `${matchId}:`;
  for (const key of predictedOppHp.keys()) {
    if (key.startsWith(prefix)) predictedOppHp.delete(key);
  }
  lastMissSyncMs.delete(matchId);
}

export async function syncPvpPosition(
  matchId: string,
  posX: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const clamped = Math.max(-1, Math.min(1, Number(posX.toFixed(2))));
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await updateDoc(ref, {
      [`players.${uid}.posX`]: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal motion sync drop or match already ended
  }
}

export async function activatePvpShield(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const now = Date.now();
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await updateDoc(ref, {
      [`players.${uid}.shieldUntilMs`]: now + PVP_SHIELD_MS,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // ignore contention or ended match
  }
}

export async function activatePvpDodge(matchId: string, nextPosX: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const now = Date.now();
  const clamped = Math.max(-1, Math.min(1, Number(nextPosX.toFixed(2))));
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await updateDoc(ref, {
      [`players.${uid}.dodgeUntilMs`]: now + PVP_DODGE_MS,
      [`players.${uid}.posX`]: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // ignore contention or ended match
  }
}

export async function selectPvpWeapon(
  matchId: string,
  weaponId: PvpWeaponId
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await updateDoc(ref, {
      [`players.${uid}.weaponId`]: weaponId,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal weapon sync drop or ended match
  }
}

export async function syncPvpThrow(
  matchId: string,
  type: 'frag' | 'smoke',
  xPct: number,
  yPct: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'pvpMatches', matchId);
  const clampedX = Math.max(8, Math.min(92, Number(xPct.toFixed(1))));
  const clampedY = Math.max(12, Math.min(86, Number(yPct.toFixed(1))));
  try {
    await updateDoc(ref, {
      [`players.${uid}.lastThrowAtMs`]: Date.now(),
      [`players.${uid}.lastThrowType`]: type,
      [`players.${uid}.lastThrowX`]: clampedX,
      [`players.${uid}.lastThrowY`]: clampedY,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal throw sync drop or ended match
  }
}

export async function applyPvpFragDamage(
  matchId: string,
  damageAmount: number,
  latestMatch?: PvpMatchDoc
): Promise<{ hit: boolean; damage: number; blocked: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid || damageAmount <= 0) return { hit: false, damage: 0, blocked: false };

  const ref = doc(db, 'pvpMatches', matchId);
  const now = Date.now();
  const m = latestMatch ?? latestMatchCache.get(matchId);
  if (!m || m.status !== 'active') return { hit: false, damage: 0, blocked: false };

  const me = m.players[uid];
  if (!me || me.hp <= 0) return { hit: false, damage: 0, blocked: false };

  const myTeam: BattleTeam = me.team ?? 'A';
  const enemyIds = m.playerIds.filter((id) => {
    if (id === uid) return false;
    const p = m.players[id];
    if (!p) return false;
    const pTeam: BattleTeam = p.team ?? (id === m.playerIds[0] ? 'A' : 'B');
    if (pTeam === myTeam) return false;
    const pred = predictedOppHp.get(`${matchId}:${id}`);
    const effHp = pred && now - pred.atMs < 1200 ? Math.min(p.hp, pred.hp) : p.hp;
    return effHp > 0;
  });
  const oppId = enemyIds[0];
  const opp = oppId ? m.players[oppId] : undefined;
  if (!opp || !oppId) return { hit: false, damage: 0, blocked: false };

  const oppShielded = opp.shieldUntilMs > now;
  const dmg = oppShielded
    ? Math.max(8, Math.round(damageAmount * 0.35))
    : Math.max(10, Math.round(damageAmount));

  const predKey = `${matchId}:${oppId}`;
  const prevPred = predictedOppHp.get(predKey);
  const baseHp = prevPred && now - prevPred.atMs < 1200 ? Math.min(opp.hp, prevPred.hp) : opp.hp;
  if (baseHp <= 0) return { hit: false, damage: 0, blocked: false };

  const nextOppHp = Math.max(0, baseHp - dmg);
  predictedOppHp.set(predKey, { hp: nextOppHp, atMs: now });

  const remainingEnemies = m.playerIds.filter((id) => {
    if (id === uid) return false;
    const p = m.players[id];
    if (!p) return false;
    const pTeam: BattleTeam = p.team ?? (id === m.playerIds[0] ? 'A' : 'B');
    if (pTeam === myTeam) return false;
    if (id === oppId) return nextOppHp > 0;
    const otherPred = predictedOppHp.get(`${matchId}:${id}`);
    const effHp = otherPred && now - otherPred.atMs < 1200 ? Math.min(p.hp, otherPred.hp) : p.hp;
    return effHp > 0;
  });

  const patch: Record<string, unknown> = {
    [`players.${uid}.damageDealt`]: increment(dmg),
    [`players.${oppId}.hp`]: nextOppHp,
    [`players.${oppId}.lastHitAtMs`]: now,
    [`players.${oppId}.lastHitDamage`]: dmg,
    [`players.${oppId}.lastHitCrit`]: true,
    updatedAt: serverTimestamp(),
  };

  if (remainingEnemies.length === 0) {
    patch.status = 'ended';
    patch.winnerId = uid;
    patch.winnerTeam = myTeam;
  }

  try {
    void updateDoc(ref, patch).catch(() => {});
  } catch {
    // ignore stale write
  }

  return { hit: true, damage: dmg, blocked: oppShielded };
}

export async function firePvpShot(
  matchId: string,
  landedHit: boolean,
  isCritical = false,
  weaponId: PvpWeaponId = 'rifle',
  latestMatch?: PvpMatchDoc
): Promise<{ hit: boolean; damage: number; blocked: boolean; dodged: boolean; crit: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };

  const spec = PVP_WEAPONS[weaponId] ?? PVP_WEAPONS.rifle;
  const ref = doc(db, 'pvpMatches', matchId);
  const now = Date.now();

  let m = latestMatch ?? latestMatchCache.get(matchId);
  if (!m) {
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
      }
      m = snap.data() as PvpMatchDoc;
      latestMatchCache.set(matchId, m);
    } catch {
      return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
    }
  }

  if (m.status !== 'active' || now < m.startAtMs - 500) {
    return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
  }

  const me = m.players[uid];
  if (!me || me.hp <= 0) {
    return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
  }

  // Throttle missed shots so auto-fire misses never jam the KO write on mobile networks
  if (!landedHit) {
    const prevMissAt = lastMissSyncMs.get(matchId) ?? 0;
    if (now - prevMissAt >= 320) {
      lastMissSyncMs.set(matchId, now);
      void updateDoc(ref, {
        [`players.${uid}.weaponId`]: spec.id,
        [`players.${uid}.lastShotWeapon`]: spec.id,
        [`players.${uid}.lastShotAtMs`]: now,
        [`players.${uid}.shotsFired`]: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
  }

  const myTeam: BattleTeam = me.team ?? 'A';
  // Prefer targeting an alive player on the opposite team (supports 1v1, 2v2, 4v4)
  const enemyIds = m.playerIds.filter((id) => {
    if (id === uid) return false;
    const p = m.players[id];
    if (!p) return false;
    const pTeam: BattleTeam = p.team ?? (id === m.playerIds[0] ? 'A' : 'B');
    if (pTeam === myTeam) return false;
    const pred = predictedOppHp.get(`${matchId}:${id}`);
    const effHp = pred && now - pred.atMs < 1200 ? Math.min(p.hp, pred.hp) : p.hp;
    return effHp > 0;
  });
  const oppId =
    enemyIds[0] ??
    m.playerIds.find((id) => id !== uid && (m.players[id]?.hp ?? 0) > 0) ??
    m.playerIds.find((id) => id !== uid);
  const opp = oppId ? m.players[oppId] : undefined;
  if (!opp || !oppId) {
    return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
  }

  const oppDodging = opp.dodgeUntilMs > now;
  if (oppDodging) {
    void updateDoc(ref, {
      [`players.${uid}.weaponId`]: spec.id,
      [`players.${uid}.lastShotWeapon`]: spec.id,
      [`players.${uid}.lastShotAtMs`]: now,
      [`players.${uid}.shotsFired`]: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return { hit: false, damage: 0, blocked: false, dodged: true, crit: false };
  }

  const oppShielded = opp.shieldUntilMs > now;
  const rawDamage = isCritical ? spec.critDamage : spec.damage;
  const damage = oppShielded ? Math.max(2, Math.round(rawDamage * 0.2)) : rawDamage;

  const predKey = `${matchId}:${oppId}`;
  const prevPred = predictedOppHp.get(predKey);
  const baseHp =
    prevPred && now - prevPred.atMs < 1200
      ? Math.min(opp.hp, prevPred.hp)
      : opp.hp;
  if (baseHp <= 0) {
    return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
  }
  const nextOppHp = Math.max(0, baseHp - damage);
  predictedOppHp.set(predKey, { hp: nextOppHp, atMs: now });

  // End match when all players on the enemy team are eliminated
  const remainingEnemies = m.playerIds.filter((id) => {
    if (id === uid) return false;
    const p = m.players[id];
    if (!p) return false;
    const pTeam: BattleTeam = p.team ?? (id === m.playerIds[0] ? 'A' : 'B');
    if (pTeam === myTeam) return false;
    if (id === oppId) return nextOppHp > 0;
    const otherPred = predictedOppHp.get(`${matchId}:${id}`);
    const effHp = otherPred && now - otherPred.atMs < 1200 ? Math.min(p.hp, otherPred.hp) : p.hp;
    return effHp > 0;
  });
  const ended = remainingEnemies.length === 0;

  const patch: Record<string, unknown> = {
    [`players.${uid}.weaponId`]: spec.id,
    [`players.${uid}.lastShotWeapon`]: spec.id,
    [`players.${uid}.lastShotAtMs`]: now,
    [`players.${uid}.shotsFired`]: increment(1),
    [`players.${uid}.shotsHit`]: increment(1),
    [`players.${uid}.damageDealt`]: increment(damage),
    [`players.${oppId}.hp`]: nextOppHp,
    [`players.${oppId}.lastHitAtMs`]: now,
    [`players.${oppId}.lastHitDamage`]: damage,
    [`players.${oppId}.lastHitCrit`]: isCritical,
    updatedAt: serverTimestamp(),
  };

  if (ended) {
    patch.status = 'ended';
    patch.winnerId = uid;
    patch.winnerTeam = myTeam;
  }

  // Send single atomic field-path write (zero transaction retries -> fast simultaneous push to both phones!)
  try {
    void updateDoc(ref, patch).catch(() => {
      // Match already ended or server rejected stale shot after KO
    });
  } catch (error) {
    console.error('[BATTLE GROUND] Shot update error:', error);
  }

  return { hit: true, damage, blocked: oppShielded, dodged: false, crit: isCritical };
}

/**
 * Safety net: if any client observes an entire team at 0 HP while status is still 'active',
 * immediately push the authoritative ended state via direct updateDoc.
 */
export async function finalizePvpElimination(match: PvpMatchDoc): Promise<void> {
  if (match.status !== 'active') return;
  let teamAAlive = 0;
  let teamBAlive = 0;
  match.playerIds.forEach((pid, idx) => {
    const p = match.players[pid];
    if (!p || p.hp <= 0) return;
    const team: BattleTeam = p.team ?? (idx % 2 === 0 ? 'A' : 'B');
    if (team === 'A') teamAAlive += 1;
    else teamBAlive += 1;
  });
  if (teamAAlive > 0 && teamBAlive > 0) return;

  const winnerTeam: 'A' | 'B' | 'tie' =
    teamAAlive > 0 ? 'A' : teamBAlive > 0 ? 'B' : 'tie';
  const winnerId =
    winnerTeam === 'tie'
      ? 'tie'
      : match.playerIds.find((pid, idx) => {
          const p = match.players[pid];
          const team: BattleTeam = p?.team ?? (idx % 2 === 0 ? 'A' : 'B');
          return team === winnerTeam && (p?.hp ?? 0) > 0;
        }) ??
        match.playerIds.find((pid, idx) => {
          const p = match.players[pid];
          const team: BattleTeam = p?.team ?? (idx % 2 === 0 ? 'A' : 'B');
          return team === winnerTeam;
        }) ??
        'tie';

  try {
    await updateDoc(doc(db, 'pvpMatches', match.matchId), {
      status: 'ended',
      winnerId,
      winnerTeam,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Another player already finalized the match
  }
}

export async function finalizePvpTimeout(matchId: string): Promise<void> {
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status === 'ended') return;

      let hpTeamA = 0;
      let hpTeamB = 0;
      m.playerIds.forEach((pid, idx) => {
        const p = m.players[pid];
        if (!p) return;
        const team: BattleTeam = p.team ?? (idx % 2 === 0 ? 'A' : 'B');
        if (team === 'A') hpTeamA += p.hp;
        else hpTeamB += p.hp;
      });
      const winnerTeam: 'A' | 'B' | 'tie' =
        hpTeamA > hpTeamB ? 'A' : hpTeamB > hpTeamA ? 'B' : 'tie';
      const winnerId =
        winnerTeam === 'tie'
          ? 'tie'
          : m.playerIds.find((pid, idx) => {
              const p = m.players[pid];
              const team: BattleTeam = p?.team ?? (idx % 2 === 0 ? 'A' : 'B');
              return team === winnerTeam;
            }) ?? 'tie';

      tx.update(ref, {
        status: 'ended',
        winnerId,
        winnerTeam,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // ignore concurrent finalize
  }
}

export async function votePvpRematch(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status !== 'ended' || m.rematchVotes.includes(uid)) return;
      tx.update(ref, {
        rematchVotes: [...m.rematchVotes, uid],
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // ignore
  }
}

export async function launchPvpRematch(prev: PvpMatchDoc): Promise<PvpMatchDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  const now = Math.floor(Date.now());
  const nextMatchId = `pvp_${prev.roomCode}_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const startAtMs = now + 4000;
  const endAtMs = 0;

  const nextPlayers: Record<string, PvpPlayerState> = {};
  prev.playerIds.forEach((pid, idx) => {
    const p = prev.players[pid];
    if (!p) return;
    const team: BattleTeam = p.team ?? (idx % 2 === 0 ? 'A' : 'B');
    nextPlayers[pid] = makeInitialPlayer(pid, p.username, p.avatarId, team);
  });

  const nextMatch: PvpMatchDoc = {
    matchId: nextMatchId,
    roomCode: prev.roomCode,
    hostId: prev.hostId,
    status: 'active',
    durationSec: PVP_DURATION_SEC,
    startAtMs,
    endAtMs,
    playerIds: prev.playerIds,
    players: nextPlayers,
    winnerId: '',
    winnerTeam: '',
    teamFormat: prev.teamFormat ?? (prev.playerIds.length >= 6 ? '4v4' : prev.playerIds.length >= 3 ? '2v2' : '1v1'),
    rematchVotes: [],
    nextMatchId: '',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'pvpMatches', nextMatchId), {
      ...nextMatch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'pvpMatches', prev.matchId), {
      nextMatchId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return nextMatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pvpMatches/${nextMatchId}`);
  }
}

export async function notifyPvpPlayerLeft(
  matchId: string,
  username: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await updateDoc(ref, {
      leaveNotice: {
        uid,
        username: safeName(username),
        atMs: Date.now(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal leave notice error
  }
}

export async function clearPvpLeaveNotice(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await updateDoc(ref, {
      leaveNotice: null,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // ignore contention
  }
}

export async function restartPvpMatch(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (!m.players[uid]) return;
      const resetPlayers: Record<string, PvpPlayerState> = {};
      m.playerIds.forEach((pid, idx) => {
        const prev = m.players[pid];
        if (!prev) return;
        const team: BattleTeam = prev.team ?? (idx % 2 === 0 ? 'A' : 'B');
        resetPlayers[pid] = {
          ...makeInitialPlayer(pid, prev.username, prev.avatarId, team),
          weaponId: prev.weaponId ?? 'pistol',
          lastShotWeapon: prev.weaponId ?? 'pistol',
        };
      });
      tx.update(ref, {
        players: resetPlayers,
        status: 'active',
        winnerId: '',
        winnerTeam: '',
        startAtMs: Date.now() + 3000,
        leaveNotice: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // ignore contention
  }
}

export function subscribePvpMatch(
  matchId: string,
  onMatch: (match: PvpMatchDoc | null) => void,
  onError: (msg: string) => void
): () => void {
  const ref = doc(db, 'pvpMatches', matchId);
  let disposed = false;
  let matchEnded = false;
  let lastUpdatedMs = -1;
  let pollInFlight = false;
  let pollTimer: number | null = null;

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const deliverSnapshotData = (
    data: PvpMatchDoc | null,
    fromServer: boolean
  ) => {
    if (disposed) return;
    if (!data) {
      latestMatchCache.delete(matchId);
      onMatch(null);
      return;
    }
    const updMs =
      data.updatedAt && typeof data.updatedAt.toMillis === 'function'
        ? data.updatedAt.toMillis()
        : 0;

    if (fromServer && updMs > 0) {
      recordServerClockSample(data.updatedAt);
    }

    // Drop stale snapshots older than what we already processed
    if (matchEnded && data.status !== 'ended') return;
    if (updMs > 0 && updMs < lastUpdatedMs && data.status !== 'ended') return;
    if (updMs > lastUpdatedMs) lastUpdatedMs = updMs;

    if (data.status === 'ended') {
      matchEnded = true;
      stopPolling();
      clearMatchPredictionCache(matchId);
    }
    latestMatchCache.set(matchId, data);
    onMatch(data);
  };

  const unsub = onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        deliverSnapshotData(null, !snap.metadata.fromCache);
        return;
      }
      const data = snap.data() as PvpMatchDoc;
      // Never reveal a premature local-only WIN before the server confirms the KO
      if (data.status === 'ended' && snap.metadata.hasPendingWrites) {
        return;
      }
      deliverSnapshotData(
        data,
        !snap.metadata.hasPendingWrites && !snap.metadata.fromCache
      );
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Lost PvP match sync.';
      console.error('[PVP BATTLE] subscribe error:', matchId, err);
      onError(msg);
    }
  );

  // Fast backup HTTP poll: guarantees mobile carriers / ColorOS / NAT never leave
  // the opponent waiting seconds on a stalled Firestore WebChannel stream.
  pollTimer = window.setInterval(() => {
    if (disposed || matchEnded || pollInFlight || document.hidden) return;
    pollInFlight = true;
    void getDocFromServer(ref)
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as PvpMatchDoc;
        const updMs =
          data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? data.updatedAt.toMillis()
            : 0;
        if (data.status === 'ended' || updMs > lastUpdatedMs) {
          deliverSnapshotData(data, true);
        }
      })
      .catch(() => {
        // Ignore transient poll errors; primary onSnapshot stays active
      })
      .finally(() => {
        pollInFlight = false;
      });
  }, 400);

  return () => {
    disposed = true;
    stopPolling();
    unsub();
  };
}
