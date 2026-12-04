const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const NOW = 1794004437830;

function fixture(documents = {}) {
  const reads = [];
  const ref = (location) => ({
    async get() { reads.push(location); if (documents[location] instanceof Error) throw documents[location]; return { exists: location in documents, data: () => documents[location] }; },
    collection: (name) => ({ doc: (id) => ref(location + "/" + name + "/" + id) }),
  });
  const exported = {};
  class Timestamp { static now() { return { toMillis: () => NOW }; } }
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const imports = {
    "node:crypto": require("node:crypto"),
    "./schedule-projection": require("../../../schedule-projection"),
    './studio-queue': require('../../../studio-queue'),
    './studio-access': require('../../../../functions/studio-access'),
    './permissions.generated': require('../../../../functions/permissions'),
    'firebase-admin/auth': { getAuth: () => ({ getUser: async () => ({ disabled: false }) }) },
    "./content-contract.generated": require("../../../content-contract.generated"),
    "firebase-admin/app": { initializeApp() {} },
    "firebase-admin/firestore": { Timestamp, getFirestore: () => ({ doc: ref, collection: (name) => ({ doc: (id) => ref(name + "/" + id) }) }) },
    "firebase-functions/params": { defineSecret: () => ({ value() { throw new Error("Lesefunktionen dürfen keine Wunsch-Secrets abrufen"); } }) },
    "firebase-functions/v2/https": { HttpsError, onCall: (options, callback) => { assert.equal(options.enforceAppCheck, true); return callback; }, onRequest: (_options, callback) => callback },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../../index.js"), "utf8"), {
    exports: exported,
    require: (name) => { assert.ok(imports[name]); return imports[name]; },
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [NOW])); }
      static now() { return NOW; }
    },
  }, { filename: "functions/index.js" });
  return { functions: exported, reads };
}

test('Seitentexte liefern Ausgangsinhalte ohne Initialisierung und ausschließlich öffentliche Felder',async()=>{
  const f=fixture();assert.equal((await f.functions.getPublicPageContent({data:{pageId:'start'}})).revision,0);
  const result=await f.functions.getPublicPageContent({auth:{uid:'reader'},data:{pageId:'start'}});assert.equal(result.revision,0);assert.equal(result.welcomeContent.blocks.length,0);
  const g=fixture({'editorialContent/team':{schemaVersion:1,revision:4,heading:'Unser Team',intro:'Musik verbindet.',uid:'privat',updatedAt:123}});
  const team=await g.functions.getPublicPageContent({auth:{uid:'reader'},data:{pageId:'team'}});assert.equal(team.heading,'Unser Team');assert.equal('uid'in team,false);assert.equal('updatedAt'in team,false);
  await assert.rejects(g.functions.getPublicPageContent({auth:{uid:'reader'},data:{pageId:'unbekannt'}}),{code:'invalid-argument'});
});

for (const name of ["getWishStatus"]) {
  test(name + ": ohne Anmeldung kein Datenbankzugriff", async () => {
    const f = fixture();
    await assert.rejects(f.functions[name]({ data: {} }), (error) => error.code === "unauthenticated");
    assert.equal(f.reads.length, 0);
  });
}

test("Frischer Senderstatus wird gelesen", async () => {
  const f = fixture({ "station/current": { updatedAt: { toMillis: () => NOW }, wishboxOpen: true, onAir: true, moderatorNick: "DJ", topic: "Thema" },
    "currentTrack/current": { title: "Titel", artist: "Interpret", origin: "autodj", updatedAt: { toMillis: () => NOW } } });
  const status = await f.functions.getWishboxStatus({ auth: { uid: "a" } });
  assert.equal(status.wishboxOpen, true);
  assert.equal(status.onAir, true);
  assert.equal(status.updatedAt, NOW);
  assert.equal(status.currentSong, "Titel");
  assert.equal(status.currentArtist, "Interpret");
  assert.equal(status.currentTrackOrigin, "autodj");
  assert.deepEqual(f.reads, ["station/current", "currentTrack/current"]);
});

