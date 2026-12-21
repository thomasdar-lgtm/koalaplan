// Regroupe la partie utile de Firebase dans src/firebase.js (npm run vendor:firebase), pour fonctionner sans CDN
export { initializeApp } from 'firebase/app';
export { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInWithEmailAndPassword, signOut, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
export { initializeFirestore, persistentLocalCache, collection, doc, setDoc, deleteDoc, onSnapshot, connectFirestoreEmulator } from 'firebase/firestore';
