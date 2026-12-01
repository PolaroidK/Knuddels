"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, deleteDoc, Timestamp, setLogLevel } = require("firebase/firestore");
const { createFirebaseProfileClient } = require("../src/firebase-profile-client");
const { deriveCloudEncryptionKey, encryptCloudSecret, decryptCloudSecret } = require("../src/cloud-secret");

function emulatorEndpoint(variable) {
  const value = process.env[variable];
  if (!value) throw new Error("Die lokalen Firebase-Emulatoren müssen durch den Prüflauf gestartet werden.");
  const endpoint = new URL(`http://${value}`);
  if (!["127.0.0.1", "localhost"].includes(endpoint.hostname))
    throw new Error("Der Integrationstest darf nur lokale Emulatoren ansprechen.");
  return endpoint;
}

function createEmulatorFetch(getDjAccounts = () => []) {
  const routes = new Map([
    ["identitytoolkit.googleapis.com", emulatorEndpoint("FIREBASE_AUTH_EMULATOR_HOST").origin],
    ["securetoken.googleapis.com", emulatorEndpoint("FIREBASE_AUTH_EMULATOR_HOST").origin],
    ["firestore.googleapis.com", emulatorEndpoint("FIRESTORE_EMULATOR_HOST").origin],
  ]);
  return (input, options) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "europe-west3-demo-mischwerk.cloudfunctions.net")
      return Promise.resolve(new Response(JSON.stringify({ accounts: getDjAccounts() }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const emulator = routes.get(url.hostname);
    if (!emulator) throw new Error("Der Integrationstest darf nur lokale Firebase-Emulatoren ansprechen.");
    const destination = new URL(emulator);
    destination.pathname = url.hostname === "firestore.googleapis.com"
      ? url.pathname
      : `/${url.hostname}${url.pathname}`;
    destination.search = url.search;
    return fetch(destination, options);
  };
}

function createMemoryTokenStore() {
  let saved = null;
  return {
    async save(refreshToken, email) { saved = { refreshToken, email }; },
    async load() { return saved; },
    async clear() { saved = null; },
  };
}

let failureStage = "setup";
async function main() {
  setLogLevel("silent");
  const root = path.resolve(__dirname, "..");
  // Einzige Regelquelle ist das gemeinsame Firebase-Backend im Radio-Bereich.
  const rules = fs.readFileSync(path.join(root, "..", "..", "android-radio", "project", "firebase", "firestore.rules"), "utf8");
  const firestoreEndpoint = emulatorEndpoint("FIRESTORE_EMULATOR_HOST");
  const environment = await initializeTestEnvironment({
    projectId: "demo-mischwerk",
    firestore: { host: firestoreEndpoint.hostname, port: Number(firestoreEndpoint.port), rules },
  });
  try {
    const owner = environment.authenticatedContext("radio-user-1").firestore();
    const otherUser = environment.authenticatedContext("radio-user-2").firestore();
    const anonymous = environment.unauthenticatedContext().firestore();
    const ownProfile = doc(owner, "users/radio-user-1/profiles/p-standard");
    const foreignProfile = doc(otherUser, "users/radio-user-1/profiles/p-standard");
    const otherOwnerPath = doc(owner, "users/radio-user-2/profiles/p-standard");
    const validProfile = { payload: JSON.stringify({ version: 1, name: "Standard" }), updatedAt: Timestamp.now() };

    await assertSucceeds(setDoc(ownProfile, validProfile));
    await assertSucceeds(getDoc(ownProfile));
    await assertFails(getDoc(foreignProfile));
    await assertFails(setDoc(foreignProfile, validProfile));
    await assertFails(setDoc(otherOwnerPath, validProfile));
    await assertFails(getDoc(doc(anonymous, "users/radio-user-1/profiles/p-standard")));
    await assertFails(setDoc(doc(anonymous, "users/radio-user-1/profiles/p-anonymous"), validProfile));
    await assertFails(setDoc(ownProfile, { ...validProfile, secret: "unexpected" }));
    await assertFails(setDoc(ownProfile, { ...validProfile, payload: "x".repeat(900_001) }));
    await assertFails(deleteDoc(ownProfile));

    failureStage = "Gemeinsame Musik: aktiver Lesezugriff und ausschließlich serverseitige Katalogänderungen";
    await require("../tests/shared-music-rules")({ environment });
    failureStage = "sender Firebase account";
    const tokenStore = createMemoryTokenStore();
    let djAccounts = [];
    const client = createFirebaseProfileClient({
      apiKey: "fake-api-key",
      projectId: "demo-mischwerk",
      fetchImpl: createEmulatorFetch(() => djAccounts),
      tokenStore,
    });
    const integrationEmail = `integration-${randomUUID()}@example.test`;
    const account = await client.signUp(integrationEmail, "Mischwerk-Emulator-2026!", "Test Moderator");
    assert.equal(account.email, integrationEmail);
    const grantDj = uid => environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'accountPermissions', uid),
      {version:1,revision:1,enabled:true,permissions:{djBroadcast:true}}));
    await grantDj(account.uid);
    failureStage = "sender DJ access";
    await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), `users/${account.uid}/profiles/account/djAccess/server`),
      { host: "radio.example", port: 80, mountpoint: "/dj01", moderatorId: "1", username: "initial", password: "initial", tls: false, isPublic: false, updatedAt: Timestamp.now() }));
    await client.saveDjAccess({ host: "radio.example", port: 80, mountpoint: "/dj01", moderatorId: "1", username: "test-dj-1", password: "test-passwort-1", tls: false, isPublic: false });
    failureStage = "Wunschübertragung und lesender Studio-Zugriff";
    await require("../tests/wish-sync-emulator")({ client, owner, anonymous, environment });
    const targetTokenStore = createMemoryTokenStore();
    const targetClient = createFirebaseProfileClient({
      apiKey: "fake-api-key",
      projectId: "demo-mischwerk",
      fetchImpl: createEmulatorFetch(() => djAccounts),
      tokenStore: targetTokenStore,
    });
    failureStage = "target Firebase account";
    const targetAccount = await targetClient.signUp(`integration-target-${randomUUID()}@example.test`, "Mischwerk-Emulator-2026!", "Target DJ");
    await grantDj(targetAccount.uid);
    await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), `users/${targetAccount.uid}/profiles/account/djAccess/server`),
      { host: "radio.example", port: 80, mountpoint: "/dj02", moderatorId: "2", username: "initial", password: "initial", tls: false, isPublic: false, updatedAt: Timestamp.now() }));
    await targetClient.saveDjAccess({ host: "radio.example", port: 80, mountpoint: "/dj02", moderatorId: "2", username: "test-dj-2", password: "test-passwort-2", tls: false, isPublic: false });
    failureStage = "DJ-Auswahl";
    djAccounts = [
      { uid: account.uid, username: "test-dj-1" },
      { uid: targetAccount.uid, username: "test-dj-2" },
    ];
    failureStage = "DJ-Auswahlliste des Absenders";
    // Die Zugänge wurden nach dem Anmelde-Vorladen angelegt: den echten Serverstand prüfen.
    assert.deepEqual(await client.listDjAccounts({ refresh: true }), [{ uid: targetAccount.uid, username: "test-dj-2" }]);
    failureStage = "DJ-Auswahlliste des Empfängers";
    assert.deepEqual(await targetClient.listDjAccounts({ refresh: true }), [{ uid: account.uid, username: "test-dj-1" }]);
    failureStage = "Version-2-Regie ausschließlich über Backend";
    await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'studioProtocol/current'), { authority: 'studio' }));
    const integrationDj = environment.authenticatedContext(account.uid).firestore();
    await assertFails(setDoc(doc(integrationDj, 'djHandovers/current'), {
      requestId: randomUUID(), status: 'offered', fromUid: account.uid, fromName: 'DJ',
      toUid: targetAccount.uid, toName: 'DJ Ziel', createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now()+180000),
    }));
    await assertFails(updateDoc(doc(integrationDj, `users/${account.uid}/profiles/account/djAccess/server`), { port: 81 }));
    await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'liveStudioWishes/canonical-active'), { active: true, text: 'Privater Wunsch' }));
    await assertFails(getDoc(doc(integrationDj, 'liveStudioWishes/canonical-active')));
    assert.match((await client.loadDjAccessBinding()).targetBindingRevision, /^\d+:\d+$/);
    const selfOffer = {
      requestId: randomUUID(), status: "offered", fromUid: account.uid, fromName: "test-dj-1",
      toUid: account.uid, toName: "test-dj-1", createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 180_000),
    };
    await assertFails(setDoc(doc(owner, "djHandovers/current"), selfOffer));
    const mountpointOffer = {
      ...selfOffer,
      requestId: randomUUID(),
      toUid: targetAccount.uid,
      toName: "test-dj-2",
      mountpoint: "/dj02",
    };
    await assertFails(setDoc(doc(owner, "djHandovers/current"), mountpointOffer));
    const testCloudKey = deriveCloudEncryptionKey("Mischwerk-Emulator-2026!", account.uid);
    const encryptedServerPasswords = encryptCloudSecret([{ id: "radio-one", password: "nur-ein-testpasswort" }], testCloudKey);
    const clientSnapshot = {
      version: 1,
      profileName: "Emulatorprofil",
      preferences: { mode: "dark" },
      serverProfiles: [{ id: "radio-one", hasPassword: true }],
      activeServerId: "radio-one",
      encryptedServerPasswords,
      queue: [],
    };
    await client.saveProfile("p-standard", clientSnapshot);

    const restoredClient = createFirebaseProfileClient({
      apiKey: "fake-api-key",
      projectId: "demo-mischwerk",
      fetchImpl: createEmulatorFetch(() => djAccounts),
      tokenStore,
    });
    const restoredSession = await restoredClient.getSession({ restore: true });
    assert.equal(restoredSession.signedIn, true);
    assert.equal(restoredSession.email, account.email);
    const restoredSnapshot = await restoredClient.loadProfile("p-standard");
    assert.deepEqual(restoredSnapshot, clientSnapshot);
    assert.deepEqual(decryptCloudSecret(restoredSnapshot.encryptedServerPasswords, testCloudKey), [
      { id: "radio-one", password: "nur-ein-testpasswort" },
    ]);
    await restoredClient.signOut();
    assert.equal(await tokenStore.load(), null);

    console.log(JSON.stringify({
      ownerCanReadAndWrite: true,
      otherAccountDenied: true,
      unauthenticatedDenied: true,
      unexpectedFieldsAndOversizedPayloadDenied: true,
      cloudDeletionDenied: true,
      applicationClientSignupRefreshAndProfileSync: true,
      djDirectoryExcludesSelfAndReturnsUsernameOnly: true,
      directVersion2HandoverDenied: true,
      selfHandoverDenied: true,
      mountpointDisclosureDenied: true,
      encryptedServerPasswordRoundTrip: true,
      emulatorRequestsNeverReachProduction: true,
    }, null, 2));
  } finally {
    await environment.cleanup();
  }
}

main().catch((error) => {
  console.error(`${failureStage} (${error.status || "ohne HTTP-Status"}/${error.providerCode || "ohne Firebase-Code"}): ${error.message}`);
  process.exitCode = 1;
});
