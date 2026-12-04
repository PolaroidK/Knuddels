"use strict";
const { createHash } = require("node:crypto");
const { fail } = require("./shared-music-contract");
const { tagHashHeader } = require("./shared-mp3-tags");

// Dieselben Bytegrenzen wie SharedMp3Protocol.Bounds der Musikredaktion (fester V1-Vertrag
// mp3-audiobounds-sha256-v1), ohne Audio zu dekodieren. Mp3Frames.AudioBounds ist dafür nicht maßgeblich.
async function mp3Bounds({ size, read }) {
  let start = 0, end = size;
  if (!Number.isSafeInteger(size) || size <= 0 || size > 5368709120) throw fail(400, "invalid_music", "Ungültige Audiodateigröße.");
  if (size >= 10) {
    const head = await read(0, 10);
    if (head.subarray(0, 3).toString("ascii") === "ID3") {
      if ([...head.subarray(6, 10)].some(value => value >= 128)) throw fail(400, "invalid_music", "Ungültiger ID3-Kopf.");
      start = 10 + (head[6] << 21) + (head[7] << 14) + (head[8] << 7) + head[9] + (head[5] & 16 ? 10 : 0);
      if (start > size) throw fail(400, "invalid_music", "Ungültige ID3-Grenze.");
    }
  }
  let removed;
  do {
    removed = false;
    if (end - start >= 128 && (await read(end - 128, 3)).toString("ascii") === "TAG") {
      end -= 128; removed = true;
      if (end - start >= 227 && (await read(end - 227, 4)).toString("ascii") === "TAG+") end -= 227;
    }
    if (end - start >= 32) {
      const footer = await read(end - 32, 32);
      if (footer.subarray(0, 8).toString("ascii") === "APETAGEX") {
        const length = footer.readUInt32LE(12), total = length + (footer.readUInt32LE(20) & 0x80000000 ? 32 : 0);
        if (length < 32 || total > end - start) throw fail(400, "invalid_music", "Ungültige APE-Grenze.");
        end -= total; removed = true;
      }
    }
  } while (removed);
  if (end <= start) throw fail(400, "invalid_music", "Die Datei enthält keine Audiodaten.");
  return { start, end };
}
async function appendRange(hash, stream, start, count) {
  if (!count) return;
  let length = 0;
  for await (const bytes of stream(start, count)) { hash.update(bytes); length += bytes.length; }
  if (length !== count) throw fail(409, "audio_unavailable", "Die Audiodatei wurde nicht vollständig gelesen.");
}
async function mp3AudioHash(source) {
  const { start, end } = await mp3Bounds(source);
  const hash = createHash("sha256");
  await appendRange(hash, source.stream, start, end - start);
  return hash.digest("hex");
}
async function mp3TagHash(source) {
  const { start, end } = await mp3Bounds(source);
  const hash = createHash('sha256').update(tagHashHeader(start, source.size - end));
  await appendRange(hash, source.stream, 0, start); await appendRange(hash, source.stream, end, source.size - end);
  return hash.digest('hex');
}
function objectSourceReader(bucket) {
  return async entry => {
    if (!/\.mp3$/i.test(entry.downloadFileName)) throw fail(400, "invalid_ramp", "Die Ramp-Aufnahmebindung benötigt eine MP3-Datei.");
    const [metadata] = await bucket.file(entry.downloadObject).getMetadata();
    if (Number(metadata.size) !== entry.downloadSize || metadata.metadata?.sha256 !== entry.downloadSha256)
      throw fail(409, "audio_unavailable", "Die Audiodatei passt nicht zur Katalogfassung.");
    const file = bucket.file(entry.downloadObject, { generation: metadata.generation });
    const stream = (start, length) => file.createReadStream({ start, end: start + length - 1, validation: false });
    const read = async (start, length) => {
      const parts = []; for await (const bytes of stream(start, length)) parts.push(bytes);
      const result = Buffer.concat(parts);
      if (result.length !== length) throw fail(409, "audio_unavailable", "Die Audiodatei ist unvollständig.");
      return result;
    };
    return { size: Number(metadata.size), read, stream };
  };
}
const audioIdentityReader = bucket => async entry => mp3AudioHash(await objectSourceReader(bucket)(entry));
const tagIdentityReader = bucket => async entry => mp3TagHash(await objectSourceReader(bucket)(entry));
module.exports = { mp3AudioHash, mp3TagHash, audioIdentityReader, tagIdentityReader };
