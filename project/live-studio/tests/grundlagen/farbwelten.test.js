"use strict";
const test = require("node:test");

test("Alle acht Farbwelten sind eindeutig, im Cloudprofil rundlauffähig und im Browser wie in Node nutzbar", () => {
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { themes, defaultTheme, normalizeTheme, isCurrentTheme } = require("../../src/color-themes");
const { createCloudProfileSnapshot, validateCloudProfileSnapshot, sanitizeCloudPreferences } = require("../../src/cloud-profile-data");

assert.equal(themes.length, 8);
assert.equal(new Set(themes.map((theme) => theme.id)).size, themes.length);
assert.equal(new Set(themes.map((theme) => theme.accent)).size, themes.length);
for (const theme of themes) {
  assert.match(theme.accent, /^#[a-f0-9]{6}$/);
  assert.match(theme.deckB, /^#[a-f0-9]{6}$/);
  assert.notEqual(theme.accent, theme.deckB);
  for (const mode of ["dark", "light"]) {
    const snapshot = createCloudProfileSnapshot("Farbprüfung", {}, { theme: theme.id, mode }, []);
    validateCloudProfileSnapshot(snapshot);
    assert.equal(snapshot.preferences.theme, theme.id);
    assert.equal(sanitizeCloudPreferences(snapshot.preferences).theme, theme.id);
  }
}

const legacy = createCloudProfileSnapshot("Altbestand", {}, {}, []);
legacy.preferences.theme = "mint";
// Alte Farbweltnamen werden nur lokal übersetzt; Cloudprofile tragen ausschließlich aktuelle Kennungen.
assert.throws(() => validateCloudProfileSnapshot(legacy));
assert.equal(isCurrentTheme("mint"), false);
assert.equal(sanitizeCloudPreferences(legacy.preferences).theme, "forest");
assert.equal(normalizeTheme("mint"), "forest");
for (const theme of themes) assert.equal(isCurrentTheme(theme.id), true);
for (const value of [undefined, null, {}, [], "unbekannt", "__proto__", "constructor"]) {
  assert.equal(normalizeTheme(value), defaultTheme);
  assert.equal(isCurrentTheme(value), false);
}
assert.throws(() => validateCloudProfileSnapshot({ ...legacy, preferences: { ...legacy.preferences, theme: "unbekannt" } }));

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, "../../src/color-themes.js"), "utf8"), context);
assert.equal(context.MischwerkColorThemes.themes.length, themes.length);
assert.equal(context.MischwerkColorThemes.getTheme("mint").id, "forest");
assert.equal(context.MischwerkColorThemes.getTheme("orange").name, "Dunkelorange");

console.log(JSON.stringify({ themes: themes.length, cloudRoundTrips: themes.length * 2, legacyMintBecomesForest: true, invalidThemesRejected: true, browserAndNodeSupported: true }, null, 2));
});
