// Einstieg der Codebase knuddels-relay: verdrahtet die Fachmodule und
// exportiert die Functions mit ihren Laufzeitoptionen. Keine Fachlogik hier.
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { FieldValue, Timestamp, getFirestore } = require("firebase-admin/firestore");
const { defineSecret } = require("firebase-functions/params");
const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const logger = require("firebase-functions/logger");
const { createDjKnuddelsLinks } = require("./dj-knuddels-links");
const { createPermissions } = require("./permissions.generated");
const { createStudioAccess } = require('./studio-access');
const { createBroadcast } = require('./studio-broadcast');
const { createQueue } = require('./studio-queue');
const { createRelayV2 } = require('./studio-relay-v2');
const { createMigration } = require('./studio-migration');
const { createKnuddelsCommandResults } = require("./knuddels-command-results");
const { createKnuddelsStateV1 } = require("./knuddels-state-v1");
const { createKnuddelsStateHttp } = require("./knuddels-state-http");
const { createLiveStudioOutbox } = require("./live-studio-outbox");
const { createStudioHttp } = require("./studio-http");

initializeApp();

const REGION = "europe-west3";
const knuddelsSyncSecret = defineSecret("KNUDDELS_SYNC_SECRET");
const db = getFirestore();
const auth = getAuth();
const permissions = createPermissions({ db });
const studioWishLinks = createDjKnuddelsLinks({ db, Timestamp, auth });
const studioAccess = createStudioAccess({ db, auth, permissions });
const studioBroadcast = createBroadcast({ db, Timestamp, access: studioAccess });
const studioQueue = createQueue({ db, Timestamp, access: studioAccess });
const studioMigration = createMigration({ db, Timestamp, queue: studioQueue });
const relayV2 = createRelayV2({ db, Timestamp, auth, permissions, queue: studioQueue, migration: studioMigration });
const studioHttp = createStudioHttp({ auth, logger, permissions, broadcast: studioBroadcast, queue: studioQueue,
  wishLinks: studioWishLinks });
const commandResults = createKnuddelsCommandResults({ db, Timestamp });
const stateV1 = createKnuddelsStateV1({ db, Timestamp, FieldValue, logger, commandResults });
const liveStudioOutbox = createLiveStudioOutbox({ db, Timestamp });

exports.studioBroadcastAction = onRequest(
  { region: REGION, cors: false, maxInstances: 3, concurrency: 8, timeoutSeconds: 30 },
  studioHttp.broadcastAction);

exports.studioWishAction = onRequest(
  { region: REGION, cors: false, maxInstances: 3, concurrency: 8, timeoutSeconds: 15 },
  studioHttp.wishAction);

exports.publishKnuddelsState = onRequest(
  { region: REGION, secrets: [knuddelsSyncSecret], maxInstances: 2, concurrency: 8, timeoutSeconds: 15, memory: "256MiB" },
  createKnuddelsStateHttp({ secret: () => knuddelsSyncSecret.value(), logger, relayV2, stateV1 }));

exports.forwardLiveStudioWishes = onDocumentCreated(
  { document: "liveStudioWishOutbox/{eventId}", region: REGION, retry: true, maxInstances: 2, concurrency: 1,
    timeoutSeconds: 30, memory: "256MiB" },
  liveStudioOutbox.forward);
