# REAL HUNT — Firebase Setup & Phase 3 Testing Guide

Firebase Cloud Firestore has been provisioned and connected to your app (project `graphite-yardage-tghtt`).

## 1. Enable Anonymous Sign-In (Optional if you prefer Guest Login)
Google Sign-In works immediately. To let players tap **Continue as Guest (Anonymous)**:
1. Open the Firebase Console: https://console.firebase.google.com/project/graphite-yardage-tghtt/authentication/providers
2. Click **Add new provider** → **Anonymous**.
3. Toggle **Enable** and click **Save**.

## 1b. Fix `auth/unauthorized-domain` on Vercel or Custom Domains
When deploying outside AI Studio (for example to `*.vercel.app`):
1. Open: https://console.firebase.google.com/project/graphite-yardage-tghtt/authentication/settings
2. Click **Authorized domains** → **Add domain**.
3. Paste only your domain name without `https://` or `/` (for example: `real-hunt.vercel.app`) and click **Add**.
4. Wait ~1 minute, refresh the page on your phone, and sign in again.

## 2. Presence Architecture Note
- Your provisioned project includes **Cloud Firestore** (not Realtime Database).
- Phase 3 implements **Firestore heartbeat presence**: every 15 seconds each connected lobby player updates `lastSeen: serverTimestamp()`, plus instant `online: false` writes on `visibilitychange` / `pagehide`. Any player whose last heartbeat is older than 35 seconds automatically displays as **Reconnecting**.
- If you want instant TCP-level socket disconnect detection later, enable **Realtime Database** in the Firebase Console and mirror `/status/{uid}` using `.info/connected` + `onDisconnect()`.

## 3. Two-Phone Real Multiplayer Testing Procedure
Use **Phone A** (for example on Wi-Fi) and **Phone B** (on mobile data / 4G / 5G):

1. **Create Room (Phone A)**
   - Open the HTTPS app URL in Android Chrome and enter a username.
   - Tap **Create Room**, sign in (Google or Guest), choose **Friend Battle**, and tap **Create Live Room**.
   - Confirm a unique 6-character code appears and copy/share it.
2. **Join Room (Phone B)**
   - Open the same HTTPS URL on Phone B with a different username.
   - Tap **Join Code**, sign in, enter Phone A's 6-character code, and tap **Join Live Room**.
   - Confirm both phones show **2 / 4** players with matching usernames and avatars.
   - Also test entering a wrong code (error shown) and trying to join a full room (rejected).
3. **Ready Status**
   - On Phone A (Host), confirm **Start Game for Everyone** is disabled until Phone B taps **I Am Ready**.
   - On Phone B, tap **I Am Ready** and verify Phone A updates to **Ready** immediately.
4. **Player Disconnect**
   - Turn on Airplane Mode (or close Chrome) on Phone B.
   - Wait up to 35 seconds (or immediately when hiding the tab) and confirm Phone A switches Phone B to **Reconnecting**.
5. **Reconnection**
   - Turn mobile data back on and re-open Phone B using the same room code.
   - Confirm Phone B rejoins without creating a duplicate player entry and flips back to **Online**.
6. **Start Game & Synchronized Countdown**
   - With both players Ready and Online, tap **Start Game for Everyone** on Phone A.
   - Confirm both Phone A and Phone B show the synchronized `5 → 4 → 3 → 2 → 1` countdown and transition to the camera hunt screen together.
7. **Room Expiration**
   - Rooms expire 30 minutes after creation. Any join attempt after `expiresAt` is rejected by both the app transaction and Firestore Security Rules.

## 4. Security Summary & Backend Next Steps
- Deployed rules live in `/firestore.rules` (see `/security_spec.md` for all 12 adversarial test cases).
- Review and harden rules in Firebase Console before large public launches.
- Full anti-cheat score verification, strict server-side all-players-ready enforcement on game start, and automatic expired-room cleanup require adding **Firebase Cloud Functions** or another trusted backend in Phase 4+.
