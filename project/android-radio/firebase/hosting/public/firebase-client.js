import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getAuth, connectAuthEmulator, signInAnonymously, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, CustomProvider } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js";
import { getFirestore, connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { firebaseConfig, recaptchaEnterpriseSiteKey } from "./firebase-config.js";
import { usesFirebaseEmulator, usesProductionPreview, emulatorProject, emulatorBucket, emulatorPorts } from "./firebase-environment.js";

import { createListenerSession } from "./listener-session.js";

function listenerSession(auth) {
  const key = `radio-listener:${auth.app.name}`;
  return createListenerSession({ auth, signInAnonymously, signOut,
    runExclusive: action => globalThis.navigator?.locks ? navigator.locks.request(key, action) : action() });
}

let runtimePromise;

export function getRadioFirebaseClient() {
  if (!runtimePromise) runtimePromise = initializeRadioFirebase();
  return runtimePromise;
}

async function initializeRadioFirebase() {
  if (usesFirebaseEmulator) {
    const name = emulatorProject === "demo-radio-mischwerk-charts" ? "charts-emulator" : "team-emulator";
    const app = getApps().some(app => app.name === name) ? getApp(name) : initializeApp({
      projectId: emulatorProject, apiKey: "emulator-only", authDomain: "localhost", storageBucket: emulatorBucket,
    }, name);
    const auth = getAuth(app);
    const functions = getFunctions(app, "europe-west3");
    const db = getFirestore(app);
    // Der Emulator prüft nur das Format. Dieser synthetische Token gilt ausschließlich am Demo-Loopbackziel.
    initializeAppCheck(app, { provider: new CustomProvider({ getToken: async () => {
      const now = Math.floor(Date.now() / 1000);
      const encode = value => btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
      return { token: encode({ alg: "none", typ: "JWT" }) + "." + encode({ sub: "team-emulator", app_id: "team-emulator", iat: now, exp: now + 3600 }) + ".",
        expireTimeMillis: (now + 3600) * 1000 };
    } }), isTokenAutoRefreshEnabled: false });
    connectAuthEmulator(auth, `http://127.0.0.1:${emulatorPorts.auth}`, { disableWarnings: true });
    connectFunctionsEmulator(functions, "127.0.0.1", emulatorPorts.functions);
    connectFirestoreEmulator(db, "127.0.0.1", emulatorPorts.firestore);
    await auth.authStateReady();
    return { app, auth, db, callable: (name,options) => httpsCallable(functions, name,options), onUserChanged: listener => onAuthStateChanged(auth,listener),
      ensureAnonymousUser: listenerSession(auth),
      signInEditor: (email, password) => signInWithEmailAndPassword(auth, email, password), signOut: () => signOut(auth) };
  }
  if (!usesProductionPreview && (location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) return null;
  if (!usesProductionPreview && !["radio-mischwerk.de", "radio-mischwerk.web.app"].includes(location.hostname)) throw new Error("Diese Domain ist nicht für Firebase App Check registriert.");
  if (!recaptchaEnterpriseSiteKey) throw new Error("Der Web-App-Check-Schlüssel fehlt.");
  const appName = usesProductionPreview ? "homepage-production-preview" : "[DEFAULT]";
  const app = getApps().some(app => app.name === appName) ? getApp(appName) : initializeApp(firebaseConfig, appName);
  let provider = new ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey);
  if (usesProductionPreview) {
    // Privater lokaler App-Check-Zugang. Die Freigabe liegt außerhalb des Repositorys.
    const local = await import("./firebase-local-config.js");
    if (local.appId !== firebaseConfig.appId || !/^[a-f0-9-]{36}$/i.test(local.debugToken || "")) throw new Error("Die lokale Firebase-Freigabe fehlt.");
    provider = new CustomProvider({ getToken: async () => {
      const projectNumber = firebaseConfig.messagingSenderId;
      const response = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/${projectNumber}/apps/${encodeURIComponent(firebaseConfig.appId)}:exchangeDebugToken?key=${encodeURIComponent(firebaseConfig.apiKey)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ debugToken: local.debugToken }),
      });
      if (!response.ok) throw new Error("Die lokale Firebase-Freigabe konnte nicht geprüft werden.");
      const result = await response.json();
      const ttl = Number.parseFloat(result.ttl);
      if (typeof result.token !== "string" || !Number.isFinite(ttl) || ttl <= 0) throw new Error("Die lokale Firebase-Freigabe ist ungültig.");
      return { token: result.token, expireTimeMillis: Date.now() + ttl * 1000 };
    } });
  }
  initializeAppCheck(app, {
    provider,
    isTokenAutoRefreshEnabled: true,
  });
  const auth = getAuth(app);
  await auth.authStateReady();
  const functions = getFunctions(app, "europe-west3");
  return {
    app,
    auth,
    onUserChanged: listener => onAuthStateChanged(auth,listener),
    db: getFirestore(app),
    callable: (name,options) => httpsCallable(functions, name,options),
    ensureAnonymousUser: listenerSession(auth),
    signInEditor: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => signOut(auth),
  };
}
