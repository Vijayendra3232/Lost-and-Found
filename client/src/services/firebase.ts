import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import type { ActiveUser, DemoAccount } from '../types/api';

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

export async function signInWithGoogleFirebase(): Promise<ActiveUser> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error('Firebase Auth is not configured in environment variables.');
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  return {
    uid: cred.user.uid,
    name: cred.user.displayName || cred.user.email || 'Google User',
    email: cred.user.email || `${cred.user.uid}@google.local`,
    authMode: 'firebase',
    idToken,
  };
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuthClient();
  if (auth) {
    await signOut(auth);
  }
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    uid: 'demo-owner-alex',
    name: 'Alex Rivera (Owner)',
    email: 'alex.owner@demo.local',
    roleLabel: 'Owner / Claimant',
  },
  {
    uid: 'demo-finder-sam',
    name: 'Sam Chen (Finder)',
    email: 'sam.finder@demo.local',
    roleLabel: 'Finder / Reporter',
  },
];
