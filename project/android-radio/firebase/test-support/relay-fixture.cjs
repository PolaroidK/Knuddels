const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const NOW = 1793996865399;
const KEY = "test-key-not-a-secret";

function loadHandlers(db, firestore, clock, logs = [], options = {}) {
  // Der echte Admin-SDK verlangt ein Promise aus seiner Realm. VM-Callbacks
  // deshalb assimilieren; Fachlogik und reale Transaktion bleiben unverändert.
  const handlerDb = new Proxy(db, { get(target, key) {
    if (key === 'runTransaction') return operation => target.runTransaction(tx => Promise.resolve(operation(tx)));
    const value = target[key]; return typeof value === 'function' ? value.bind(target) : value;
  } });
  class HttpsError extends Error {
    constructor(code, message, details) { super(message); this.code = code; this.details = details; }
  }
  const imports = {
    "node:crypto": crypto,
    "firebase-admin/app": { initializeApp() {} },
    "firebase-admin/auth": { getAuth: () => options.auth ?? ({ async getUser(uid) {
      if (options.missingAuthUsers?.includes(uid)) throw new Error('Prüfkonto fehlt');
      return { uid, disabled: options.disabledAuthUsers?.includes(uid) === true };
    }, async verifyIdToken(token) {
      if (token !== 'studio-test-token') throw new Error('Ungültige Prüfanmeldung'); return { uid: 'studio-dj' };
    } }) },
    "firebase-admin/firestore": { ...firestore, getFirestore: () => handlerDb },
    "firebase-admin/storage": { getStorage: () => options.storage, getDownloadURL: options.downloadURL },
    "./team-profiles": require("../functions/team-profiles"),
    "./page-content": require("../functions/page-content"),
    "./schedule-store": require("../functions/schedule-store"),
    "./permissions": require("../functions/permissions"),
    "./permissions.generated": require("../functions/permissions"),
    './schedule-projection': require('../functions-read/schedule-projection'),
    './content-contract.generated': require('../functions/content-contract'),
    './studio-queue': { createQueue: deps => require('../functions/studio-queue').createQueue({ ...deps, now: () => clock.now }) },
    './studio-access': require('../functions/studio-access'),
    './studio-roster': require('../functions/studio-roster'),
    './studio-migration': { createMigration: deps => require('../functions/studio-migration').createMigration({ ...deps, now: () => clock.now }) },
    './studio-broadcast': { createBroadcast: deps => require('../functions/studio-broadcast').createBroadcast({ ...deps, now: () => clock.now }) },
    './studio-relay-v2': { createRelayV2: deps => require('../functions-publish/studio-relay-v2').createRelayV2({ ...deps, now: () => clock.now }) },
    "./command-status": require("../functions/command-status"),
    "./listener-account-cleanup": require("../functions/listener-account-cleanup"),
    "./song-ratings": require("../functions/song-ratings"),
    "./editorial-identity": require("../functions/editorial-identity"),
    "./editorial-drafts": require("../functions/editorial-drafts"),
    "./page-review": require("../functions/page-review"),
    "./schedule-review": require("../functions/schedule-review"),
    "./team-review": require("../functions/team-review"),
    "firebase-functions/v2/scheduler": { onSchedule: (options, handler) => { handler.triggerOptions = options; return handler; } },
    "firebase-functions/params": {
      defineSecret: (name) => { assert.equal(name, "KNUDDELS_SYNC_SECRET"); return { value: () => options.key ?? KEY }; },
      defineString: (name) => ({ value: () => options.params?.[name] ?? "" }),
    },
    "firebase-functions/v2/firestore": {
      onDocumentCreated: (triggerOptions, handler) => {
        handler.triggerOptions = triggerOptions;
        return handler;
      },
    },
    "firebase-functions/v2/https": {
      HttpsError, onRequest: (triggerOptions, handler) => { handler.triggerOptions = triggerOptions; return handler; },
      onCall: (options, handler) => { assert.equal(options.enforceAppCheck, true); assert.equal(options.secrets, undefined); return handler; },
    },
    "firebase-functions/logger": { warn: (message, diagnostics) => logs.push({ message, diagnostics }) },
    "./request-auth": require("../functions-publish/request-auth"),
    "./live-studio-wishes": { ...require("../functions-publish/live-studio-wishes"), async applyEvent(...args) {
      if (options.failWishProjection) throw new Error('Isolierter Projektionsfehler');
      return require("../functions-publish/live-studio-wishes").applyEvent(...args);
    } },
    "./studio-wish-control": require("../functions-publish/studio-wish-control"),
    "./dj-knuddels-links": require("../functions-publish/dj-knuddels-links"),
  };
  // Eigene Fachmodule einer Codebase laufen in derselben Prüfumgebung (Uhr,
  // Logger, Firestore-Ersatz) wie ihr Einstieg; ausdrückliche Ersatzimporte haben Vorrang.
  const siblings = new Map();
  function resolve(relative, name) {
    if (imports[name]) return imports[name];
    const sibling = name.startsWith("./") ? path.posix.join(path.posix.dirname(relative), name.slice(2) + ".js") : null;
    assert.ok(sibling && fs.existsSync(path.join(__dirname, "..", sibling)), "Unerwarteter Import: " + name);
    if (!siblings.has(sibling)) siblings.set(sibling, load(sibling));
    return siblings.get(sibling);
  }
  function load(relative) {
    const exported = {};
    const module = { exports: exported };
    let source = fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
    vm.runInNewContext(source, {
      exports: exported, module,
      require: (name) => resolve(relative, name),
      Date: class extends Date { static now() { return clock.now; } },
      URL,
      process: { env: {} },
      console: { warn: message => logs.push({ message }) },
      AbortSignal,
      Buffer,
      fetch: options.fetch ?? (async () => { throw new Error("Unbeabsichtigter Netzwerkzugriff im Test"); }),
    }, { filename: relative });
    return module.exports;
  }
  imports["./pending-wishes"] = load("functions-publish/pending-wishes.js");
  // Zeitabhängige Fachmodule der Codebase default laufen ebenfalls mit der Prüfuhr.
  imports["./wish-submission"] = load("functions/wish-submission.js");
  imports["./moderator-commands"] = load("functions/moderator-commands.js");
  imports["./editor-access"] = require("../functions/editor-access");
  imports["./schedule-changes"] = require("../functions/schedule-changes");
  imports["./appearance-settings"] = require("../functions/appearance-settings");
  const handlers = { ...load("functions/index.js"), ...load("functions-publish/index.js"), ...load('functions-read/index.js') };
  return {
    handlers,
    async call(req) {
      const response = {
        statusCode: null, body: null, headers: {},
        set(name, value) { this.headers[name] = value; return this; },
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = JSON.parse(JSON.stringify(body)); return this; },
      };
      await handlers.publishKnuddelsState(req, response);
      return response;
    },
    submit(uid, submissionId = "wish_1", text = "Interpret – Titel", displayName = null, origin) {
      return handlers.submitWish({ auth: uid ? { uid } : null, data: { submissionId, text, displayName, ...(origin !== undefined ? { origin } : {}) } });
    },
  };
}

