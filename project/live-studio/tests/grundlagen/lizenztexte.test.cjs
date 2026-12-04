"use strict";
// Gleichheitsprüfung der Lizenztexte von Electron und den npm-Laufzeitabhängigkeiten: licenses/ und die Tabelle in
// THIRD_PARTY_NOTICES.md entsprechen den installierten Paketen (npm ci, Electron-Binary) und dem gesperrten
// produktiven Abhängigkeitsbaum. Abweichungen behebt: node tools/update-licenses.mjs
// Den Vergleich mit dem gebauten Programmpaket führt tools/verify-runtime-resources.cjs beim Packen und im Pakettest aus.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.resolve(__dirname, "../..");
const licensesDir = path.join(root, "licenses");

test("licenses/ enthält genau die unveränderten Lizenztexte von Electron und allen npm-Laufzeitabhängigkeiten", async () => {
  const { collectComponents, normalize, noticeTable, NATIVE_TEXTS } = await import(pathToFileURL(path.join(root, "tools", "update-licenses.mjs")).href);
  const components = collectComponents(root);
  const texts = components.flatMap((component) => component.texts);
  const managed = fs.readdirSync(licensesDir).filter((file) => !NATIVE_TEXTS.includes(file)).sort();
  assert.deepEqual(managed, texts.map((text) => text.target).sort(), "licenses/ weicht von den ausgelieferten Bestandteilen ab.");
  for (const text of texts) {
    assert.equal(normalize(fs.readFileSync(path.join(licensesDir, text.target), "utf8")), normalize(fs.readFileSync(text.source, "utf8")),
      "Lizenztext weicht von der Paketquelle ab: licenses/" + text.target);
  }
  const notices = normalize(fs.readFileSync(path.join(root, "THIRD_PARTY_NOTICES.md"), "utf8"));
  assert.ok(notices.includes(noticeTable(components)), "Die Lizenztabelle in THIRD_PARTY_NOTICES.md ist nicht aktuell.");
});
