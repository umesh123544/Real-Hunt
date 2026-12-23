import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { AvatarId, TreasureKind } from '../types/game';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { MultiplayerRoomDoc, RoomPlayerDoc } from './multiplayerService';
import {
  BATTLE_COMBO_WINDOW_MS,
  BATTLE_DURATION_SEC,
  generateDeterministicSeed,
  generateSeededTreasures,
  getComboBonus,
} from './battleSeed';

export interface BattleMatchDoc {
  matchId: string;
  roomCode: string;
  hostId: string;
  status: 'active' | 'ended';
  durationSec: number;
  startAtMs: number;
  endAtMs: number;
  treasureSeed: number;
  totalTreasures: number;
  playerIds: string[];
  winnerIds: string[];
  rematchVotes: string[];
  nextMatchId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BattleTreasureDoc {
  id: string;
  kind: TreasureKind;
  points: number;
  azimuth: number;
  elevation: number;
  distance: number;
  collectedBy: string;
  collectedByName: string;
  collectedAtMs: number;
}

export interface BattleScoreDoc {
  uid: string;
  username: string;
  avatarId: AvatarId;
  score: number;
  treasuresCollected: number;
  comboCount: number;
  bestCombo: number;
  comboBonusTotal: number;
  lastCollectAtMs: number;
  online: boolean;
  updatedAt?: Timestamp | null;
}

export interface CollectTreasureOutcome {
  ok: boolean;
  reason?: 'already_collected' | 'match_ended' | 'not_started' | 'error';
  errorMessage?: string;
  collectedByName?: string;
  pointsAwarded: number;
  comboCount: number;
  comboBonus: number;
}

/** Fetches an existing shared match by ID (used for refresh/reconnect recovery). */
export async function loadExistingMatch(
  matchId: string
): Promise<BattleMatchDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'matches', matchId));
    return snap.exists() ? (snap.data() as BattleMatchDoc) : null;
  } catch (error) {
    console.error('[REAL HUNT] Failed to load existing match:', matchId, error);
    return null;
  }
}

/**
 * PHASE 4A: Atomically creates a shared Friend Battle match, all deterministic
 * treasures (from one seed), initial score docs (0), and updates the room's
 * currentMatchId + synchronized 5-second startAtMs timestamp.
 */
