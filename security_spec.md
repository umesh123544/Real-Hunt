# REAL HUNT Phase 3 — Security Specification & Red-Team Audit

## 1. Data Invariants
1. **Authenticated Only:** Every read and write requires `request.auth != null`.
2. **Strict Room Codes:** Room document IDs must match `^[A-Z0-9]{6}$`.
3. **Bounded Room Membership:** `playerIds` is strictly bounded to `<= 4` items and `maxPlayers` is bounded to `2..4`.
4. **Immutable Ownership & Timestamps:** `code`, `hostId`, `createdAt`, `uid`, `joinedAt`, and `isHost` cannot be changed after creation. Timestamps (`createdAt`, `updatedAt`, `joinedAt`, `lastSeen`) must equal `request.time`.
5. **Master Gate on Subcollection:** `/rooms/{roomCode}/players/{playerId}` requires reading the parent room document; only active room members may list or view fellow room members.
6. **Self-Only Player Edits:** A player may only modify their own player document (`request.auth.uid == playerId`), never another player's `isReady`, `online`, `username`, or `score`.
7. **Host-Only Start & Terminal Locking:** Only `hostId` can transition `status` from `waiting` to `starting` (and only with `>= 2` players). Once `status == 'ended'`, no client writes are accepted.
8. **Room Expiration Guard:** Joining or updating a waiting room requires `existing().expiresAt > request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (All Blocked by `firestore.rules`)
1. **Unauthenticated room read/write:** Blocked by `isSignedIn()`.
2. **Room code ID poisoning (`ROOM_WITH_1000_CHARS`):** Blocked by `isValidRoomCode(roomCode)`.
3. **Shadow field injection (`{ isAdmin: true, verified: true }`):** Blocked by `hasOnly(...)` in `isValidRoom`, `isValidRoomPlayer`, and `isValidProfile`.
4. **Spoofed host creation (`hostId != request.auth.uid`):** Blocked by `data.hostId == request.auth.uid`.
5. **Joining an expired room (`expiresAt <= request.time`):** Blocked by `existing().expiresAt > request.time`.
6. **Exceeding max capacity (5th player joining a 4-player room):** Blocked by `existing().playerIds.size() < existing().maxPlayers` and `data.playerIds.size() <= 4`.
7. **Duplicate join entry (`uid` already in `playerIds`):** Blocked by `!(request.auth.uid in existing().playerIds)`.
8. **Non-host attempting to start the match:** Blocked by `request.auth.uid == existing().hostId`.
9. **Host starting solo (fewer than 2 players):** Blocked by `existing().playerIds.size() >= 2`.
10. **Editing another player's ready state or score:** Blocked by `request.auth.uid == playerId`.
11. **Forging client timestamps (`createdAt` or `lastSeen != request.time`):** Blocked by `== request.time`.
12. **Updating a room after terminal state (`status == 'ended'`):** Blocked by `existing().status != 'ended'`.

## 3. What Requires a Trusted Backend (Cloud Functions) in Production
- Enforcing **all-players-ready** server-side strictly atomically when the host starts the game (current rules verify host, membership, capacity `>= 2`, and `status == 'waiting'`, while full multi-doc readiness verification requires Cloud Functions or a dedicated room server).
- Authoritative score verification and anti-cheat during Phase 4 (Friend Battle) and Phase 5 (Hide & Seek).
- Automatic scheduled cleanup (TTL / Cloud Function sweep) of expired rooms.
- Instant kernel-level socket disconnect detection via Firebase Realtime Database `onDisconnect()` (if enabled alongside Firestore).
