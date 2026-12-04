"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const { createSettingsStore } = require("../../src/settings-store");
const { validateBundledServerDefault, reconcileServerProfiles } = require("../../src/server-default-profile");
const { mountpointForModeratorId, moderatorIdFromMountpoint } = require("../../src/spcast-access");
const verifyPackage = require("../../scripts/verify-packaged-server-default");
const bundled = require("../../assets/server-default.json");
const root = path.resolve(__dirname, "../..");

async function main() {
  validateBundledServerDefault(bundled);
  assert.equal(bundled.bitrateKbps, 320, "SPCast verwendet dieselbe Bitrate wie der Anbieter-AutoDJ");
  assert.throws(() => validateBundledServerDefault({ ...bundled, bitrateKbps: 999 }), /ungültig/);
  for (const field of ["username", "password", "passwordEncrypted", "mountpoint", "moderatorId", "credentials", "unexpected"]) {
    assert.throws(() => validateBundledServerDefault({ ...bundled, [field]: "synthetischer Testwert" }), /Zugangsdaten/);
  }
  const fresh = reconcileServerProfiles({}, bundled);
  assert.equal(fresh.activeServerId, "default");
  assert.equal(fresh.profiles[0].username, "");
  assert.equal(fresh.profiles[0].passwordEncrypted, "");
  assert.equal(fresh.profiles[0].mountpoint, "");
  assert.equal(mountpointForModeratorId("1"), "/dj01");
  assert.equal(mountpointForModeratorId("2"), "/dj02");
  assert.equal(mountpointForModeratorId("07"), "/dj07");
  assert.equal(mountpointForModeratorId("12"), "/dj12");
  assert.equal(mountpointForModeratorId("103"), "/dj103");
  assert.equal(moderatorIdFromMountpoint("/dj07"), "7");
  assert.equal(moderatorIdFromMountpoint("/stream_live"), "");
  for (const invalid of ["", "0", "-1", "1.5", "1e2", "abc", "/dj07", "9007199254740992"])
    assert.throws(() => mountpointForModeratorId(invalid), /Moderator-ID/);

  const legacy = { id: "default", host: "legacy.example", builtInRevision: bundled.revision,
    username: "alter-hauptzugang", passwordEncrypted: "alter-verschlüsselter-testwert" };
  const custom = { id: "custom", name: "Zusatzserver", host: "custom.example", username: "custom-user", passwordEncrypted: "custom-ciphertext" };
  const migrated = reconcileServerProfiles({ server: legacy, serverProfiles: [legacy, custom], activeServerId: "default" }, bundled);
  assert.equal(migrated.profiles[0].host, bundled.host);
  assert.equal(migrated.profiles[0].username, "");
  assert.equal(migrated.profiles[0].passwordEncrypted, "", "alte Standardzugangsdaten werden nicht auf SPCast übertragen");
  assert.deepEqual(migrated.profiles[1], custom);
  assert.equal(reconcileServerProfiles({ server: legacy }, bundled).profiles[0].passwordEncrypted, "");

  const previousPreset = { ...fresh.profiles[0], builtInRevision: 1, mountpoint: "/stream_live" };
  assert.equal(reconcileServerProfiles({ serverProfiles: [previousPreset] }, bundled).profiles[0].mountpoint, "",
    "die bisherige Hauptzugangsvorgabe wird nicht als persönlicher Mountpoint übernommen");
  const personal = { ...fresh.profiles[0], username: "moderator-test", passwordEncrypted: "personal-ciphertext", port: 8150, mountpoint: "/dj17" };
  const stored = { serverProfiles: [personal, custom], server: personal, activeServerId: "default" };
  assert.equal(reconcileServerProfiles(stored, bundled).changed, false, "lokale Zugangsdaten und Verbindungsänderungen bleiben erhalten");
  const updated = reconcileServerProfiles(stored, { ...bundled, revision: bundled.revision + 1 });
  assert.equal(updated.profiles[0].username, personal.username);
  assert.equal(updated.profiles[0].passwordEncrypted, personal.passwordEncrypted);
  assert.equal(updated.profiles[0].mountpoint, personal.mountpoint, "der persönliche Mountpoint übersteht Updates");
  assert.equal(updated.profiles[0].port, bundled.port);
  const oldAudioPreset = { ...personal, builtInRevision: 2, bitrateKbps: 128 };
  const newAudioPreset = reconcileServerProfiles({ serverProfiles: [oldAudioPreset], activeServerId: "default" }, bundled).profiles[0];
  assert.equal(newAudioPreset.bitrateKbps, 320);
  assert.equal(newAudioPreset.mountpoint, personal.mountpoint);
  assert.equal(newAudioPreset.username, personal.username);
  assert.equal(newAudioPreset.passwordEncrypted, personal.passwordEncrypted, "die neue Bitrate erhält den persönlichen Zugang");
  assert.equal(reconcileServerProfiles(stored, { ...bundled, presetId: "anderer-sender" }).profiles[0].passwordEncrypted, "");
  assert.equal(reconcileServerProfiles({ ...stored, activeServerId: "custom" }, bundled).activeServerId, "custom");
  assert.equal(personal.port, 8150, "die Umstellung verändert die Eingabe nicht");

  const workRoot = path.join(root, "../../build/live-studio", "test-work");
  await fsp.mkdir(workRoot, { recursive: true });
  const work = await fsp.mkdtemp(path.join(workRoot, "server-access-"));
  const encryptedValues = new Map();
  const safeStorage = {
    async isAsyncEncryptionAvailable() { return true; },
    async encryptStringAsync(value) {
      const token = Buffer.from(`synthetic-ciphertext-${encryptedValues.size}`);
      encryptedValues.set(token.toString("base64"), value);
      return token;
    },
    async decryptStringAsync(value) { return encryptedValues.get(value.toString("base64")); },
  };
  const filename = path.join(root, "src", "main.js");
  const sourceRequire = createRequire(filename);
  const handlers = new Map();
  const electron = {
  app: { setName() {}, getPath() { return process.cwd(); }, setPath() {}, commandLine: { getSwitchValue() { return ""; } }, requestSingleInstanceLock() { return true; }, on() {},
      whenReady() { return new Promise(() => {}); }, isPackaged: false },
    ipcMain: { handle(name, callback) { handlers.set(name, callback); } }, safeStorage,
  };
  const guardedFs = { ...fsp, async readFile(file, ...args) {
    assert.ok(!String(file).includes("build-local"), "die alte private Profildatei darf nicht gelesen werden");
    return fsp.readFile(file, ...args);
  } };
  const context = require("../hilfen/main-runtime.fixture.cjs").createMainRuntimeFixture(filename, { require: name => name === "electron" ? electron
    : name === "node:fs/promises" ? guardedFs : sourceRequire(name),
    __dirname: path.dirname(filename), process, Buffer, setTimeout, clearTimeout });
  vm.runInContext("globalThis.useTestStore = store => { settingsStore = store; };", context, { filename });
  const invoke = async (name, input) => {
    const result = await handlers.get(name)({}, input);
    if (result?.mischwerkUserError) throw new Error(result.mischwerkUserError);
    return JSON.parse(JSON.stringify(result));
  };
  try {
    const storeA = createSettingsStore(path.join(work, "moderator-a.json"));
    context.useTestStore(storeA);
    const initial = await invoke("settings:load-server");
    assert.equal(initial.profiles[0].username, "");
    assert.equal(initial.profiles[0].hasPassword, false);
    assert.equal((await invoke("settings:reveal-server-password", "default")).password, "");
    assert.equal(encryptedValues.size, 0, "Erststart benötigt kein mitgeliefertes Passwort");
    // Stellt das zuvor vom Inhaber zentral geladene Ziel dar; DJs ändern diese Felder nicht.
    const central = { ...(await storeA.read()).serverProfiles[0], mountpoint: "/dj17" };
    await storeA.save({ serverProfiles: [central], server: central });
    const input = { ...initial.profiles[0], moderatorId: "17", mountpoint: "/dj17", username: "moderator-a", password: "Nur-für-diesen-Test!" };
    await assert.rejects(invoke("settings:save-server", { ...input, moderatorId: "" }), /Moderator-ID/);
    await assert.rejects(invoke("settings:save-server", { ...input, password: "" }), /Moderatorenzugangs/);
    const saved = await invoke("settings:save-server", input);
    assert.equal(saved.profiles[0].username, "moderator-a");
    assert.equal(saved.profiles[0].hasPassword, true);
    assert.equal(saved.profiles[0].mountpoint, "/dj17", "der Hauptprozess leitet den Mountpoint selbst aus der ID ab");
    assert.ok(!JSON.stringify(saved).includes(input.password));
    assert.ok(!Object.hasOwn(saved.profiles[0], "passwordEncrypted"));
    const persisted = await storeA.read();
    assert.equal(persisted.server.bitrateKbps, 320, "das Bearbeiten des Zugangs erhält die vorbelegte Sendequalität");
    assert.ok(!JSON.stringify(persisted).includes(input.password), "im Profil steht kein Klartextpasswort");
    assert.equal(encryptedValues.get(persisted.server.passwordEncrypted), input.password);
    assert.equal((await invoke("settings:reveal-server-password", "default")).password, input.password,
      "das Auge erhält das gespeicherte Passwort erst beim ausdrücklichen Abruf");
    await assert.rejects(invoke("settings:reveal-server-password", "unselected-server"), /ausgewählten Sendezugangs/);
    assert.ok(!Object.hasOwn((await invoke("settings:load-server")).profiles[0], "password"),
      "normales Laden verrät auch nach dem Anzeigen kein Klartextpasswort");
    await assert.rejects(invoke("settings:save-server", { ...input, password: "", port: 8150, moderatorId: "23" }), /Inhaber/);
    await invoke("settings:save-server", { ...input, password: "", username: "moderator-a-neu" });
    const reloaded = await invoke("settings:load-server");
    assert.equal(reloaded.profiles[0].hasPassword, true);
    assert.equal(reloaded.profiles[0].port, initial.profiles[0].port);
    assert.equal(reloaded.profiles[0].mountpoint, "/dj17");
    assert.equal((await storeA.read()).server.passwordEncrypted, persisted.server.passwordEncrypted);
    await assert.rejects(invoke("settings:save-server", { ...input, username: "" }), /Benutzernamen/);

    context.useTestStore(createSettingsStore(path.join(work, "moderator-b.json")));
    const second = await invoke("settings:load-server");
    assert.equal(second.profiles[0].username, "");
    assert.equal(second.profiles[0].hasPassword, false, "ein anderes lokales Profil übernimmt keinen fremden Zugang");
    assert.equal((await invoke("settings:reveal-server-password", "default")).password, "");
    context.useTestStore(createSettingsStore(path.join(work, "moderator-a.json")));
    assert.equal((await invoke("settings:load-server")).profiles[0].hasPassword, true, "Zugang übersteht das erneute Laden des Profils");
    await invoke("settings:save-server", { ...input, password: "", clearPassword: true });
    assert.equal((await invoke("settings:load-server")).profiles[0].hasPassword, false);
    assert.equal((await invoke("settings:reveal-server-password", "default")).password, "");

    const resources = path.join(work, "package", "resources");
    await fsp.mkdir(resources, { recursive: true });
    await fsp.copyFile(path.join(root, 'assets', 'radio.ico'), path.join(resources, 'radio.ico'));
    const resourceFile = path.join(resources, "server-default.json");
    const packagedSource = path.join(work, "package-source");
    await fsp.cp(path.join(root, "src"), path.join(packagedSource, "src"), { recursive: true });
    await require("@electron/asar").createPackage(packagedSource, path.join(resources, "app.asar"));
    await fsp.writeFile(resourceFile, JSON.stringify(bundled));
    await verifyPackage({ appOutDir: path.dirname(resources) });
    await fsp.writeFile(resourceFile, JSON.stringify({ ...bundled, password: "synthetisches-verbotenes-passwort" }));
    await assert.rejects(verifyPackage({ appOutDir: path.dirname(resources) }), /Zugangsdaten/);
    const packageConfig = require("../../package.json").build;
    assert.equal(packageConfig.extraResources.find((entry) => entry.to === "server-default.json").from, "assets/server-default.json");
    assert.ok(!JSON.stringify(packageConfig).includes("build-local"));
    assert.equal(packageConfig.afterPack, "scripts/after-pack.cjs");
  } finally {
    await fsp.rm(work, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ publicPresetOnly: true, moderatorIdDerivesMountpoint: true, personalMountpointSurvivesUpdates: true,
    legacyCredentialsRemoved: true, personalCredentialsSurviveUpdates: true,
    localProfileIsolation: true, credentialSaveAndReload: true, privateProfileNotRead: true, packagedCredentialsRejected: true }, null, 2));
}

test("Die mitgelieferte Sendervorgabe enthält nur öffentliche Felder und isoliert lokale Profile", main);