function fixture(initial = [], retryWithTimestamp = null, options = {}) {
  const clock = { now: NOW };
  class Timestamp {
    constructor(ms) { this.ms = ms; }
    static now() { return new Timestamp(clock.now); }
    static fromMillis(ms) { return new Timestamp(ms); }
    toMillis() { return this.ms; }
  }
  const deletion = Symbol("delete-field");
  const docs = new Map(initial);
  const { empty } = require('../functions/permissions');
  function grant(uid, values) {
    if (!docs.has('accountPermissions/' + uid)) docs.set('accountPermissions/' + uid,
      { version: 1, enabled: true, revision: 1, ownerProtected: uid === 'test-admin' || values.musicManage === true, permissions: { ...empty(), ...values } });
  }
  docs.set('permissionManagement/config', {version:1,ownerUid:'test-admin'});
  grant('test-admin', { scheduleEdit: true, homepageEdit: true, teamProfilesEdit: true, chartsManage: true });
  grant('test-scheduleEditor', { scheduleEdit: true });
  grant('studio-dj', { djBroadcast: true });
  const writes = [], logs = [];
  let transactions = 0, reads = 0, attempts = 0, queries = 0;
  const ref = (location) => ({ path: location, id: location.split("/").at(-1), collection: (name) => collection(location + "/" + name),
    async get() { return snapshot(ref(location)); },
    async set(data, options = {}) {
      const value = options.merge ? { ...docs.get(location), ...data } : { ...data };
      docs.set(location, value); writes.push({ path: location, data, options });
    },
    async update(data) {
      const value = { ...docs.get(location), ...data };
      docs.set(location, value); writes.push({ path: location, data, options: { update: true } });
    } });
  const snapshot = (reference) => ({ ref: reference, id: reference.id, exists: docs.has(reference.path), data: () => docs.get(reference.path) });
  const collection = (location) => ({
    doc: (id) => ref(location + "/" + id),
    where(field, operator, value) {
      assert.equal(operator, "==");
      return query(location, [{ field, value }]);
    },
    orderBy(field, direction) {
      assert.equal(direction, "asc");
      return query(location, [], { field });
    },
  });
  function query(location, filters = [], order = null, cursor = null) {
    return {
      where(field, operator, value) {
        assert.equal(operator, "==");
        return query(location, [...filters, { field, value }], order, cursor);
      },
      orderBy(field, direction) {
        assert.equal(direction, "asc");
        return query(location, filters, { field }, cursor);
      },
      startAfter(value) { return query(location, filters, order, value); },
      limit(count) {
        return { async get() {
          if (location === "pendingWishes") queries++;
          const matches = [...docs.keys()].filter((key) => key.startsWith(location + "/") &&
            !key.slice(location.length + 1).includes("/") && filters.every(({ field, value }) => docs.get(key)[field] === value));
          if (order?.field === '__name__') matches.sort();
          else if (order) matches.sort((a, b) => docs.get(a)[order.field].toMillis() - docs.get(b)[order.field].toMillis() || a.localeCompare(b));
          const selected = matches.filter(key=>!cursor || key.split('/').at(-1)>cursor).slice(0, count).map((key) => snapshot(ref(key)));
          return { empty: !selected.length, docs: selected };
        } };
      },
    };
  }
  let retry = retryWithTimestamp;
  const db = {
    doc: ref, collection,
    async runTransaction(operation) {
      transactions++;
      for (;;) {
        attempts++;
        const pending = [];
        const transaction = {
          async get(reference) {
            reads++;
            assert.equal(pending.length, 0, "Alle Reads müssen vor den Writes liegen");
            return snapshot(reference);
          },
          async getAll(...references) {
            assert.equal(pending.length, 0, "Alle Reads müssen vor den Writes liegen");
            reads += references.length;
            return references.map(snapshot);
          },
          set(reference, data, options) { pending.push({ path: reference.path, data, options }); },
          update(reference, data) { assert.ok(docs.has(reference.path)); pending.push({ path: reference.path, data, options: { merge: true } }); },
          create(reference, data) { assert.ok(!docs.has(reference.path)); pending.push({ path: reference.path, data }); },
          delete(reference) { pending.push({ path: reference.path, delete: true }); },
        };
        const result = await operation(transaction);
        if (retry !== null) {
          docs.set("station/current", { updatedAt: Timestamp.fromMillis(retry) });
          retry = null;
          continue;
        }
        for (const write of pending) {
          if (write.delete) docs.delete(write.path);
          else {
            const value = write.options?.merge ? { ...docs.get(write.path), ...write.data } : { ...write.data };
            for (const [key, item] of Object.entries(value)) if (item === deletion) delete value[key];
            docs.set(write.path, value);
          }
          writes.push(write);
        }
        if (options.afterCommit) await options.afterCommit();
        return result;
      }
    },
  };
  return {
    ...loadHandlers(db, { Timestamp, FieldValue: { delete: () => deletion } }, clock, logs, options),
    docs, writes, logs, clock, Timestamp,
    get transactions() { return transactions; }, get reads() { return reads; },
    get attempts() { return attempts; }, get queries() { return queries; },
  };
}

function signedRequest(payload, now = NOW) {
  const serialized = JSON.stringify(payload);
  const ts = String(now), nonce = "AbCdEf0123456789";
  const sig = crypto.createHmac("sha256", KEY).update(`v1.${ts}.${nonce}.${serialized}`, "utf8").digest("hex");
  return { method: "POST", body: { payload: serialized, ts, nonce, sig }, get: () => undefined };
}

function projection(now = NOW, wishUpdates = []) {
  return { station: { wishboxOpen: true, onAir: false, moderatorNick: null, topic: null, updatedAt: now }, wishUpdates };
}

module.exports = { NOW, KEY, fixture, loadHandlers, signedRequest, projection };