export async function createBattleMatch(
  room: MultiplayerRoomDoc,
  players: RoomPlayerDoc[],
  isRematch = false
): Promise<BattleMatchDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in to start a match.');
  if (players.length < 2) {
    throw new Error('At least 2 players are required to start a multiplayer match.');
  }

  // Idempotency guard: never create a duplicate match if this room already has one active
  if (!isRematch) {
    const roomSnap = await getDoc(doc(db, 'rooms', room.code));
    if (roomSnap.exists()) {
      const latestRoom = roomSnap.data() as MultiplayerRoomDoc;
      if (
        latestRoom.currentMatchId &&
        (latestRoom.status === 'starting' || latestRoom.status === 'playing')
      ) {
        const existingMatch = await loadExistingMatch(latestRoom.currentMatchId);
        if (existingMatch) {
          console.info(
            '[REAL HUNT] Reusing existing matchId for room:',
            room.code,
            existingMatch.matchId
          );
          return existingMatch;
        }
      }
    }
  }

  const now = Date.now();
  const matchId = `${room.code}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const startAtMs = now + 5000;
  const endAtMs = startAtMs + BATTLE_DURATION_SEC * 1000;
  const treasureSeed = generateDeterministicSeed();
  const spawns = generateSeededTreasures(treasureSeed);

  const playerIds = Array.from(new Set(players.map((p) => p.uid))).slice(0, 4);

  const matchData: BattleMatchDoc = {
    matchId,
    roomCode: room.code,
    hostId: uid,
    status: 'active',
    durationSec: BATTLE_DURATION_SEC,
    startAtMs,
    endAtMs,
    treasureSeed,
    totalTreasures: spawns.length,
    playerIds,
    winnerIds: [],
    rematchVotes: [],
    nextMatchId: '',
  };

  try {
    const batch = writeBatch(db);

    // 1. Create match document
    batch.set(doc(db, 'matches', matchId), {
      ...matchData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Create all shared deterministic treasure documents
    for (const spawn of spawns) {
      batch.set(doc(db, 'matches', matchId, 'treasures', spawn.id), {
        id: spawn.id,
        kind: spawn.kind,
        points: spawn.points,
        azimuth: spawn.azimuth,
        elevation: spawn.elevation,
        distance: spawn.distance,
        collectedBy: '',
        collectedByName: '',
        collectedAtMs: 0,
      });
    }

    // 3. Initialize all players' score docs at zero
    for (const p of players.slice(0, 4)) {
      batch.set(doc(db, 'matches', matchId, 'scores', p.uid), {
        uid: p.uid,
        username: p.username.slice(0, 18),
        avatarId: p.avatarId,
        score: 0,
        treasuresCollected: 0,
        comboCount: 0,
        bestCombo: 0,
        comboBonusTotal: 0,
        lastCollectAtMs: 0,
        online: true,
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Update parent room document so every connected phone transitions together
    batch.update(doc(db, 'rooms', room.code), {
      status: isRematch ? 'playing' : 'starting',
      startAtMs,
      currentMatchId: matchId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return matchData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `matches/${matchId}`);
  }
}

/**
 * PHASE 4C: Atomic first-player-wins treasure collection via Firestore Transaction.
 * Verifies match is active, within time window, treasure unclaimed, and calculates
 * exact fixed points + combo bonus atomically.
 */
export async function collectBattleTreasure(
  matchId: string,
  treasureId: string,
  username: string,
  clockOffsetMs = 0
): Promise<CollectTreasureOutcome> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return { ok: false, reason: 'error', pointsAwarded: 0, comboCount: 0, comboBonus: 0 };
  }

  const matchRef = doc(db, 'matches', matchId);
  const treasureRef = doc(db, 'matches', matchId, 'treasures', treasureId);
  const scoreRef = doc(db, 'matches', matchId, 'scores', uid);
  const safeName = username.trim().slice(0, 18) || 'Hunter';

  try {
    return await runTransaction(db, async (tx) => {
      const [matchSnap, treasureSnap, scoreSnap] = await Promise.all([
        tx.get(matchRef),
        tx.get(treasureRef),
        tx.get(scoreRef),
      ]);

      if (!matchSnap.exists() || !treasureSnap.exists() || !scoreSnap.exists()) {
        return {
          ok: false,
          reason: 'error' as const,
          pointsAwarded: 0,
          comboCount: 0,
          comboBonus: 0,
        };
      }

      const match = matchSnap.data() as BattleMatchDoc;
      const treasure = treasureSnap.data() as BattleTreasureDoc;
      const myScore = scoreSnap.data() as BattleScoreDoc;

      const nowMs = Date.now() + clockOffsetMs;

      if (match.status !== 'active' || nowMs > match.endAtMs + 2000) {
        return {
          ok: false,
          reason: 'match_ended' as const,
          pointsAwarded: 0,
          comboCount: myScore.comboCount,
          comboBonus: 0,
        };
      }

      if (nowMs < match.startAtMs - 1500) {
        return {
          ok: false,
          reason: 'not_started' as const,
          pointsAwarded: 0,
          comboCount: myScore.comboCount,
          comboBonus: 0,
        };
      }

      if (treasure.collectedBy && treasure.collectedBy.length > 0) {
        return {
          ok: false,
          reason: 'already_collected' as const,
          collectedByName: treasure.collectedByName || 'Another player',
          pointsAwarded: 0,
          comboCount: myScore.comboCount,
          comboBonus: 0,
        };
      }

      // Trusted combo calculation (reset if inactivity exceeds 8s window)
      const isChain =
        myScore.lastCollectAtMs > 0 &&
        nowMs - myScore.lastCollectAtMs <= BATTLE_COMBO_WINDOW_MS;
      const nextCombo = isChain ? myScore.comboCount + 1 : 1;
      const comboBonus = getComboBonus(nextCombo);
      const pointsAwarded = treasure.points + comboBonus;

      // Atomically mark treasure claimed
      tx.update(treasureRef, {
        collectedBy: uid,
        collectedByName: safeName,
        collectedAtMs: Math.max(match.startAtMs, Math.min(nowMs, match.endAtMs)),
      });

      // Atomically update player's score document
      tx.update(scoreRef, {
        score: myScore.score + pointsAwarded,
        treasuresCollected: myScore.treasuresCollected + 1,
        comboCount: nextCombo,
        bestCombo: Math.max(myScore.bestCombo, nextCombo),
        comboBonusTotal: myScore.comboBonusTotal + comboBonus,
        lastCollectAtMs: Math.max(myScore.lastCollectAtMs, nowMs),
        online: true,
        updatedAt: serverTimestamp(),
      });

      return {
        ok: true,
        pointsAwarded,
        comboCount: nextCombo,
        comboBonus,
      };
    });
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    const message = error instanceof Error ? error.message : String(error);
    console.error('[REAL HUNT] Collection transaction failed:', {
      matchId,
      treasureId,
      uid,
      code,
      message,
    });
    if (code === 'failed-precondition' || code === 'aborted') {
      return {
        ok: false,
        reason: 'already_collected',
        errorMessage: `Claim conflict (${code}): another player may have collected it first.`,
        pointsAwarded: 0,
        comboCount: 0,
        comboBonus: 0,
      };
    }
    return {
      ok: false,
      reason: 'error',
      errorMessage: `Firebase error (${code || 'unknown'}): ${message}`,
      pointsAwarded: 0,
      comboCount: 0,
      comboBonus: 0,
    };
  }
}

/**
 * PHASE 4F: Finalizes match cleanly and calculates winner(s) supporting ties.
 */
export async function finalizeBattleMatch(
  matchId: string,
  scores: BattleScoreDoc[]
): Promise<string[]> {
  if (scores.length === 0) return [];
  const topScore = Math.max(...scores.map((s) => s.score));
  const winnerIds = scores
    .filter((s) => s.score === topScore)
    .map((s) => s.uid);

  const matchRef = doc(db, 'matches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const m = snap.data() as BattleMatchDoc;
      if (m.status === 'ended') return;
      tx.update(matchRef, {
        status: 'ended',
        winnerIds,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Another player may have already finalized the match concurrently
  }
  return winnerIds;
}

/**
 * Updates cumulative career statistics safely inside /playerStats/{uid}.
 */
export async function recordBattlePlayerStats(
  myScore: BattleScoreDoc,
  didWin: boolean
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || myScore.uid !== uid) return;

  const statsRef = doc(db, 'playerStats', uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(statsRef);
      if (!snap.exists()) {
        tx.set(statsRef, {
          uid,
          totalMatches: 1,
          totalWins: didWin ? 1 : 0,
          totalTreasures: myScore.treasuresCollected,
          highestScore: myScore.score,
          bestCombo: myScore.bestCombo,
          totalPoints: myScore.score,
          updatedAt: serverTimestamp(),
        });
      } else {
        const prev = snap.data();
        tx.update(statsRef, {
          totalMatches: (prev.totalMatches || 0) + 1,
          totalWins: (prev.totalWins || 0) + (didWin ? 1 : 0),
          totalTreasures: (prev.totalTreasures || 0) + myScore.treasuresCollected,
          highestScore: Math.max(prev.highestScore || 0, myScore.score),
          bestCombo: Math.max(prev.bestCombo || 0, myScore.bestCombo),
          totalPoints: (prev.totalPoints || 0) + myScore.score,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch {
    // Ignore duplicate recording attempts
  }
}

/**
 * PHASE 4G: Cast rematch vote on an ended match.
 */
export async function voteForRematch(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const matchRef = doc(db, 'matches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(matchRef);
      if (!snap.exists()) return;
      const m = snap.data() as BattleMatchDoc;
      if (m.status !== 'ended' || m.rematchVotes.includes(uid)) return;
      tx.update(matchRef, {
        rematchVotes: [...m.rematchVotes, uid],
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `matches/${matchId}`);
  }
}

/**
 * PHASE 4G: Links a brand-new rematchId onto the ended match so every voted
 * player automatically launches into the fresh match together.
 */
export async function launchBattleRematch(
  roomCode: string,
  prevMatch: BattleMatchDoc,
  prevScores: BattleScoreDoc[]
): Promise<BattleMatchDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in.');
  if (prevMatch.rematchVotes.length < 2) {
    throw new Error('At least 2 players must accept the rematch.');
  }

  const eligiblePlayers = prevScores
    .filter((s) => prevMatch.rematchVotes.includes(s.uid))
    .slice(0, 4);

  const now = Date.now();
  const nextMatchId = `${roomCode}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const startAtMs = now + 5000;
  const endAtMs = startAtMs + BATTLE_DURATION_SEC * 1000;
  const treasureSeed = generateDeterministicSeed();
  const spawns = generateSeededTreasures(treasureSeed);

  const nextMatch: BattleMatchDoc = {
    matchId: nextMatchId,
    roomCode,
    hostId: uid,
    status: 'active',
    durationSec: BATTLE_DURATION_SEC,
    startAtMs,
    endAtMs,
    treasureSeed,
    totalTreasures: spawns.length,
    playerIds: eligiblePlayers.map((p) => p.uid),
    winnerIds: [],
    rematchVotes: [],
    nextMatchId: '',
  };

  try {
    const batch = writeBatch(db);

    // 1. Create fresh rematch doc
    batch.set(doc(db, 'matches', nextMatchId), {
      ...nextMatch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Create fresh seeded treasures
    for (const spawn of spawns) {
      batch.set(doc(db, 'matches', nextMatchId, 'treasures', spawn.id), {
        id: spawn.id,
        kind: spawn.kind,
        points: spawn.points,
        azimuth: spawn.azimuth,
        elevation: spawn.elevation,
        distance: spawn.distance,
        collectedBy: '',
        collectedByName: '',
        collectedAtMs: 0,
      });
    }

    // 3. Reset match-specific scores at zero
    for (const p of eligiblePlayers) {
      batch.set(doc(db, 'matches', nextMatchId, 'scores', p.uid), {
        uid: p.uid,
        username: p.username,
        avatarId: p.avatarId,
        score: 0,
        treasuresCollected: 0,
        comboCount: 0,
        bestCombo: 0,
        comboBonusTotal: 0,
        lastCollectAtMs: 0,
        online: true,
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Link ended match -> new rematchId (prevents old match overwriting new match)
    batch.update(doc(db, 'matches', prevMatch.matchId), {
      nextMatchId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return nextMatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `matches/${nextMatchId}`);
  }
}

export async function updateBattlePresence(
  matchId: string,
  online: boolean
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'matches', matchId, 'scores', uid), {
      online,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent heartbeat failure
  }
}

export function subscribeBattleMatch(
  matchId: string,
  onMatch: (match: BattleMatchDoc | null) => void,
  onError: (msg: string) => void
): () => void {
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      if (!snap.exists()) {
        console.warn('[REAL HUNT] Match document not found:', matchId);
      }
      onMatch(snap.exists() ? (snap.data() as BattleMatchDoc) : null);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Lost match sync.';
      console.error('[REAL HUNT] subscribeBattleMatch error:', matchId, err);
      onError(`Match sync error: ${msg}`);
    }
  );
}

export function subscribeBattleTreasures(
  matchId: string,
  onTreasures: (treasures: BattleTreasureDoc[]) => void,
  onError: (msg: string) => void
): () => void {
  const q = query(collection(db, 'matches', matchId, 'treasures'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as BattleTreasureDoc);
      list.sort((a, b) => a.id.localeCompare(b.id));
      onTreasures(list);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Lost treasure sync.';
      console.error('[REAL HUNT] subscribeBattleTreasures error:', matchId, err);
      onError(`Treasure sync error: ${msg}`);
    }
  );
}

export function subscribeBattleScores(
  matchId: string,
  onScores: (scores: BattleScoreDoc[]) => void,
  onError: (msg: string) => void
): () => void {
  const q = query(collection(db, 'matches', matchId, 'scores'), limit(8));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as BattleScoreDoc);
      list.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.treasuresCollected !== a.treasuresCollected) {
          return b.treasuresCollected - a.treasuresCollected;
        }
        return (a.lastCollectAtMs || 0) - (b.lastCollectAtMs || 0);
      });
      onScores(list);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Lost scoreboard sync.';
      console.error('[REAL HUNT] subscribeBattleScores error:', matchId, err);
      onError(`Scoreboard sync error: ${msg}`);
    }
  );
}
