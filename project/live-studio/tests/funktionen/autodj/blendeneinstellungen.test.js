"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  MIN_SECONDS,
  MAX_SECONDS,
  DEFAULT_SECONDS,
  clampSeconds,
  normalizeInput,
  createCrossfadeSettings,
} = require("../../../src/crossfade-settings");

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
  };
}

function settingsFor(storage, profileId = "account-1") {
  return createCrossfadeSettings({
    storage,
    preferenceKey: (name) => `mischwerk-${profileId}-${name}`,
    isDefaultProfile: () => profileId === "default",
  });
}

test("Grenzen und Vorgabe der Überblendung sind zentral festgelegt", () => {
  assert.equal(MIN_SECONDS, 0);
  assert.equal(MAX_SECONDS, 20);
  assert.equal(DEFAULT_SECONDS, 3);
  assert.equal(clampSeconds(-4), 0);
  assert.equal(clampSeconds(25), 20);
  assert.equal(clampSeconds(7.5), 7.5);
  assert.equal(normalizeInput(22.04, 3), "20.0");
  assert.equal(normalizeInput(Number.NaN, 4.25), "4.3");
  assert.equal(normalizeInput(Number.NaN), "3.0");
});

test("ein frisches Profil startet mit drei Sekunden und aktiver Überblendung", () => {
  const storage = memoryStorage();
  assert.deepEqual(settingsFor(storage).loadProfile(), { seconds: "3", enabled: true });
  assert.equal(storage.values.get("mischwerk-account-1-crossfade-seconds"), "3");
  assert.equal(storage.values.get("mischwerk-account-1-crossfade-dynamic-version"), "1");
});

test("gespeicherte Werte werden begrenzt gelesen und unverändert geschrieben", () => {
  const storage = memoryStorage({
    "mischwerk-account-1-crossfade-seconds": "42",
    "mischwerk-account-1-crossfade-dynamic-version": "1",
    "mischwerk-account-1-crossfade-enabled": "false",
  });
  const settings = settingsFor(storage);
  assert.deepEqual(settings.loadProfile(), { seconds: "20", enabled: false });
  settings.writeSeconds("5.5");
  settings.writeEnabled(true);
  assert.equal(settings.readSeconds(), 5.5);
  assert.equal(settings.readEnabled(), true);
  assert.equal(settings.storedSecondsOr(3), 5.5);
});

test("Altdaten-Migration: frühere 8-Sekunden-Vorgabe und profillose Schlüssel des Standardprofils", () => {
  const oldDefault = memoryStorage({ "mischwerk-account-1-crossfade-seconds": "8" });
  assert.equal(settingsFor(oldDefault).loadProfile().seconds, "3");
  const explicitEight = memoryStorage({
    "mischwerk-account-1-crossfade-seconds": "8",
    "mischwerk-account-1-crossfade-dynamic-version": "1",
  });
  assert.equal(settingsFor(explicitEight).loadProfile().seconds, "8");
  const legacy = memoryStorage({ "mischwerk-crossfade-seconds": "6", "mischwerk-crossfade-enabled": "false" });
  assert.deepEqual(settingsFor(legacy, "default").loadProfile(), { seconds: "6", enabled: false });
  assert.deepEqual(settingsFor(legacy, "account-1").loadProfile(), { seconds: "3", enabled: true });
});

test("nicht verfügbarer Speicher fällt auf die Vorgaben zurück", () => {
  const broken = { getItem() { throw new Error("gesperrt"); }, setItem() { throw new Error("gesperrt"); } };
  const settings = settingsFor(broken);
  assert.deepEqual(settings.loadProfile(), { seconds: "3", enabled: true });
  assert.equal(settings.readSeconds(), 3);
  assert.equal(settings.readEnabled(), true);
  assert.equal(settings.storedSecondsOr(4), 4);
  assert.doesNotThrow(() => settings.writeSeconds("2"));
});
