const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { Readable } = require('node:stream');
const { mp3AudioHash, mp3TagHash, audioIdentityReader } = require('../../../shared-audio-identity');
const { tagHullsHash, validTagHulls } = require('../../../shared-mp3-tags');
const audio = Buffer.from('Synthetische MPEG-Nutzdaten einschließlich Randbytes');
const expected = createHash('sha256').update(audio).digest('hex');
const source = bytes => ({ size: bytes.length, read: async (start, count) => bytes.subarray(start, start + count), stream: (start, count) => Readable.from([bytes.subarray(start, start + count)]) });
function id3(size, footer = false) {
  const head = Buffer.alloc(10); head.write('ID3'); head[3] = 4; head[5] = footer ? 16 : 0;
  for (let index = 9; index >= 6; index--) { head[index] = size & 127; size >>>= 7; }
  return head;
}
test('MP3-Aufnahmehash erhält Nutzdaten und entfernt kleine/große ID3-Hüllen sowie wiederholte APE-/ID3v1-Tags', async () => {
  const tag = Buffer.alloc(128); tag.write('TAG'); const extended = Buffer.alloc(227); extended.write('TAG+');
  const ape = Buffer.alloc(64); ape.write('APETAGEX', 32); ape.writeUInt32LE(64, 44);
  for (const bytes of [audio, Buffer.concat([id3(3), Buffer.alloc(3), audio, tag]),
    Buffer.concat([id3(70000, true), Buffer.alloc(70010), audio, extended, tag, ape, tag])])
    assert.equal(await mp3AudioHash(source(bytes)), expected);
});
test('Beschädigte und leere Audiogrenzen werden ohne Hashbestätigung abgewiesen', async () => {
  const invalid = id3(1); invalid[9] = 255;
  const ape = Buffer.alloc(32); ape.write('APETAGEX'); ape.writeUInt32LE(100000, 12);
  for (const bytes of [Buffer.alloc(0), invalid, id3(1000), Buffer.concat([audio, ape]), id3(0)])
    await assert.rejects(mp3AudioHash(source(bytes)), error => error.code === 'invalid_music');
});
test('Storage-Leser bindet an eine unveränderliche Objektgeneration und liest nur die konkreten Audiobytes', async () => {
  const bytes = Buffer.concat([id3(70000), Buffer.alloc(70000), audio]), entry = { downloadFileName: 'Test.mp3', downloadObject: 'musikredaktion_downloads/test/hash', downloadSha256: 'a'.repeat(64), downloadSize: bytes.length };
  const bucket = { file(name, options) { assert.equal(name, entry.downloadObject); return {
    getMetadata: async () => [{ size: String(bytes.length), generation: '123', metadata: { sha256: entry.downloadSha256 } }],
    createReadStream(range) { assert.equal(options.generation, '123'); return Readable.from([bytes.subarray(range.start, range.end + 1)]); },
  }; } };
  assert.equal(await audioIdentityReader(bucket)(entry), expected);
});
test('Taghüllenhash bindet Prefix und Suffix einschließlich ihrer getrennten Längen', async () => {
  const prefix = Buffer.concat([id3(70000), Buffer.alloc(70000)]), suffix = Buffer.alloc(128); suffix.write('TAG');
  const bytes = Buffer.concat([prefix, audio, suffix]);
  assert.equal(await mp3TagHash(source(bytes)), tagHullsHash(prefix, suffix));
  assert.equal(validTagHulls(prefix, suffix), true);
  assert.notEqual(tagHullsHash(Buffer.from('a'), Buffer.from('bc')), tagHullsHash(Buffer.from('ab'), Buffer.from('c')));
  assert.equal(validTagHulls(Buffer.from('MPEG'), Buffer.alloc(0)), false);
});
