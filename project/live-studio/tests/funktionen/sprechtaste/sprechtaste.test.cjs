"use strict";
const test = require("node:test");

test("Sprechtasten mit Umlauten, Sonderzeichen und Kombinationen werden gelesen, angezeigt und gespeichert", () => {
const assert = require("node:assert/strict");
const { isValidHotkey, hotkeyFromEvent, formatHotkey } = require("../../../src/microphone-hotkey");
const { createCloudProfileSnapshot, validateCloudProfileSnapshot } = require("../../../src/cloud-profile-data");
const cases = require("../../hilfen/microphone-hotkeys.json");
for (const event of cases) assert.equal(hotkeyFromEvent(event), event.hotkey, event.code);
for (const key of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
  assert.equal(hotkeyFromEvent({ key, keyCode: key.charCodeAt(0) }), key);
  cases.push({ hotkey: key });
}
for (const hotkey of [...cases.map(event => event.hotkey), "Ctrl+A", "Alt+Shift+VK_BA", "Win+F24", "Ctrl+VK_A4"]) {
  assert.equal(isValidHotkey(hotkey), true, hotkey);
  const snapshot = createCloudProfileSnapshot("Test", { microphone: { hotkey } }, {}, []);
  assert.equal(validateCloudProfileSnapshot(snapshot).microphone.hotkey, hotkey, "Sichern und Wiederherstellen erhält die Sprechtaste");
}
for (const hotkey of ["VK_00", "VK_FF", "VK_0G", "Ctrl+Ctrl+A", "F25", "VK_ABC", "Ctrl+", "+A", "a", null]) {
  assert.equal(isValidHotkey(hotkey), false, String(hotkey));
  const snapshot = createCloudProfileSnapshot("Test", {}, {}, []);
  snapshot.microphone.hotkey = hotkey;
  assert.throws(() => validateCloudProfileSnapshot(snapshot));
}
assert.equal(formatHotkey("Ctrl+VK_BB"), "Strg + +");
assert.equal(formatHotkey("VK_DE"), "Ä");
assert.equal(hotkeyFromEvent({keyCode: 222, ctrlKey: true}), "Ctrl+VK_DE");
assert.equal(hotkeyFromEvent({keyCode: 0}), "");
console.log("Sprechtasten: Umlaute, Sonderzeichen, A–Z, Ziffern, Zusatztasten, Kombinationen und Profilrundlauf bestanden.");
});
