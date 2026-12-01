"use strict";
const { createUserError } = require("./user-errors");
const { firebaseErrorMessage } = require("./firebase-errors");
const { createFirebaseRequest } = require("./firebase-request");
const {
  createFirebaseHandoverClient,
} = require("./firebase-handover-client.js");
const {
  createFirebaseProfileDataClient,
  MAX_PROFILE_BYTES,
} = require("./firebase-profile-data-client.js");
const AUTH_BASE = "https://identitytoolkit.googleapis.com/v1";
const TOKEN_URL = "https://securetoken.googleapis.com/v1/token";
function createFirebaseProfileClient({
  apiKey,
  projectId,
  fetchImpl = fetch,
  tokenStore,
}) {
  let session = null,
    refreshToken = null,
    idToken = null,
    tokenExpiresAt = 0;
  let refreshRequest = null;
  let accountDetailsLoaded = false;
  let sessionGeneration = 0;
  const requestJson = createFirebaseRequest(fetchImpl);
  function isConfigured() {
    return (
      typeof apiKey === "string" &&
      apiKey.length > 0 &&
      typeof projectId === "string" &&
      /^[a-z0-9-]{4,128}$/.test(projectId)
    );
  }

  function requireConfiguration() {
    if (!isConfigured())
      throw createUserError(
        "Das Firebase-Projekt ist noch nicht mit Mischwerk verbunden.",
      );
  }

  async function authenticate(endpoint, email, password, displayName = "") {
    requireConfiguration();
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : "";
    if (
      !normalizedEmail ||
      normalizedEmail.length > 254 ||
      !normalizedEmail.includes("@")
    )
      throw createUserError("Gib eine gültige E-Mail-Adresse ein.");
    if (
      typeof password !== "string" ||
      password.length < 6 ||
      password.length > 1024
    )
      throw createUserError(
        "Das Passwort muss mindestens sechs Zeichen lang sein.",
      );
    const result = await requestJson(
      `${AUTH_BASE}/accounts:${endpoint}?key=${encodeURIComponent(apiKey)}`,
      {
        body: {
          email: normalizedEmail,
          password,
          ...(endpoint === "signUp" ? { displayName } : {}),
          returnSecureToken: true,
        },
      },
    );
    if (
      typeof result.localId !== "string" ||
      typeof result.idToken !== "string" ||
      typeof result.refreshToken !== "string"
    )
      throw createUserError(
        "Firebase hat keine vollständige Anmeldung zurückgegeben.",
      );
    const nextSession = {
      uid: result.localId,
      email: result.email || normalizedEmail,
      displayName: result.displayName || "",
    };
    await tokenStore?.save(result.refreshToken, nextSession.email);
    refreshToken = result.refreshToken;
    idToken = result.idToken;
    tokenExpiresAt =
      Date.now() + Math.max(60, Number(result.expiresIn) || 3600) * 1000;
    session = nextSession;
    accountDetailsLoaded = true;
    handovers.clearDjAccountsCache();
    void handovers.listDjAccounts().catch(() => {});
    return { ...session };
  }

  async function signIn(email, password) {
    return authenticate("signInWithPassword", email, password);
  }

  async function signUp(email, password, displayName) {
    const normalizedName =
      typeof displayName === "string"
        ? displayName.trim().replace(/\s+/g, " ")
        : "";
    if (
      !normalizedName ||
      normalizedName.length > 161 ||
      normalizedName.split(" ").length < 2
    )
      throw createUserError(
        "Gib Vor- und Nachnamen ein, bevor du dein Konto erstellst.",
      );
    return authenticate("signUp", email, password, normalizedName);
  }

  async function sendPasswordReset(email) {
    requireConfiguration();
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : "";
    if (
      !normalizedEmail ||
      normalizedEmail.length > 254 ||
      !normalizedEmail.includes("@")
    )
      throw createUserError("Gib zuerst deine E-Mail-Adresse ein.");
    await requestJson(
      `${AUTH_BASE}/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
      {
        body: { requestType: "PASSWORD_RESET", email: normalizedEmail },
        headers: { "X-Firebase-Locale": "de" },
      },
    );
  }

  function refreshSession() {
    if (refreshRequest) return refreshRequest;
    const operation = performRefreshSession().finally(() => { if (refreshRequest === operation) refreshRequest = null; });
    refreshRequest = operation;
    return operation;
  }
  async function performRefreshSession() {
    const generation = sessionGeneration;
    requireConfiguration();
    let storedSession = null;
    if (!refreshToken) {
      storedSession = await tokenStore?.load();
      refreshToken = storedSession?.refreshToken || null;
    }
    if (!refreshToken) return null;
    const form = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
    const result = await requestJson(
      `${TOKEN_URL}?key=${encodeURIComponent(apiKey)}`,
      {
        body: form.toString(),
        contentType: "application/x-www-form-urlencoded",
      },
    );
    if (generation !== sessionGeneration) throw createUserError("Die Anmeldung wurde inzwischen beendet.");
    const userId =
      typeof result.user_id === "string" ? result.user_id : result.localId;
    if (
      typeof userId !== "string" ||
      typeof result.id_token !== "string" ||
      typeof result.refresh_token !== "string"
    )
      throw createUserError(
        "Die gespeicherte Mischwerk-Anmeldung ist ungültig. Melde dich erneut an.",
      );
    refreshToken = result.refresh_token;
    idToken = result.id_token;
    tokenExpiresAt =
      Date.now() + Math.max(60, Number(result.expires_in) || 3600) * 1000;
    session = {
      uid: userId,
      email: session?.email || storedSession?.email || "",
      displayName: session?.displayName || "",
    };
    await tokenStore?.save(refreshToken, session.email);
    return { ...session };
  }

  async function getSession({ restore = false } = {}) {
    if (!isConfigured())
      return { configured: false, signedIn: false, email: "" };
    if (!session && restore) {
      try {
        await refreshSession();
      } catch (error) {
        if (
          ["INVALID_REFRESH_TOKEN", "USER_DISABLED", "USER_NOT_FOUND"].includes(
            error.providerCode,
          )
        )
          await signOut();
      }
    }
    if (session && !accountDetailsLoaded) {
      const currentSession = session;
      try {
        const account = await requestJson(
          `${AUTH_BASE}/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
          {
            body: { idToken: await getIdToken() },
          },
        );
        if (session === currentSession) session.displayName =
          typeof account?.users?.[0]?.displayName === "string"
            ? account.users[0].displayName
            : session.displayName;
        if (session === currentSession) accountDetailsLoaded = true;
      } catch {}
    }
    if (session) void handovers.listDjAccounts().catch(() => {});
    return {
      configured: true,
      signedIn: Boolean(session),
      uid: session?.uid || "",
      email: session?.email || "",
      displayName: session?.displayName || "",
    };
  }

  async function updateDisplayName(firstName, lastName) {
    requireConfiguration();
    const first =
      typeof firstName === "string"
        ? firstName.trim().replace(/\s+/g, " ")
        : "";
    const last =
      typeof lastName === "string" ? lastName.trim().replace(/\s+/g, " ") : "";
    if (!first || !last || first.length > 80 || last.length > 80)
      throw createUserError(
        "Gib Vor- und Nachnamen mit höchstens 80 Zeichen ein.",
      );
    const displayName = `${first} ${last}`;
    const result = await requestJson(
      `${AUTH_BASE}/accounts:update?key=${encodeURIComponent(apiKey)}`,
      {
        body: {
          idToken: await getIdToken(),
          displayName,
          returnSecureToken: true,
        },
      },
    );
    if (result.idToken) idToken = result.idToken;
    if (result.refreshToken) {
      refreshToken = result.refreshToken;
      await tokenStore?.save(refreshToken, session?.email || "");
    }
    if (result.expiresIn)
      tokenExpiresAt =
        Date.now() + Math.max(60, Number(result.expiresIn) || 3600) * 1000;
    if (session) session.displayName = displayName;
    return { displayName };
  }

  async function getIdToken() {
    if (!session || !refreshToken)
      throw createUserError("Melde dich zuerst bei deinem Mischwerk-Konto an.");
    if (Date.now() + 60_000 >= tokenExpiresAt) {
      const restored = await refreshSession();
      if (!restored)
        throw createUserError(
          "Melde dich erneut bei deinem Mischwerk-Konto an.",
        );
    }
    return idToken;
  }

  async function requireDjPermission() {
    requireConfiguration();
    const url = `https://europe-west3-${encodeURIComponent(projectId)}.cloudfunctions.net/manageAccountPermissions`;
    const result = await requestJson(url, {
      method: "POST",
      bearerToken: await getIdToken(),
      body: { operation: "self" },
    });
    if (result?.enabled !== true || result?.permissions?.djBroadcast !== true)
      throw createUserError(
        "Für dein Konto ist der DJ-Arbeitszugang nicht freigegeben. Bitte wende dich an die Verwaltung.",
      );
    return { allowed: true };
  }

  async function signOut() {
    ++sessionGeneration;
    refreshRequest = null;
    session = null;
    accountDetailsLoaded = false;
    handovers.clearDjAccountsCache();
    studio.clearWishQueueV2Cache();
    refreshToken = null;
    idToken = null;
    tokenExpiresAt = 0;
    await tokenStore?.clear();
    return { signedIn: false };
  }
  const boundary = {
    projectId,
    requireConfiguration,
    requestJson,
    getIdToken,
    getSessionIdentity: () => session,
  };
  const studio = require("./firebase-studio-client").createFirebaseStudioClient(boundary);
  const handovers = createFirebaseHandoverClient(boundary);
  const profiles = createFirebaseProfileDataClient(boundary);
  return {
    isConfigured,
    signUp,
    signIn,
    sendPasswordReset,
    getSession,
    getIdentity: () => session && { uid: session.uid },
    updateDisplayName,
    requireDjPermission,
    signOut,
    ...profiles,
    ...handovers,
    ...studio,
  };
}
module.exports = {
  createFirebaseProfileClient,
  firebaseErrorMessage,
  MAX_PROFILE_BYTES,
};
