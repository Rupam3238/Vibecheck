import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

const allowedEmails = new Set([
  "duttarupam027@gmail.com",
  "falcongaming803@gmail.com"
]);

export const firebaseApp = initializeApp({
  apiKey: "AIzaSyD61VBVnApp3cpz2BTZnNUwNdtnesagSSY",
  authDomain: "vibecheckforme.firebaseapp.com",
  projectId: "vibecheckforme",
  storageBucket: "vibecheckforme.firebasestorage.app",
  messagingSenderId: "463081553435",
  appId: "1:463081553435:web:65b6a535f8012ec7c402be"
});

const auth = getAuth(firebaseApp);
const provider = new GoogleAuthProvider();

export const isAllowedUser = (user) => Boolean(user?.email && allowedEmails.has(user.email));
export const watchAuth = (callback) => onAuthStateChanged(auth, callback);
export const signIn = () => signInWithPopup(auth, provider);
export const signOut = () => firebaseSignOut(auth);
