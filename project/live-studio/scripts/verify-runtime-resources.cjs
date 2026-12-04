"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const manifest = require("../assets/ffmpeg-manifest.json");
// Lizenzhinweise im Paket stammen allein aus licenses/ und müssen bytegleich mitgeliefert sein.
const licenses = path.join(__dirname, "../licenses");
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
  console.log(
    "Mitgeliefertes FFmpeg: EXE, alle DLLs und Lizenz bytegenau geprüft; native Lizenzhinweise vollständig.",
  );
}
module.exports = { verifyRuntimeResources };
