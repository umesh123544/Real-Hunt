import {
  Timestamp,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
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

export async function syncPvpPosition(
  matchId: string,
  posX: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const clamped = Math.max(-1, Math.min(1, Number(posX.toFixed(2))));
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status !== 'active' || !m.players[uid]) return;
      tx.update(ref, {
        [`players.${uid}.posX`]: clamped,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal motion sync drop
  }
}

export async function activatePvpShield(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const now = Date.now();
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status !== 'active' || !m.players[uid]) return;
      tx.update(ref, {
        [`players.${uid}.shieldUntilMs`]: now + PVP_SHIELD_MS,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // ignore contention
  }
}

export async function activatePvpDodge(matchId: string, nextPosX: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const now = Date.now();
  const clamped = Math.max(-1, Math.min(1, Number(nextPosX.toFixed(2))));
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status !== 'active' || !m.players[uid]) return;
      tx.update(ref, {
        [`players.${uid}.dodgeUntilMs`]: now + PVP_DODGE_MS,
        [`players.${uid}.posX`]: clamped,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // ignore contention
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
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status !== 'active' || !m.players[uid]) return;
      tx.update(ref, {
        [`players.${uid}.weaponId`]: weaponId,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // non-fatal weapon sync drop
  }
}

export async function firePvpShot(
  matchId: string,
  landedHit: boolean,
  isCritical = false,
  weaponId: PvpWeaponId = 'rifle'
): Promise<{ hit: boolean; damage: number; blocked: boolean; dodged: boolean; crit: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };

  const spec = PVP_WEAPONS[weaponId] ?? PVP_WEAPONS.rifle;
  const ref = doc(db, 'pvpMatches', matchId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
      }
      const m = snap.data() as PvpMatchDoc;
      const now = Date.now();
      if (m.status !== 'active' || now < m.startAtMs - 500) {
        return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
      }

      const me = m.players[uid];
      if (!me) {
        return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
      }
      const myTeam: BattleTeam = me.team ?? 'A';
      // Prefer targeting an alive player on the opposite team (supports 1v1, 2v2, 4v4)
      const enemyIds = m.playerIds.filter((id) => {
        if (id === uid) return false;
        const p = m.players[id];
        if (!p) return false;
        const pTeam: BattleTeam = p.team ?? (id === m.playerIds[0] ? 'A' : 'B');
        return pTeam !== myTeam && p.hp > 0;
      });
      const oppId =
        enemyIds[0] ??
        m.playerIds.find((id) => id !== uid && (m.players[id]?.hp ?? 0) > 0) ??
        m.playerIds.find((id) => id !== uid);
      const opp = oppId ? m.players[oppId] : undefined;
      if (!opp || !oppId) {
        return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
      }

      const nextMe: PvpPlayerState = {
        ...me,
        weaponId: spec.id,
        lastShotWeapon: spec.id,
        lastShotAtMs: now,
        shotsFired: me.shotsFired + 1,
      };

      if (!landedHit) {
        tx.update(ref, {
          players: { ...m.players, [uid]: nextMe },
          updatedAt: serverTimestamp(),
        });
        return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
      }

      const oppDodging = opp.dodgeUntilMs > now;
      if (oppDodging) {
        tx.update(ref, {
          players: { ...m.players, [uid]: nextMe },
          updatedAt: serverTimestamp(),
        });
        return { hit: false, damage: 0, blocked: false, dodged: true, crit: false };
      }

      const oppShielded = opp.shieldUntilMs > now;
      const rawDamage = isCritical ? spec.critDamage : spec.damage;
      const damage = oppShielded ? Math.max(2, Math.round(rawDamage * 0.2)) : rawDamage;
      const nextOppHp = Math.max(0, opp.hp - damage);

      nextMe.shotsHit = me.shotsHit + 1;
      nextMe.damageDealt = me.damageDealt + damage;

      const nextOpp: PvpPlayerState = {
        ...opp,
        hp: nextOppHp,
        lastHitAtMs: now,
        lastHitDamage: damage,
        lastHitCrit: isCritical,
      };

      const nextPlayers = {
        ...m.players,
        [uid]: nextMe,
        [oppId]: nextOpp,
      };

      // End match when all players on the enemy team are eliminated
      const remainingEnemies = m.playerIds.filter((id) => {
        if (id === uid) return false;
        const p = nextPlayers[id];
        if (!p) return false;
        const pTeam: BattleTeam = p.team ?? (id === m.playerIds[0] ? 'A' : 'B');
        return pTeam !== myTeam && p.hp > 0;
      });
      const ended = remainingEnemies.length === 0;
      tx.update(ref, {
        players: nextPlayers,
        status: ended ? 'ended' : 'active',
        winnerId: ended ? uid : '',
        winnerTeam: ended ? myTeam : '',
        updatedAt: serverTimestamp(),
      });

      return { hit: true, damage, blocked: oppShielded, dodged: false, crit: isCritical };
    });
  } catch (error) {
    console.error('[BATTLE GROUND] Shot transaction error:', error);
    return { hit: false, damage: 0, blocked: false, dodged: false, crit: false };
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
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (m.status !== 'active' || !m.players[uid]) return;
      tx.update(ref, {
        leaveNotice: {
          uid,
          username: safeName(username),
          atMs: Date.now(),
        },
        updatedAt: serverTimestamp(),
      });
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
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PvpMatchDoc;
      if (!m.players[uid]) return;
      tx.update(ref, {
        leaveNotice: null,
        updatedAt: serverTimestamp(),
      });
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
  return onSnapshot(
    doc(db, 'pvpMatches', matchId),
    (snap) => {
      onMatch(snap.exists() ? (snap.data() as PvpMatchDoc) : null);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Lost PvP match sync.';
      console.error('[PVP BATTLE] subscribe error:', matchId, err);
      onError(msg);
    }
  );
}
