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
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AvatarId,
  DifficultyLevel,
  GameMode,
  PlayerProfile,
  TreasureKind,
} from '../types/game';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { generateRoomCode } from './storage';

export type RoomStatus = 'waiting' | 'starting' | 'playing' | 'ended';

export interface MultiplayerRoomDoc {
  code: string;
  hostId: string;
  hostName: string;
  mode: GameMode.FriendBattle | GameMode.HideSeek | GameMode.PvpBattle;
  difficulty: DifficultyLevel;
  status: RoomStatus;
  maxPlayers: number;
  playerIds: string[];
  playerCount: number;
  selectedTreasure: TreasureKind;
  clueText: string;
  startAtMs: number;
  currentMatchId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  expiresAt?: Timestamp | null;
}

export interface RoomPlayerDoc {
  uid: string;
  username: string;
  avatarId: AvatarId;
  isHost: boolean;
  isReady: boolean;
  online: boolean;
  score: number;
  joinedAt?: Timestamp | null;
  lastSeen?: Timestamp | null;
}

const ROOM_EXPIRY_MINUTES = 30;
export const PRESENCE_TIMEOUT_MS = 35_000;

function safeUsername(name: string): string {
  const cleaned = name.trim().slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Hunter';
}

export function isPlayerEffectivelyOnline(player: RoomPlayerDoc): boolean {
  if (!player.online) return false;
  if (!player.lastSeen) return true;
  const lastMs =
    typeof player.lastSeen.toMillis === 'function'
      ? player.lastSeen.toMillis()
      : Date.now();
  return Date.now() - lastMs <= PRESENCE_TIMEOUT_MS;
}

export async function syncPlayerProfile(profile: PlayerProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `players/${uid}`;
  try {
    await setDoc(
      doc(db, 'players', uid),
      {
        uid,
        username: safeUsername(profile.username),
        avatarId: profile.avatarId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateRoomParams {
  mode: GameMode.FriendBattle | GameMode.HideSeek | GameMode.PvpBattle;
  difficulty: DifficultyLevel;
  maxPlayers: number;
  selectedTreasure: TreasureKind;
  clueText: string;
  profile: PlayerProfile;
}

export async function createMultiplayerRoom(
  params: CreateRoomParams
): Promise<MultiplayerRoomDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first to create a multiplayer room.');

  const hostName = safeUsername(params.profile.username);
  const clampedMax =
    params.mode === GameMode.HideSeek
      ? 2
      : params.mode === GameMode.PvpBattle
      ? params.maxPlayers >= 8
        ? 8
        : params.maxPlayers >= 4
        ? 4
        : 2
      : Math.min(4, Math.max(2, params.maxPlayers));
  const clue = params.clueText.trim().slice(0, 120);

  // Try up to 5 times to guarantee a unique 6-character code
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode();
    const roomRef = doc(db, 'rooms', code);
    const playerRef = doc(db, 'rooms', code, 'players', uid);

    try {
      const created = await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (snap.exists()) return null;

        const expiresAt = Timestamp.fromMillis(
          Date.now() + ROOM_EXPIRY_MINUTES * 60 * 1000
        );

        const roomData: MultiplayerRoomDoc = {
          code,
          hostId: uid,
          hostName,
          mode: params.mode,
          difficulty: params.difficulty,
          status: 'waiting',
          maxPlayers: clampedMax,
          playerIds: [uid],
          playerCount: 1,
          selectedTreasure: params.selectedTreasure,
          clueText: clue,
          startAtMs: 0,
        };

        tx.set(roomRef, {
          ...roomData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          expiresAt,
        });

        tx.set(playerRef, {
          uid,
          username: hostName,
          avatarId: params.profile.avatarId,
          isHost: true,
          isReady: true,
          online: true,
          score: 0,
          joinedAt: serverTimestamp(),
          lastSeen: serverTimestamp(),
        });

        return { ...roomData, expiresAt };
      });

      if (created) return created;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${code}`);
    }
  }

  throw new Error('Could not generate a unique room code. Please try again.');
}

export async function joinMultiplayerRoom(
  rawCode: string,
  profile: PlayerProfile
): Promise<MultiplayerRoomDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first to join a multiplayer room.');

  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error('Room code must be exactly 6 letters or numbers.');
  }

  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', uid);
  const username = safeUsername(profile.username);

  try {
    return await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) {
        throw new Error('ROOM_NOT_FOUND');
      }

      const data = roomSnap.data() as MultiplayerRoomDoc;

      if (data.status === 'ended') {
        throw new Error('ROOM_ENDED');
      }

      if (
        data.expiresAt &&
        typeof data.expiresAt.toMillis === 'function' &&
        data.expiresAt.toMillis() <= Date.now()
      ) {
        throw new Error('ROOM_EXPIRED');
      }

      // Reconnection support: if player is already inside, update only allowed mutable fields
      if (data.playerIds.includes(uid)) {
        const existingPlayer = await tx.get(playerRef);
        if (existingPlayer.exists()) {
          tx.update(playerRef, {
            username,
            avatarId: profile.avatarId,
            online: true,
            lastSeen: serverTimestamp(),
          });
        } else {
          tx.set(playerRef, {
            uid,
            username,
            avatarId: profile.avatarId,
            isHost: data.hostId === uid,
            isReady: data.hostId === uid,
            online: true,
            score: 0,
            joinedAt: serverTimestamp(),
            lastSeen: serverTimestamp(),
          });
        }
        return data;
      }

      if (data.status !== 'waiting') {
        throw new Error('GAME_ALREADY_STARTED');
      }

      if (data.playerIds.length >= data.maxPlayers) {
        throw new Error('ROOM_FULL');
      }

      const nextIds = [...data.playerIds, uid];

      tx.update(roomRef, {
        playerIds: nextIds,
        playerCount: nextIds.length,
        updatedAt: serverTimestamp(),
      });

      tx.set(playerRef, {
        uid,
        username,
        avatarId: profile.avatarId,
        isHost: false,
        isReady: false,
        online: true,
        score: 0,
        joinedAt: serverTimestamp(),
        lastSeen: serverTimestamp(),
      });

      return {
        ...data,
        playerIds: nextIds,
        playerCount: nextIds.length,
      };
    });
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case 'ROOM_NOT_FOUND':
          throw new Error(`No room found with code "${code}". Check the code and try again.`);
        case 'ROOM_EXPIRED':
          throw new Error('This room has expired. Ask the host to create a new room.');
        case 'ROOM_ENDED':
          throw new Error('This room has already ended.');
        case 'ROOM_FULL':
          throw new Error('This room is already full (maximum players reached).');
        case 'GAME_ALREADY_STARTED':
          throw new Error('This game has already started.');
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${code}`);
  }
}

