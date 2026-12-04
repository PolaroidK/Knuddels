"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { FIXED_FIREBASE_PROJECT_ID, readFirebaseProjectConfig, validateFirebaseProjectConfig } = require("../../src/firebase-project-config");

async function main() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "mischwerk-firebase-config-"));
  const configPath = path.join(directory, "firebase-config.json");
  try {
    assert.deepEqual(await readFirebaseProjectConfig(configPath), { apiKey: "", projectId: "" });
    await fs.writeFile(configPath, JSON.stringify({ apiKey: "A".repeat(39), projectId: FIXED_FIREBASE_PROJECT_ID }), "utf8");
    assert.deepEqual(await readFirebaseProjectConfig(configPath), { apiKey: "A".repeat(39), projectId: FIXED_FIREBASE_PROJECT_ID });
    assert.throws(() => validateFirebaseProjectConfig({ apiKey: "A".repeat(39), projectId: "mischwerk-radio" }), /festen Mischwerk-Projekt/);
    await fs.writeFile(configPath, JSON.stringify({ apiKey: "", projectId: "" }), "utf8");
    assert.deepEqual(await readFirebaseProjectConfig(configPath), { apiKey: "", projectId: "" });
    await fs.writeFile(configPath, JSON.stringify({ apiKey: "short", projectId: "bad project" }), "utf8");
    await assert.rejects(() => readFirebaseProjectConfig(configPath), /Firebase-Projektkonfiguration ist ungültig/);
    console.log(JSON.stringify({ missingConfigDisabled: true, fixedProjectAccepted: true, otherProjectRejected: true, emptyConfigDisabled: true, invalidConfigRejected: true }, null, 2));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("Die Firebase-Clientkonfiguration nimmt nur das gemeinsame Projekt und öffentliche Felder an", main);
