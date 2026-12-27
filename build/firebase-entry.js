// Regroupe la partie utile de Firebase dans src/firebase.js (npm run vendor:firebase), pour fonctionner sans CDN
// Firestore « lite » : une requête directe par opération, donc une réponse claire à chaque envoi
export { initializeApp } from 'firebase/app';
export { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInWithEmailAndPassword, signOut, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
export { initializeFirestore, collection, doc, setDoc, getDocs, query, where, connectFirestoreEmulator } from 'firebase/firestore/lite';
