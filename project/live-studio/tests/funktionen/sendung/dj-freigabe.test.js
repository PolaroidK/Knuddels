"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createFirebaseProfileClient } = require("../../../src/firebase-profile-client");
const { registerBroadcastIpc } = require("../../../src/broadcast-ipc");

test("Ohne zentrale DJ-Freigabe startet keine Sendung und werden keine Sendegeheimnisse geladen", async () => {
  let allowed = true, active = true, reads = 0, engineStarts = 0;
  const client = createFirebaseProfileClient({ apiKey: "A".repeat(39), projectId: "synthetic-radio",
    tokenStore: { load: async () => null, save: async () => {}, clear: async () => {} },
    fetchImpl: async (url, options) => {
      const body = String(url).includes("accounts:signInWithPassword")
        ? { localId: "synthetic-dj", email: "dj@example.invalid", idToken: "test-token", refreshToken: "test-refresh", expiresIn: "3600" }
        : { enabled: active, permissions: { djBroadcast: allowed } };
      if (String(url).includes("manageAccountPermissions")) {
        assert.deepEqual(JSON.parse(options.body), { operation: "self" });
        assert.equal(options.headers.Authorization, "Bearer test-token");
      }
      return { ok: true, status: 200, json: async () => body };
    } });
  await client.signIn("dj@example.invalid", "Testpasswort");
  assert.deepEqual(await client.requireDjPermission(), { allowed: true });
  allowed = false;
  await assert.rejects(client.requireDjPermission(), /nicht freigegeben/);
  allowed = true; active = false;
  await assert.rejects(client.requireDjPermission(), /nicht freigegeben/);
  const handlers = new Map();
  registerBroadcastIpc({ ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    BrowserWindow: { getAllWindows: () => [] }, diagnostics: {}, getSession: () => null, setSession: () => {},
    authorizeBroadcast: () => client.requireDjPermission(), readStoredSettings: async () => { reads++; },
    startAudioEngine: async () => { engineStarts++; } });
  await assert.rejects(handlers.get("broadcast:start")(), /nicht freigegeben/);
  assert.equal(reads, 0, "Entzogener Arbeitszugang darf gespeicherte Sendegeheimnisse nicht für einen neuen Start laden");
  assert.equal(engineStarts, 0);
  console.log("Zentrale DJ-Freigabe, Pausierung und Sendestart ohne Freigabe geprüft.");
});
