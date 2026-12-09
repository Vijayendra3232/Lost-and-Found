import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import type { ActiveUser } from '../types/api';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;

export function getFirebaseAuthClient(): Auth | null {
  if (!isFirebaseConfigured) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
  }
  return authInstance;
}

async function toActiveUser(fbUser: User): Promise<ActiveUser> {
  const idToken = await fbUser.getIdToken();
  return {
    uid: fbUser.uid,
    name: fbUser.displayName || fbUser.email || 'Google User',
    email: fbUser.email || `${fbUser.uid}@google.local`,
    idToken,
  };
}

export function subscribeToAuthChanges(onChange: (user: ActiveUser | null) => void): () => void {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    onChange(null);
    return () => {};
  }
  return onIdTokenChanged(auth, (fbUser) => {
    if (!fbUser) {
      onChange(null);
      return;
    }
    void toActiveUser(fbUser)
      .then(onChange)
      .catch(() => onChange(null));
  });
}

export async function signInWithGoogleFirebase(): Promise<ActiveUser> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error(
      'Firebase Auth is not configured. Add VITE_FIREBASE_* keys to your .env file.',
    );
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return toActiveUser(cred.user);
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuthClient();
  if (auth) {
    await signOut(auth);
  }
}
