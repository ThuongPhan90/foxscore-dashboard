/**
 * Firebase Integration for FoxScore UA Dashboard
 * 
 * This file provides Firebase Auth + Firestore integration.
 * To enable: 
 * 1. Install: pnpm add firebase
 * 2. Add Firebase config to .env (see FIREBASE_DEPLOY.md)
 * 3. Uncomment the code below
 */

// ===== FIREBASE CONFIG =====
// Uncomment and fill in your Firebase config from .env
/*
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, collection, getDocs, updateDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// ===== AUTH FUNCTIONS =====
export const loginWithEmail = (email: string, password: string) => 
  signInWithEmailAndPassword(auth, email, password);

export const logout = () => signOut(auth);

export const onAuthChange = (callback: (user: User | null) => void) => 
  onAuthStateChanged(auth, callback);

// ===== USER ROLE FUNCTIONS =====
export type FirebaseRole = 'admin' | 'editor' | 'viewer';

export interface FirebaseUser {
  uid: string;
  email: string;
  name: string;
  role: FirebaseRole;
}

export const getUserRole = async (uid: string): Promise<FirebaseUser | null> => {
  const docRef = doc(db, 'users', uid);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    return { uid, ...docSnap.data() } as FirebaseUser;
  }
  return null;
};

export const setUserRole = async (uid: string, role: FirebaseRole) => {
  const docRef = doc(db, 'users', uid);
  await updateDoc(docRef, { role });
};

export const getAllUsers = async (): Promise<FirebaseUser[]> => {
  const querySnapshot = await getDocs(collection(db, 'users'));
  return querySnapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as FirebaseUser));
};

export const createUserDoc = async (uid: string, email: string, name: string, role: FirebaseRole = 'viewer') => {
  await setDoc(doc(db, 'users', uid), { email, name, role, createdAt: new Date().toISOString() });
};

// ===== DATA SYNC FUNCTIONS (Optional - for syncing data across users) =====
export const saveDataToFirestore = async (data: any) => {
  await setDoc(doc(db, 'data', 'ua-data'), { 
    ...data, 
    updatedAt: new Date().toISOString() 
  });
};

export const loadDataFromFirestore = async () => {
  const docSnap = await getDoc(doc(db, 'data', 'ua-data'));
  if (docSnap.exists()) {
    return docSnap.data();
  }
  return null;
};
*/

// ===== PLACEHOLDER EXPORTS (remove when Firebase is enabled) =====
export type FirebaseRole = 'admin' | 'editor' | 'viewer';
export interface FirebaseUser {
  uid: string;
  email: string;
  name: string;
  role: FirebaseRole;
}

// This placeholder allows the app to work without Firebase
// Replace with actual Firebase implementation when deploying
export const FIREBASE_ENABLED = false;
