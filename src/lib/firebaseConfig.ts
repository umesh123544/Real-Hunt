/**
 * Firebase Readiness Check (Phase 3 Preparation)
 *
 * Phase 1 & Phase 2 run in clearly labeled Local Solo / Local Preview mode.
 * Real online multiplayer requires Firebase project credentials via VITE_FIREBASE_*
 * environment variables (never store Firebase Admin private keys in frontend code).
 */

export interface FirebaseStatus {
  isConfigured: boolean;
  missingKeys: string[];
  modeLabel: string;
}

import firebaseConfig from '../../firebase-applet-config.json';

export function getFirebaseStatus(): FirebaseStatus {
  const hasConfig = Boolean(
    firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId
  );
  return {
    isConfigured: hasConfig,
    missingKeys: hasConfig ? [] : ['firebase-applet-config.json'],
    modeLabel: hasConfig ? 'Firebase Connected' : 'Local Demo Mode',
  };
}

export const FIREBASE_ENV_TEMPLATE = `VITE_FIREBASE_API_KEY=your_api_key_here
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456`;

export const RECOMMENDED_FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Player profiles: users can only read & write their own record
    match /players/{userId} {
      allow read: if request.auth != null;
      allow create, update: if request.auth != null
        && request.auth.uid == userId
        && request.resource.data.username is string
        && request.resource.data.username.size() <= 20;
    }

    // Multiplayer rooms (Phase 3-5)
    match /rooms/{roomCode} {
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.hostId == request.auth.uid
        && request.resource.data.status == 'waiting'
        && request.resource.data.expiresAt > request.time;
      allow update: if request.auth != null
        && resource.data.expiresAt > request.time
        && request.auth.uid in resource.data.playerIds;

      match /players/{playerId} {
        allow read: if request.auth != null;
        allow write: if request.auth != null
          && request.auth.uid == playerId
          && request.resource.data.score >= resource.data.score;
      }
    }
  }
}`;
