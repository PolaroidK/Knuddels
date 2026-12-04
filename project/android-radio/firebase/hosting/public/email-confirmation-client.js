import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, sendEmailVerification, reload, signOut } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

// Eigenständige Sitzung ohne gespeicherten Login und ohne Zugriff auf Redaktionsdaten.
const app = initializeApp(firebaseConfig, "email-confirmation");
const auth = initializeAuth(app, { persistence: inMemoryPersistence });
auth.languageCode = "de";

export const client = {
  get user() { return auth.currentUser; },
  signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
  send: () => sendEmailVerification(auth.currentUser),
  refresh: () => reload(auth.currentUser),
  signOut: () => signOut(auth),
};
