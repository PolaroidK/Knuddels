"use strict";
const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const { parseRamp } = require("./ramp-contract");

async function audioIdentity(filePath, cancelled = () => false) {
  const file = await fs.open(filePath, "r");
  try {
    const before = await file.stat();
    let start = 0,
      end = before.size;
    async function bytes(position, length) {
      const buffer = Buffer.alloc(length),
        result = await file.read(buffer, 0, length, position);
      if (result.bytesRead !== length)
        throw new Error("Die Audiodatei hat sich geändert.");
      return buffer;
    }
    if (end >= 10) {
      const head = await bytes(0, 10);
      if (head.toString("ascii", 0, 3) === "ID3") {
        if ([...head.subarray(6)].some((value) => value >= 128))
          throw new Error("Ungültiger ID3-Kopf.");
        start =
          10 +
          (head[6] << 21) +
          (head[7] << 14) +
          (head[8] << 7) +
          head[9] +
          (head[5] & 16 ? 10 : 0);
        if (start > end) throw new Error("Ungültige ID3-Grenze.");
      }
    }
    let removed;
    do {
      removed = false;
      if (
        end - start >= 128 &&
        (await bytes(end - 128, 3)).toString("ascii") === "TAG"
      ) {
        end -= 128;
        removed = true;
        if (
          end - start >= 227 &&
          (await bytes(end - 227, 4)).toString("ascii") === "TAG+"
        )
          end -= 227;
      }
      if (end - start >= 32) {
        const footer = await bytes(end - 32, 32);
        if (footer.toString("ascii", 0, 8) === "APETAGEX") {
          const size = footer.readUInt32LE(12),
            total = size + (footer.readUInt32LE(20) & 0x80000000 ? 32 : 0);
          if (size < 32 || total > end - start)
            throw new Error("Ungültige APE-Grenze.");
          end -= total;
          removed = true;
        }
      }
    } while (removed);
    const hash = createHash("sha256"),
      buffer = Buffer.alloc(128 * 1024);
    for (let position = start; position < end; ) {
      if (cancelled()) throw new Error("Die Ramp-Prüfung wurde abgebrochen.");
      const length = Math.min(buffer.length, end - position),
        result = await file.read(buffer, 0, length, position);
      if (result.bytesRead !== length)
        throw new Error("Die Audiodatei hat sich geändert.");
      hash.update(buffer.subarray(0, length));
      position += length;
    }
    const after = await file.stat();
    if (
      after.size !== before.size ||
      after.mtimeMs !== before.mtimeMs ||
      after.ctimeMs !== before.ctimeMs
    )
      throw new Error(
        "Die Audiodatei hat sich während der Ramp-Prüfung geändert.",
      );
    return hash.digest("hex");
  } finally {
    await file.close();
  }
}

async function readRampMetadata(filePath, native, cancelled) {
  const tags = Object.entries(native || {})
    .filter(([format]) => /^ID3v2\./.test(format))
    .flatMap(([, values]) =>
      values.filter((tag) => tag.id === "TXXX:MISCHWERK_RAMP"),
    );
  if (!tags.length) return { ramp: null, rampIssue: null };
  if (tags.length !== 1) return { ramp: null, rampIssue: "conflict" };
  try {
    const ramp = parseRamp(tags[0].value);
    if ((await audioIdentity(filePath, cancelled)) !== ramp.audioSha256)
      return { ramp: null, rampIssue: "audio-changed" };
    return { ramp, rampIssue: null };
  } catch {
    return { ramp: null, rampIssue: "invalid" };
  }
}
module.exports = { audioIdentity, readRampMetadata };
