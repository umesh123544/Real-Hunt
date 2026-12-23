import {
  Timestamp,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { TreasureKind } from '../types/game';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { MultiplayerRoomDoc, RoomPlayerDoc } from './multiplayerService';

export type HideSeekPhase = 'hiding' | 'seeking' | 'found' | 'timeout';

export interface HideSeekMatchDoc {
  matchId: string;
  roomCode: string;
  hostId: string;
  roundNumber: number;
  phase: HideSeekPhase;
  playerIds: string[];
  hiderId: string;
  hiderName: string;
  seekerId: string;
  seekerName: string;
  treasureKind: TreasureKind;
  hiddenObjectClass: string;
  hiddenObjectLabel: string;
  clueText: string;
  hintMessage: string;
  revealObjectHint: boolean;
  lastSearchedLabel: string;
  searchedCount: number;
  seekerWarm: boolean;
  hideEndAtMs: number;
  seekStartAtMs: number;
  seekEndAtMs: number;
  foundAtMs: number;
  winnerId: string;
  scores: Record<string, number>;
  nextMatchId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const HIDE_PHASE_SEC = 60;
export const SEEK_PHASE_SEC = 120;

function safeName(raw: string): string {
  const cleaned = raw.trim().slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Hunter';
}

export async function createHideSeekMatch(
  room: MultiplayerRoomDoc,
  players: RoomPlayerDoc[]
): Promise<HideSeekMatchDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  if (players.length < 2) {
    throw new Error('Hide & Seek requires 2 players in the room.');
  }

  // Idempotency guard: reuse active match if room already launched
  const roomSnap = await getDoc(doc(db, 'rooms', room.code));
  if (roomSnap.exists()) {
    const latest = roomSnap.data() as MultiplayerRoomDoc;
    if (
      latest.currentMatchId &&
      (latest.status === 'starting' || latest.status === 'playing')
    ) {
      const existing = await getDoc(doc(db, 'hideSeek', latest.currentMatchId));
      if (existing.exists()) {
        return existing.data() as HideSeekMatchDoc;
      }
    }
  }

  const hider = players.find((p) => p.uid === room.hostId) ?? players[0];
  const seeker = players.find((p) => p.uid !== hider.uid) ?? players[1];

  const now = Date.now();
  const matchId = `hs_${room.code}_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const startAtMs = now + 2500;
  const hideEndAtMs = startAtMs + HIDE_PHASE_SEC * 1000;

  const docData: HideSeekMatchDoc = {
    matchId,
    roomCode: room.code,
    hostId: room.hostId,
    roundNumber: 1,
    phase: 'hiding',
    playerIds: [hider.uid, seeker.uid],
    hiderId: hider.uid,
    hiderName: safeName(hider.username),
    seekerId: seeker.uid,
    seekerName: safeName(seeker.username),
    treasureKind: room.selectedTreasure || TreasureKind.Chest,
    hiddenObjectClass: '',
    hiddenObjectLabel: '',
    clueText: (room.clueText || '').trim().slice(0, 120),
    hintMessage: '',
    revealObjectHint: false,
    lastSearchedLabel: '',
    searchedCount: 0,
    seekerWarm: false,
    hideEndAtMs,
    seekStartAtMs: 0,
    seekEndAtMs: 0,
    foundAtMs: 0,
    winnerId: '',
    scores: {
      [hider.uid]: 0,
      [seeker.uid]: 0,
    },
    nextMatchId: '',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'hideSeek', matchId), {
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
    handleFirestoreError(error, OperationType.CREATE, `hideSeek/${matchId}`);
  }
}

export async function lockHideSeekSpot(
  matchId: string,
  params: {
    treasureKind: TreasureKind;
    objectClass: string;
    objectLabel: string;
    clueText: string;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  const seekStartAtMs = Math.floor(Date.now());
  const seekEndAtMs = seekStartAtMs + SEEK_PHASE_SEC * 1000;
  const cleanedClass = params.objectClass.trim().toLowerCase().slice(0, 40);
  const cleanedLabel = params.objectLabel.trim().slice(0, 40);
  const cleanedClue = params.clueText.trim().slice(0, 120);

  if (!cleanedClass || !cleanedLabel) {
    throw new Error('Select a detected object from the camera first.');
  }

  const ref = doc(db, 'hideSeek', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Match not found. Please return to the lobby.');
      }
      const m = snap.data() as HideSeekMatchDoc;
      if (m.phase !== 'hiding') return;
      if (m.hiderId !== uid) {
        throw new Error('Only the Hider can lock the hiding spot.');
      }
      tx.update(ref, {
        phase: 'seeking',
        treasureKind: params.treasureKind,
        hiddenObjectClass: cleanedClass,
        hiddenObjectLabel: cleanedLabel,
        clueText: cleanedClue,
        seekStartAtMs,
        seekEndAtMs,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `hideSeek/${matchId}`);
  }
}

export async function sendHiderHint(
  matchId: string,
  hintMessage: string,
  revealObjectHint: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'hideSeek', matchId), {
      hintMessage: hintMessage.trim().slice(0, 80),
      revealObjectHint,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error('[HIDE & SEEK] Failed to send hint:', error);
  }
}

export async function reportSeekerScan(
  matchId: string,
  params: {
    lastSearchedLabel: string;
    searchedCount: number;
    seekerWarm: boolean;
    revealObjectHint?: boolean;
  }
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      lastSearchedLabel: params.lastSearchedLabel.trim().slice(0, 40),
      searchedCount: Math.max(0, Math.min(500, params.searchedCount)),
      seekerWarm: params.seekerWarm,
      updatedAt: serverTimestamp(),
    };
    if (typeof params.revealObjectHint === 'boolean') {
      payload.revealObjectHint = params.revealObjectHint;
    }
    await updateDoc(doc(db, 'hideSeek', matchId), payload);
  } catch {
    // Non-fatal live spectator telemetry
  }
}

export async function completeHideSeekFound(
  matchId: string,
  lastSearchedLabel: string,
  searchedCount: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const ref = doc(db, 'hideSeek', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as HideSeekMatchDoc;
      if (m.phase !== 'seeking' || uid !== m.seekerId) return;

      const now = Date.now();
      const remainingSec = Math.max(0, Math.ceil((m.seekEndAtMs - now) / 1000));
      const bonus = 100 + remainingSec * 2;
      const nextScores = {
        ...m.scores,
        [m.seekerId]: (m.scores[m.seekerId] || 0) + bonus,
      };

      tx.update(ref, {
        phase: 'found',
        foundAtMs: now,
        winnerId: m.seekerId,
        scores: nextScores,
        lastSearchedLabel: lastSearchedLabel.trim().slice(0, 40),
        searchedCount: Math.max(0, Math.min(500, searchedCount)),
        seekerWarm: true,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `hideSeek/${matchId}`);
  }
}

export async function completeHideSeekTimeout(matchId: string): Promise<void> {
  const ref = doc(db, 'hideSeek', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as HideSeekMatchDoc;
      if (m.phase !== 'seeking') return;

      const nextScores = {
        ...m.scores,
        [m.hiderId]: (m.scores[m.hiderId] || 0) + 150,
      };

      tx.update(ref, {
        phase: 'timeout',
        winnerId: m.hiderId,
        scores: nextScores,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Another client may have already finalized timeout
  }
}

export async function launchNextHideSeekRound(
  prev: HideSeekMatchDoc
): Promise<HideSeekMatchDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  const now = Date.now();
  const nextMatchId = `hs_${prev.roomCode}_r${prev.roundNumber + 1}_${now.toString(36)}`;
  // Alternate roles so both players hide & seek!
  const nextHiderId = prev.seekerId;
  const nextHiderName = safeName(prev.seekerName);
  const nextSeekerId = prev.hiderId;
  const nextSeekerName = safeName(prev.hiderName);

  const nextMatch: HideSeekMatchDoc = {
    matchId: nextMatchId,
    roomCode: prev.roomCode,
    hostId: prev.hostId,
    roundNumber: prev.roundNumber + 1,
    phase: 'hiding',
    playerIds: prev.playerIds,
    hiderId: nextHiderId,
    hiderName: nextHiderName,
    seekerId: nextSeekerId,
    seekerName: nextSeekerName,
    treasureKind: TreasureKind.Chest,
    hiddenObjectClass: '',
    hiddenObjectLabel: '',
    clueText: '',
    hintMessage: '',
    revealObjectHint: false,
    lastSearchedLabel: '',
    searchedCount: 0,
    seekerWarm: false,
    hideEndAtMs: now + HIDE_PHASE_SEC * 1000,
    seekStartAtMs: 0,
    seekEndAtMs: 0,
    foundAtMs: 0,
    winnerId: '',
    scores: { ...prev.scores },
    nextMatchId: '',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'hideSeek', nextMatchId), {
      ...nextMatch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'hideSeek', prev.matchId), {
      nextMatchId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return nextMatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `hideSeek/${nextMatchId}`);
  }
}

export function subscribeHideSeekMatch(
  matchId: string,
  onMatch: (match: HideSeekMatchDoc | null) => void,
  onError: (msg: string) => void
): () => void {
  return onSnapshot(
    doc(db, 'hideSeek', matchId),
    (snap) => {
      onMatch(snap.exists() ? (snap.data() as HideSeekMatchDoc) : null);
    },
    (err) => {
      const msg = err instanceof Error ? err.message : 'Lost Hide & Seek sync.';
      console.error('[HIDE & SEEK] subscribe error:', matchId, err);
      onError(msg);
    }
  );
}