export async function togglePlayerReady(
  code: string,
  nextReady: boolean
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `rooms/${code}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', code, 'players', uid), {
      isReady: nextReady,
      online: true,
      lastSeen: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendPresenceHeartbeat(
  code: string,
  online = true
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'rooms', code, 'players', uid), {
      online,
      lastSeen: serverTimestamp(),
    });
  } catch {
    // Heartbeats can fail silently when navigating away or briefly offline
  }
}

export async function leaveMultiplayerRoom(
  code: string,
  isHost: boolean
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', uid);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as MultiplayerRoomDoc;

    if (!room.playerIds.includes(uid)) {
      return;
    }

    const batch = writeBatch(db);
    const nextIds = room.playerIds.filter((id) => id !== uid);

    batch.update(roomRef, {
      playerIds: nextIds,
      playerCount: nextIds.length,
      status: isHost ? 'ended' : room.status,
      updatedAt: serverTimestamp(),
    });
    batch.delete(playerRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${code}`);
  }
}

export async function startMultiplayerGame(code: string): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in.');

  // Synchronized 5-second countdown start timestamp across devices
  const startAtMs = Date.now() + 5000;
  const roomRef = doc(db, 'rooms', code);

  try {
    await updateDoc(roomRef, {
      status: 'starting',
      startAtMs,
      updatedAt: serverTimestamp(),
    });
    return startAtMs;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${code}`);
  }
}

export async function markRoomPlaying(code: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-host or already transitioned
  }
}

export function subscribeRoom(
  code: string,
  onRoom: (room: MultiplayerRoomDoc | null) => void,
  onError: (msg: string) => void
): () => void {
  const path = `rooms/${code}`;
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      onRoom(snap.exists() ? (snap.data() as MultiplayerRoomDoc) : null);
    },
    (error) => {
      onError(
        error instanceof Error ? error.message : 'Lost connection to room.'
      );
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // already logged
      }
    }
  );
}

export function subscribeRoomPlayers(
  code: string,
  onPlayers: (players: RoomPlayerDoc[]) => void,
  onError: (msg: string) => void
): () => void {
  const path = `rooms/${code}/players`;
  const q = query(collection(db, 'rooms', code, 'players'), limit(8));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RoomPlayerDoc);
      list.sort((a, b) => Number(b.isHost) - Number(a.isHost));
      onPlayers(list);
    },
    (error) => {
      onError(
        error instanceof Error ? error.message : 'Could not load room players.'
      );
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // already logged
      }
    }
  );
}
