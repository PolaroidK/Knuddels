"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const asar = require("@electron/asar");
const manifest = require("../assets/ffmpeg-manifest.json");
// Lizenzhinweise im Paket stammen allein aus licenses/ und müssen gleich mitgeliefert sein.
const areaRoot = path.join(__dirname, "..");
const licenses = path.join(areaRoot, "licenses");
const noticeFiles = [
  "THIRD-PARTY-NOTICES-WebRTC.txt",
  "THIRD-PARTY-NOTICES-NAudio.txt",
  "LICENSE-DotNet.txt",
  "THIRD-PARTY-NOTICES-DotNet.txt",
];

// Electron- und npm-Lizenztexte (tools/update-licenses.mjs): Die Kopien unter licenses/ gleichen dem, was
// electron-builder packt – Electron im Programmordner, npm-Pakete in resources/app.asar –, und die Texte außer
// denen von Electron liegen zusätzlich unverändert unter resources/licenses/. Zeilenenden zählen nicht, weil Git
// die Kopien mit LF ablegt.
async function verifyPackagedLicenses(resources) {
  const { collectComponents, normalize } = await import(pathToFileURL(path.join(__dirname, "update-licenses.mjs")).href);
  const appRoot = path.dirname(resources);
  const archive = path.join(resources, "app.asar");
  const read = (file) => fs.readFile(file, "utf8").then(normalize, () => null);
  for (const text of collectComponents(areaRoot).flatMap((component) => component.texts)) {
    const copy = normalize(await fs.readFile(path.join(licenses, text.target), "utf8"));
    const packaged = [];
    if (text.packaged) packaged.push([text.packaged, await read(path.join(appRoot, text.packaged))]);
    else packaged.push([`resources/licenses/${text.target}`, await read(path.join(resources, "licenses", text.target))]);
    if (text.archived) {
      let archived = null;
      try { archived = normalize(asar.extractFile(archive, text.archived.split("/").join(path.sep)).toString("utf8")); } catch {}
      packaged.push([`resources/app.asar/${text.archived}`, archived]);
    }
    for (const [location, content] of packaged) {
      if (content !== copy)
        throw new Error(`Der Lizenztext ${location} fehlt im Programmpaket oder weicht von licenses/${text.target} ab.`);
    }
  }
  for (const name of [...noticeFiles, "ffmpeg-LICENSE.txt"]) {
    const original = await fs.readFile(path.join(licenses, name));
    if (!original.equals(await fs.readFile(path.join(resources, "licenses", name)).catch(() => Buffer.alloc(0))))
      throw new Error(`Der Lizenztext resources/licenses/${name} fehlt im Programmpaket oder weicht ab.`);
  }
}

async function verifyRuntimeResources(resources) {
  for (const [name, expected] of Object.entries(manifest.files)) {
    const file = await fs.readFile(
      path.join(resources, "audio-engine/ffmpeg", name),
    );
    if (createHash("sha256").update(file).digest("hex") !== expected.sha256)
      throw new Error(
        `Die mitgelieferte FFmpeg-Komponente ist unvollständig oder verändert: ${name}`,
      );
  }
  for (const name of noticeFiles) {
    const original = await fs.readFile(
      path.join(licenses, name),
    );
    if (!original.equals(await fs.readFile(path.join(resources, name))))
      throw new Error(
        `Der erforderliche Lizenzhinweis fehlt oder weicht ab: ${name}`,
      );
  }
  // Die FFmpeg-Lizenz kommt aus dem geprüften Archiv; licenses/ffmpeg-LICENSE.txt muss ihr gleichen.
  const ffmpegLicense = await fs.readFile(
    path.join(resources, "audio-engine/ffmpeg/LICENSE.txt"),
  );
  if (!ffmpegLicense.equals(await fs.readFile(path.join(licenses, "ffmpeg-LICENSE.txt"))))
    throw new Error(
      "licenses/ffmpeg-LICENSE.txt entspricht nicht der Lizenz des festgelegten FFmpeg-Builds.",
    );
  await verifyPackagedLicenses(resources);
  console.log(
    "Mitgeliefertes FFmpeg: EXE, alle DLLs und Lizenz bytegenau geprüft; Lizenztexte von Electron, npm-Paketen und nativen Bestandteilen vollständig.",
  );
}
module.exports = { verifyRuntimeResources };
