"use strict";
const { createHash } = require("node:crypto");
function validTagHulls(prefix, suffix) {
  if (prefix.length) {
    if (prefix.length < 10 || prefix.subarray(0, 3).toString('ascii') !== 'ID3' || [...prefix.subarray(6, 10)].some(value => value >= 128)) return false;
    const length = 10 + (prefix[6] << 21) + (prefix[7] << 14) + (prefix[8] << 7) + prefix[9] + (prefix[5] & 16 ? 10 : 0);
    if (length !== prefix.length) return false;
  }
  let end = suffix.length, removed;
  do {
    removed = false;
    if (end >= 128 && suffix.subarray(end - 128, end - 125).toString('ascii') === 'TAG') {
      end -= 128; removed = true;
      if (end >= 227 && suffix.subarray(end - 227, end - 223).toString('ascii') === 'TAG+') end -= 227;
    }
    if (end >= 32 && suffix.subarray(end - 32, end - 24).toString('ascii') === 'APETAGEX') {
      const length = suffix.readUInt32LE(end - 20), total = length + (suffix.readUInt32LE(end - 12) & 0x80000000 ? 32 : 0);
      if (length < 32 || total > end) return false;
      end -= total; removed = true;
    }
  } while (removed);
  return end === 0;
}
function tagHashHeader(prefixLength, suffixLength) {
  const header = Buffer.alloc(16); header.writeBigUInt64BE(BigInt(prefixLength), 0); header.writeBigUInt64BE(BigInt(suffixLength), 8); return header;
}
function tagHullsHash(prefix, suffix) { return createHash('sha256').update(tagHashHeader(prefix.length, suffix.length)).update(prefix).update(suffix).digest('hex'); }
module.exports = { validTagHulls, tagHashHeader, tagHullsHash };