test("öffentlicher Status gibt frische Encoder-Metadaten als getrennte Felder aus", async () => {
  const f = fixture({ "currentTrack/current": { title: "Titel", artist: "Interpret", origin: "live",
    updatedAt: { toMillis: () => NOW } } });
  const response = { code: null, body: null, headers: {}, set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  await f.functions.getPublicStationState({ method: "GET" }, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.currentSong, "Titel");
  assert.equal(response.body.currentArtist, "Interpret");
  assert.equal(response.body.currentTrackOrigin, "live");
  assert.equal(response.body.currentTrackUpdatedAt, NOW);
});

test("veralteter Titel wird getrennt vom frischen Senderstatus verworfen", async () => {
  const f = fixture({ "station/current": { updatedAt: { toMillis: () => NOW }, wishboxOpen: true },
    "currentTrack/current": { title: "Alt", artist: "Band", origin: "live", updatedAt: { toMillis: () => NOW - 6 * 60 * 60 * 1000 - 1 } } });
  const status = await f.functions.getWishboxStatus({ auth: { uid: "a" } });
  assert.equal(status.wishboxOpen, true);
  assert.equal(status.currentSong, null);
  assert.equal(status.currentArtist, null);
});

for (const [name, timestamp] of [["veraltet", NOW - 45001], ["unplausibel zukünftig", NOW + 30001]]) {
  test("Senderstatus " + name + " bleibt geschlossen", async () => {
    const f = fixture({ "station/current": { updatedAt: { toMillis: () => timestamp }, wishboxOpen: true, onAir: true, moderatorNick: "DJ" } });
    const status = await f.functions.getWishboxStatus({ auth: { uid: "a" } });
    assert.equal(status.wishboxOpen, false);
    assert.equal(status.onAir, false);
    assert.equal(status.updatedAt, 0);
    assert.equal(status.moderatorNick, null);
  });
}

test("Fehlender Senderstatus bleibt geschlossen", async () => {
  const f = fixture();
  assert.equal((await f.functions.getWishboxStatus({ auth: { uid: "a" } })).wishboxOpen, false);
});

test("Öffentliches Team kommt ausschließlich aus der Firebase-gepflegten Teamquelle", async () => {
  const f = fixture({ "editorialTeam/current": { revision: 6, moderators: [{ nick: "Otterchen" }], profileRevision: 0, contentRevision: 0, profiles: [] } });
  const team = await f.functions.getPublicTeam({ data: {} });
  assert.equal(team.ready, true);
  assert.equal(team.revision, 6);
  assert.equal(team.moderators[0].nick, "Otterchen");
  assert.deepEqual(f.reads, ["editorialTeam/current"]);
});

test("Noch nicht gepflegte Firebase-Teamliste startet leer und bereit", async () => {
  const f = fixture();
  const team = await f.functions.getPublicTeam({ data: {} });
  assert.equal(team.ready, true);
  assert.equal(team.revision, 0);
  assert.equal(team.moderators.length, 0);
  assert.deepEqual(f.reads, ["editorialTeam/current"]);
});

test("Öffentliche Teamprofile enthalten nur freigegebene Felder und erhalten den alten Nickvertrag", async () => {
  const { fromPlain } = require("../../../content-contract.generated.js");
  const f=fixture({"editorialTeam/current":{revision:4,moderators:[{nick:"Knuddels-Nick"}],profileRevision:7,contentRevision:2,
    profiles:[{id:"example",nick:"Öffentlicher Name",functions:["Redakteur"],gender:"female",about:"Über mich",music:"Pop",photo:"",
      aboutContent:fromPlain("Über mich"),musicContent:fromPlain("Pop"),
      photoPath:"intern",uid:"private",email:"private@example.invalid",role:"admin"}],requestedBy:"private"}});
  const team=await f.functions.getPublicTeam({data:{}});
  assert.equal(team.revision,4); assert.equal(team.profileRevision,7);
  assert.equal(team.moderators[0].nick,"Knuddels-Nick");
  assert.deepEqual(Object.keys(team.profiles[0]).sort(),["id","nick","functions","gender","about","music","photo","aboutContent","musicContent"].sort());
  assert.equal(team.contentRevision,2);
  assert.equal(team.profiles[0].nick,"Öffentlicher Name");
});

test("Öffentlicher Sendeplan erhält stabile String-ID und sichtbaren Übernahmefehler", async () => {
  const entryId = "mw_Abcdef0123456789_-XYZabcdefghijklm";
  const message = "Knuddels hat die Änderung abgelehnt. Bitte prüfe den Eintrag.";
  const f = fixture({ "publicSchedules/2026-11-02": {
    source: "firebase", revision: 4, entries: [{ id: entryId, date: "2026-11-07", start: "12:00", end: "14:00",
      until: null, kind: "live", timing: "fixed", week: "2026-11-02", topic: "Thema", moderator: "Otterchen" }],
    knuddelsSyncState: "rejected", knuddelsSyncError: message,
  } });
  const schedule = await f.functions.getPublicSchedule({ data: { week: "2026-11-02" } });
  assert.equal(schedule.ready, true);
  assert.ok(schedule.entries.some(entry=>entry.id===entryId));
  assert.equal(schedule.knuddelsSyncState, "rejected");
  assert.equal(schedule.knuddelsSyncError, message);
});

test('Ohne gepflegten Firebase-Plan liefern Callable und HTTP denselben vollständigen AutoDJ-Plan',async()=>{
  const f=fixture();
  const data=await f.functions.getPublicSchedule({data:{week:'2026-11-02'}});
  assert.equal(data.ready,true);assert.equal(data.entries.length,7);
  for(const entry of data.entries){assert.equal(entry.kind,'autodj');assert.equal(entry.timing,'allDay');assert.equal(entry.moderator,'MischWerk am Pult');assert.equal(entry.topic,'MischWerk Radio Show');}
  let status,result;
  const response={set(){return this;},status(value){status=value;return this;},json(value){result=value;return this;}};
  await f.functions.getPublicScheduleHttp({method:'GET',query:{week:'2026-11-02'}},response);
  assert.equal(status,200);assert.deepEqual(JSON.parse(JSON.stringify(result)),JSON.parse(JSON.stringify(data)));
});

test('Beschädigte oder nicht lesbare Plandaten werden nicht als AutoDJ-Erfolg ausgegeben',async()=>{
  for(const value of [{source:'firebase',revision:1,entries:null},new Error('database_unavailable')]){
    const f=fixture({'publicSchedules/2026-11-02':value});
    await assert.rejects(f.functions.getPublicSchedule({data:{week:'2026-11-02'}}),{code:'unavailable'});
  }
});

test('Der eingefrorene Wochenbezug sperrt entfernte Wochen vor jedem Datenbankzugriff', async () => {
  const f = fixture();
  for (const week of ['2026-10-19', '2026-11-16']) {
    await assert.rejects(f.functions.getPublicSchedule({ data: { week } }), { code: 'invalid-argument' });
    let status, result;
    const response = { set() { return this; }, status(value) { status = value; return this; }, json(value) { result = value; return this; } };
    await f.functions.getPublicScheduleHttp({ method: 'GET', query: { week } }, response);
    assert.equal(status, 400); assert.equal(result.error, 'week_out_of_range');
  }
  assert.deepEqual(f.reads, []);
});

test("Ungültige Wunsch-ID erzeugt keinen Datenbankzugriff", async () => {
  const f = fixture();
  await assert.rejects(f.functions.getWishStatus({ auth: { uid: "a" }, data: { submissionId: "../other" } }), (error) => error.code === "invalid-argument");
  assert.equal(f.reads.length, 0);
});

test("Wunschstatus wird ausschließlich unter eigener UID gelesen", async () => {
  const f = fixture({ "users/a/wishStatuses/wish_1": { state: "queued", position: 4 } });
  const status = await f.functions.getWishStatus({ auth: { uid: "a" }, data: { submissionId: "wish_1" } });
  assert.equal(status.state, "queued");
  assert.equal(status.position, 4);
  assert.deepEqual(f.reads, ["users/a/wishStatuses/wish_1"]);
});

test("Abgelaufener Wunschstatus wird nicht zurückgegeben", async () => {
  const f = fixture({ "users/a/wishStatuses/wish_1": { state: "done", expiresAt: { toMillis: () => NOW - 1 } } });
  assert.equal((await f.functions.getWishStatus({ auth: { uid: "a" }, data: { submissionId: "wish_1" } })).state, "pending");
});

test("Fehlender Wunsch bleibt pending", async () => {
  const f = fixture();
  const status = await f.functions.getWishStatus({ auth: { uid: "a" }, data: { submissionId: "wish_1" } });
  assert.equal(status.state, "pending");
  assert.equal(status.position, null);
});

test('Öffentlicher Wunschboxstatus braucht keine Nutzerkennung',async()=>{
  const f=fixture(); const result=await f.functions.getWishboxStatus({data:{}});
  assert.equal(result.wishboxOpen,false); assert.deepEqual(f.reads,['station/current','currentTrack/current']);
});
