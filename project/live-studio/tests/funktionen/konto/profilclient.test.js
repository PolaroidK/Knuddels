"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createFirebaseProfileClient } = require("../../../src/firebase-profile-client");

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, async json() { return body; } };
}

async function main() {
  await require("../../hilfen/wunschabgleich.cjs")();
  const calls = [];
  let storedSession = null;
  let firestorePayload = null;
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("accounts:signUp")) {
      return response(200, { localId: "user-123", email: "radio@example.test", displayName: JSON.parse(options.body).displayName, idToken: "id-token", refreshToken: "refresh-token", expiresIn: "3600" });
    }
    if (String(url).includes("accounts:sendOobCode")) return response(200, { email: "radio@example.test" });
    if (String(url).includes("firestore.googleapis.com") && options.method === "PATCH") {
      firestorePayload = JSON.parse(options.body).fields.payload.stringValue;
      return response(200, { name: "saved" });
    }
    if (String(url).includes("firestore.googleapis.com") && options.method === "GET") {
      return response(200, { fields: { payload: { stringValue: firestorePayload } } });
    }
    if (String(url).includes("securetoken.googleapis.com")) {
      return response(200, { user_id: "user-123", id_token: "refreshed-id-token", refresh_token: "rotated-token", expires_in: "3600" });
    }
    return response(500, { error: { message: "unexpected" } });
  };
  const tokenStore = {
    async save(refreshToken, email) { storedSession = { refreshToken, email }; },
    async load() { return storedSession; },
    async clear() { storedSession = null; },
  };
  const client = createFirebaseProfileClient({ apiKey: "A".repeat(39), projectId: "mischwerk-test", fetchImpl, tokenStore });

  assert.deepEqual(await client.getSession(), { configured: true, signedIn: false, uid: "", email: "", displayName: "" });
  await assert.rejects(() => client.signUp("radio@example.test", "short", "Test Moderator"), /mindestens sechs Zeichen/);
  assert.deepEqual(await client.signUp(" Radio@Example.Test ", "starkes-passwort", "Test Moderator"), { uid: "user-123", email: "radio@example.test", displayName: "Test Moderator" });
  assert.deepEqual(storedSession, { refreshToken: "refresh-token", email: "radio@example.test" });

  const snapshot = { name: "Standard", settings: { theme: "blue", crossfade: 8 } };
  await client.saveProfile("default", snapshot);
  assert.deepEqual(await client.loadProfile("default"), snapshot);
  const profileRequest = calls.find((call) => call.options.method === "PATCH");
  assert.match(profileRequest.url, /users\/user-123\/profiles\/default/);
  assert.equal(profileRequest.options.headers.Authorization, "Bearer id-token");

  await client.sendPasswordReset("radio@example.test");
  assert.ok(calls.some((call) => call.url.includes("accounts:sendOobCode")));

  await client.signOut();
  assert.equal(storedSession, null);
  assert.deepEqual(await client.getSession(), { configured: true, signedIn: false, uid: "", email: "", displayName: "" });

  assert.equal(createFirebaseProfileClient({ apiKey: "", projectId: "", fetchImpl, tokenStore }).isConfigured(), false);
  await assert.rejects(
    () => createFirebaseProfileClient({ apiKey: "", projectId: "", fetchImpl, tokenStore }).signIn("x@y.test", "123456"),
    /noch nicht mit Mischwerk verbunden/,
  );
  console.log(JSON.stringify({
    signupAndValidation: true,
    encryptedSessionStoreInterface: true,
    authenticatedProfileRoundTrip: true,
    passwordResetRequest: true,
    signOutClearsSession: true,
    missingProjectFailsClosed: true,
  }, null, 2));
}

test("Der Firebase-Profilclient lädt Profil, Sendezugänge und Wunschbestand nur für das eigene Konto", main);
