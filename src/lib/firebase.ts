import { initializeApp, getApps } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  reachable: boolean;
  error?: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { reachable: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      return {
        reachable: false,
        error: 'Firebase appears offline. Check internet connection and configuration.',
      };
    }
    // A permission-denied response confirms the Firestore backend is online & enforcing rules.
    return { reachable: true };
  }
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

function getUnauthorizedDomainMessage(): string {
  const hostname =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : 'your-app.vercel.app';
  return `This domain (${hostname}) is not allowed for Firebase Sign-In yet. Open Firebase Console (${firebaseConfig.projectId}) → Authentication → Settings → Authorized domains → Add domain → enter "${hostname}" → Save, then refresh and try again.`;
}

export async function signInGuest(): Promise<{
  user?: User;
  error?: string;
  needsConsoleEnable?: boolean;
}> {
  try {
    const cred = await signInAnonymously(auth);
    return { user: cred.user };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'auth/unauthorized-domain') {
      return {
        needsConsoleEnable: true,
        error: getUnauthorizedDomainMessage(),
      };
    }
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation'
    ) {
      return {
        needsConsoleEnable: true,
        error:
          'Anonymous Guest Sign-In is turned off in your Firebase Console. You can sign in with Google right now, or enable Anonymous in Firebase Console → Authentication → Sign-in method.',
      };
    }
    return {
      error:
        error instanceof Error
          ? error.message
          : 'Could not sign in as guest right now.',
    };
  }
}

export async function signInWithGoogle(): Promise<{
  user?: User;
  error?: string;
  needsConsoleEnable?: boolean;
}> {
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    return { user: cred.user };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'auth/unauthorized-domain') {
      return {
        needsConsoleEnable: true,
        error: getUnauthorizedDomainMessage(),
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        error:
          'Your browser blocked the Google Sign-In popup. Allow popups for this site in Chrome settings and try again.',
      };
    }
    if (code === 'auth/popup-closed-by-user') {
      return { error: 'Sign-in popup was closed before finishing.' };
    }
    return {
      error:
        error instanceof Error
          ? error.message
          : 'Google sign-in failed. Please try again.',
    };
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function getFirebaseProjectInfo() {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    authDomain: firebaseConfig.authDomain,
  };
}
