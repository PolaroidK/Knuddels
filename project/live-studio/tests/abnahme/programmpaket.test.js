"use strict";
// Stufe 4: Das tatsächlich gebaute Programmpaket (MSI-Bau des WiX-Projekts) startet mit den echten Bibliotheks- und
// Audio-Handlern. Ohne Paket bricht der Test mit Hinweis ab; LIVE_STUDIO_PAKET wählt ein anderes entpacktes Paket.
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { build, node } = require("../hilfen/voraussetzungen.cjs");

test("Das gebaute Programmpaket startet, spielt, sendet synthetisch und liefert seine Laufzeitressourcen vollständig", () => {
  const paket = path.resolve(process.env.LIVE_STUDIO_PAKET || path.join(build, "obj/MischWerkLiveStudio.Installer/electron/win-unpacked"));
  if (!fs.existsSync(path.join(paket, "MischWerk Live Studio.exe"))) throw new Error(`Das Programmpaket fehlt unter ${paket}; zuerst die MSI bauen (dotnet build installer/MischWerkLiveStudio.Installer.wixproj -c Release).`);
  node("programmpaket.cjs", [paket], "Der Pakettest");
});
