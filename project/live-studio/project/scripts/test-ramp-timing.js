"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
const work = path.join(root, "../../build/live-studio/test-work/ramp-timing");
fs.mkdirSync(work, { recursive: true });
const file = path.join(work, "silence-then-tone.mp3");
const ffmpeg = path.join(root, "../../build/live-studio/ffmpeg-runtime/ffmpeg.exe");
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  assert.equal(
    result.status,
    0,
    String(result.stderr) + (options.encoding ? String(result.stdout) : ""),
  );
  return result.stdout;
}
run(ffmpeg, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=1000:sample_rate=44100:duration=2",
  "-af",
  "adelay=2000:all=1",
  "-ac",
  "2",
  "-codec:a",
  "libmp3lame",
  "-b:a",
  "192k",
  "-y",
  file,
]);
const decoded = run(ffmpeg, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-i",
  file,
  "-f",
  "f32le",
  "-ac",
  "2",
  "-ar",
  "44100",
  "pipe:1",
]);
let marker = -1;
for (let index = 0; index < decoded.length / 4; index++)
  if (Math.abs(decoded.readFloatLE(index * 4)) > 0.01) {
    marker = index;
    break;
  }
assert.ok(marker >= 0);
const ffmpegOnsetMs = (marker * 1000) / 44100 / 2;
const output = run(
  "dotnet",
  [
    "run",
    "--project",
    path.join(
      root,
      "project/tests/audio-ducking/Mischwerk.AudioDucking.Tests.csproj",
    ),
    "--",
    "--ramp-timing",
    file,
  ],
  { encoding: "utf8" },
);
const native = JSON.parse(output.slice(output.indexOf("{")));
const differenceMs = native.onsetMs - ffmpegOnsetMs;
const reference = require("../contracts/ramp-clock-v1.json");
assert.ok(
  Math.abs(native.onsetMs - reference.editorCanonical16kOnsetMs) <
    reference.canonicalToleranceMs,
  "Die kanonische NAudio-Zeitbasis der Redaktion muss zur Studio-Dateiuhr passen.",
);
assert.ok(
  Math.abs(differenceMs) < 50,
  `Die Decoder-Zeitbasen unterscheiden sich um ${differenceMs} ms.`,
);
assert.ok(
  Math.abs(native.onsetAfterSeekMs - native.onsetMs) < 5,
  "Seek und sequenzielles Dekodieren müssen dieselbe absolute Marke ergeben.",
);
console.log(
  JSON.stringify(
    {
      ...native,
      ffmpegOnsetMs,
      differenceMs,
      syntheticOnly: true,
      noAudioDevice: true,
      originalFileTimeBeforeCueIn: true,
    },
    null,
    2,
  ),
);
