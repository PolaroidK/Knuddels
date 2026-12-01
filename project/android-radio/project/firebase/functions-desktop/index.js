"use strict";

const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { logger } = require("firebase-functions");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { createPermissions } = require("./permissions.generated");
const { createAccountPermissions } = require("./account-permissions");
const { accountAdminHttp } = require("./account-admin");
const { createSharedMusic } = require("./shared-music");
const { sharedMusicHttp } = require("./shared-music-http");
const { fail } = require("./shared-music-contract");
const { audioIdentityReader, tagIdentityReader } = require("./shared-audio-identity");
const { createFingerprintLookup } = require("./fingerprint-lookup");
const { fingerprintHttp } = require("./fingerprint-http");
const { fingerprintEmulation } = require("./fingerprint-emulation");

initializeApp();

const database = getFirestore();
const permissions = createPermissions({ db: database });
const accountPermissions = createAccountPermissions({ db: database, auth: getAuth(), Timestamp });
const musicBucket = () => getStorage().bucket("radio-mischwerk.firebasestorage.app");
const sharedMusic = createSharedMusic({ db: database, Timestamp, resolveAudioIdentity: entry => audioIdentityReader(musicBucket())(entry),
  resolveTagIdentity: entry => tagIdentityReader(musicBucket())(entry), verifyDownload: async entry => {
  let metadata;
  try { [metadata] = await musicBucket().file(entry.downloadObject).getMetadata(); }
  catch { throw fail(409, "audio_unavailable", "Die gemeinsame Audiodatei ist noch nicht verfügbar."); }
  if (Number(metadata.size) !== entry.downloadSize || metadata.metadata?.sha256 !== entry.downloadSha256
    || !/^(audio\/.*|application\/octet-stream)$/.test(metadata.contentType || ""))
    throw fail(409, "audio_unavailable", "Die gemeinsame Audiodatei passt nicht zur Musikfassung.");
} });
exports.syncSharedMusic = sharedMusicHttp({ onRequest, auth: getAuth(), service: sharedMusic, logger });
const acoustidKey = defineSecret("ACOUSTID_APPLICATION_KEY");
const fingerprintLookup = createFingerprintLookup({ db: database, Timestamp, getKey: () => acoustidKey.value(), ...fingerprintEmulation() });
exports.lookupMusicFingerprint = fingerprintHttp({ onRequest, auth: getAuth(), service: fingerprintLookup, secret: acoustidKey, logger });

const accountAdmin = accountAdminHttp({ onRequest, auth: getAuth(), db: database, permissions, accountPermissions, logger });
exports.manageAccountPermissions = accountAdmin.manageAccountPermissions;
exports.createMusikredaktionAccount = accountAdmin.createMusikredaktionAccount;
exports.listDjAccounts = accountAdmin.listDjAccounts;
