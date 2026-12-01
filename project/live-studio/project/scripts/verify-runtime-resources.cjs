"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const manifest = require("../assets/ffmpeg-manifest.json");
const noticeFiles = [
  "THIRD-PARTY-NOTICES-WebRTC.txt",
  "THIRD-PARTY-NOTICES-NAudio.txt",
  "LICENSE-DotNet.txt",
  "THIRD-PARTY-NOTICES-DotNet.txt",
];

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
      path.join(__dirname, "../audio-engine", name),
    );
    if (!original.equals(await fs.readFile(path.join(resources, name))))
      throw new Error(
        `Der erforderliche Lizenzhinweis fehlt oder weicht ab: ${name}`,
      );
  }
  console.log(
    "Mitgeliefertes FFmpeg: EXE, alle DLLs und Lizenz bytegenau geprüft; native Lizenzhinweise vollständig.",
  );
}
module.exports = { verifyRuntimeResources };
