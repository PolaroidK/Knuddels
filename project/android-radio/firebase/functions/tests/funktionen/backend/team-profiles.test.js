const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createHash } = require('node:crypto');
const { empty } = require('../../../permissions');
const sharp = require("sharp");
const { fixture } = require("../../../../test-support/relay-fixture.cjs");
const admin = { uid: "test-admin", token: { email_verified: true } };
const profile = overrides => ({ id: "example-profile", nick: "Beispiel", functions: ["Inhaber", "Moderator"],
  gender: "female", about: "Über mich: Grüße aus dem Studio!", music: "Rock und Pop", photo: "", ...overrides });
const payload = overrides => ({ commandId: "profileCommand000001", operation: "saveProfile", expectedRevision: 0,
  profile: profile(), ...overrides });
function setup(initial = [], options = {}) {
  const objects = new Map();
  const state = { saveError: false, deleteError: false };
  const storage = { bucket: () => ({ file: name => ({ name, bucket: {name:"radio-mischwerk.firebasestorage.app"},
    async save(bytes, options) { if (state.saveError) throw new Error("upload"); objects.set(name, { bytes, options }); },
    async delete() { if (state.deleteError) throw new Error("delete"); objects.delete(name); },
  }) }) };
  const f = fixture(initial, null, { ...options, storage, downloadURL: async file =>
    `https://firebasestorage.googleapis.com/v0/b/radio-mischwerk.firebasestorage.app/o/${encodeURIComponent(file.name)}?alt=media&token=11111111-1111-4111-8111-111111111111` });
  return { ...f, get reads() { return f.reads; }, objects, state, call: data => f.handlers.submitModeratorChange({ auth: admin, data }) };
}
async function photo() {
  const bytes = await sharp({ create: { width: 32, height: 24, channels: 3, background: "#b59a58" } }).png().toBuffer();
  return "data:image/png;base64," + bytes.toString("base64");
}
test('Eigenes Profil ist nur mit aktueller fester Kontozuordnung bearbeitbar', async () => {
  const uid='own-profile-user', nick='TestDJ', normalizedNick='testdj', revision='nick1';
  const f=setup([["editorialTeam/current",{revision:0,moderators:[],profileRevision:0,contentRevision:0,profiles:[{...profile(),photoPath:''}]}]]);
  f.docs.set('accountPermissions/'+uid,{version:1,revision:1,enabled:true,permissions:{...empty(),teamOwnEdit:true}});
  f.docs.set('editorialBindings/'+uid,{profileId:'example-profile',revision:1,nick,nickRevision:revision});
  f.docs.set('editorialProfileOwners/example-profile',{uid,revision:1});
  f.docs.set('djKnuddelsLinks/'+uid,{nick,normalizedNick,revision});
  f.docs.set('djKnuddelsNickIndex/'+createHash('sha256').update(normalizedNick).digest('hex'),{uid,revision});
  const auth={uid,token:{email_verified:true}};
  await assert.rejects(f.handlers.submitModeratorChange({auth,data:payload({profile:profile({id:'foreign-profile'})})}),error=>error.code==='permission-denied');
  await assert.rejects(f.handlers.submitModeratorChange({auth,data:{commandId:'ownProfileRemove001',operation:'removeProfile',expectedRevision:0,profileId:'example-profile'}}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.submitModeratorChange({auth,data:payload()})).state,'applied');
  f.docs.set('editorialProfileOwners/example-profile',{uid:'other',revision:2});
  await assert.rejects(f.handlers.submitModeratorChange({auth,data:payload({commandId:'ownProfileChanged01',expectedRevision:1})}),error=>error.code==='failed-precondition');
});
test('Teamprofil und Bild werden erst nach berechtigter Freigabe sichtbar',async()=>{
  const f=setup(),writer={uid:'draft-writer',token:{email_verified:true}},reviewer={uid:'draft-reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/draft-writer',{version:1,revision:1,enabled:true,permissions:{...empty(),teamDraft:true}});
  f.docs.set('accountPermissions/draft-reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),teamProfilesEdit:true}});
  const data=payload({commandId:'teamDraftCommand001',profile:profile({photo:await photo()})});
  await assert.rejects(f.handlers.submitModeratorChange({auth:writer,data}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.submitEditorialDraft({auth:writer,data:{id:data.commandId,kind:'team',payload:data}})).state,'pending');
  assert.equal(f.docs.has('editorialTeam/current'),false);assert.equal(f.objects.size,1);
  await assert.rejects(f.handlers.reviewEditorialDraft({auth:writer,data:{id:data.commandId,decision:'approve'}}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:data.commandId,decision:'approve'}})).state,'approved');
  assert.equal(f.docs.get('editorialTeam/current').profiles[0].nick,'Beispiel');
  assert.ok(f.docs.get('editorialTeam/current').profiles[0].photoPath);assert.equal(f.objects.size,1);
});
test('Abgelehnter Profilentwurf entfernt das vorgeladene Bild',async()=>{
  const f=setup(),writer={uid:'draft-writer',token:{email_verified:true}},reviewer={uid:'draft-reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/draft-writer',{version:1,revision:1,enabled:true,permissions:{...empty(),teamDraft:true}});
  f.docs.set('accountPermissions/draft-reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),teamProfilesEdit:true}});
  const data=payload({commandId:'teamDraftCommand002',profile:profile({photo:await photo()})});
  await f.handlers.submitEditorialDraft({auth:writer,data:{id:data.commandId,kind:'team',payload:data}});
  assert.equal(f.objects.size,1);
  await f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:data.commandId,decision:'reject'}});
  assert.equal(f.objects.size,0);assert.equal(f.docs.has('editorialTeam/current'),false);
  assert.equal((await f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:data.commandId,decision:'reject'}})).replayed,true);
  assert.equal(f.objects.size,0);
});
test('Ein Profilentwurf mit 20-MB-Bild speichert das Bild außerhalb des Entwurfsdokuments',async()=>{
  const f=setup(),writer={uid:'draft-writer',token:{email_verified:true}},reviewer={uid:'draft-reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/draft-writer',{version:1,revision:1,enabled:true,permissions:{...empty(),teamDraft:true}});
  f.docs.set('accountPermissions/draft-reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),teamProfilesEdit:true}});
  const bytes=Buffer.from((await photo()).split(',')[1],'base64');
  const boundary=Buffer.concat([bytes,Buffer.alloc(20*1024*1024-bytes.length)]);
  const data=payload({commandId:'largeDraftCommand01',profile:profile({photo:'data:image/png;base64,'+boundary.toString('base64')})});
  await f.handlers.submitEditorialDraft({auth:writer,data:{id:data.commandId,kind:'team',payload:data}});
  assert.ok(JSON.stringify(f.docs.get('editorialDrafts/'+data.commandId)).length<100000);
  await f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:data.commandId,decision:'approve'}});
  assert.ok(f.docs.get('editorialTeam/current').profiles[0].photoPath);
});

test("Profilpflege speichert alle Felder mit eigener Revision, ohne Knuddels-Auftrag", async () => {
  const f = setup([["editorialTeam/current", { revision: 7, moderators: [{nick:"Knuddels-Nick"}], profileRevision: 0, contentRevision: 0,
    profiles: [{ id: "existing-profile", nick: "Knuddels-Nick", functions: ["Moderator"], gender: "unspecified", about: "", music: "", photo: "", photoPath: "" }],
    pendingCommandId: "nativeCommand", knuddelsSyncState: "pending" }]]);
  const result = await f.call(payload());
  assert.equal(result.state, "applied");
  assert.equal(result.resultRevision, 1);
  const data = f.docs.get("editorialTeam/current");
  assert.equal(data.revision, 7);
  assert.equal(data.pendingCommandId, "nativeCommand");
  assert.equal(data.profiles.length, 2);
  // Reine Textanfragen erhalten zusätzlich den daraus abgeleiteten strukturierten Text.
  const { fromPlain } = require("../../../content-contract");
  assert.deepEqual(JSON.parse(JSON.stringify(data.profiles.at(-1))), {...profile(),photoPath:"",aboutContent:fromPlain(profile().about),musicContent:fromPlain(profile().music)});
  assert.equal([...f.docs.keys()].some(p => p.startsWith("moderatorCommands/")), false);
  assert.equal(f.objects.size, 0);
});

for (const [name, auth, code] of [
  ["nicht angemeldet", null, "unauthenticated"],
  ["Sendeplan-Redaktion", {uid:"test-scheduleEditor",token:{email_verified:true,role:"admin"}}, "permission-denied"],
  ["fremdes Konto", {uid:"outside",token:{email_verified:true,role:"admin"}}, "permission-denied"],
  ["unbestätigter Admin", {uid:"test-admin",token:{email_verified:false}}, "unauthenticated"],
]) test("Profilpflege weist ab: " + name, async () => {
  const f = setup();
  for (const data of [payload(), payload({operation:"removeProfile",profile:undefined,profileId:"example-profile"})]) {
    await assert.rejects(f.handlers.submitModeratorChange({auth,data}), error => error.code === code);
  }
  assert.equal(f.reads, 0);
  assert.equal(f.writes.length, 0);
  assert.equal(f.objects.size, 0);
});

test("Gleicher Auftrag bleibt idempotent, veränderter Inhalt wird abgewiesen", async () => {
  const f = setup();
  const one = await f.call(payload());
  const two = await f.call(payload());
  assert.equal(two.resultRevision, one.resultRevision);
  assert.equal(f.docs.get("editorialTeam/current").profileRevision, 1);
  await assert.rejects(f.call(payload({profile:profile({nick:"Anders"})})), e => e.code === "already-exists");
  const status = await f.handlers.getModeratorChangeStatus({auth:admin,data:{commandId:payload().commandId}});
  assert.equal(status.state,"applied");
});

test("Veraltete Revision überschreibt kein Profil und entfernt ein vorab hochgeladenes Bild", async () => {
  const f = setup();
  await f.call(payload());
  await assert.rejects(f.call(payload({commandId:"profileStale000001",profile:profile({photo:await photo()})})), e => e.code === "aborted");
  assert.equal(f.objects.size,0);
  assert.equal(f.docs.get("editorialTeam/current").profileRevision,1);
});

test("Bilder werden geprüft, zu WebP umgewandelt und beim Entfernen gelöscht", async () => {
  const f = setup();
  const input = await photo();
  await f.call(payload({profile:profile({photo:input})}));
  assert.equal(f.objects.size,1);
  const first = f.docs.get("editorialTeam/current").profiles[0];
  const bytes = f.objects.get(first.photoPath).bytes;
  assert.equal((await sharp(bytes).metadata()).format,"webp");
  assert.equal(f.objects.get(first.photoPath).options.metadata.contentType,"image/webp");
  await f.call(payload({commandId:"profileKeep0000001",expectedRevision:1,profile:profile({photo:first.photo,nick:"Neuer Name"})}));
  assert.equal(f.objects.size,1);
  assert.equal(f.docs.get("editorialTeam/current").profiles[0].photoPath,first.photoPath);
  await f.call(payload({commandId:"profilePhotoDrop01",expectedRevision:2,profile:profile({photo:""})}));
  assert.equal(f.objects.size,0);
  assert.equal(f.docs.get("editorialTeam/current").profiles[0].photo,"");
});

test("Fotos bis einschließlich 20 MB werden gespeichert; ein Byte mehr verändert nichts", async () => {
  const bytes = Buffer.from((await photo()).split(",")[1], "base64");
  const boundary = Buffer.concat([bytes, Buffer.alloc(20 * 1024 * 1024 - bytes.length)]);
  const f = setup();
  await f.call(payload({profile:profile({photo:"data:image/png;base64," + boundary.toString("base64")})}));
  assert.equal(f.objects.size, 1);
  const saved = f.docs.get("editorialTeam/current");
  await assert.rejects(f.call(payload({commandId:"profileOversize001",expectedRevision:1,
    profile:profile({photo:"data:image/png;base64," + Buffer.concat([boundary, Buffer.alloc(1)]).toString("base64")})})),
  error => error.code === "invalid-argument");
  assert.deepEqual(f.docs.get("editorialTeam/current"), saved);
  assert.equal(f.objects.size, 1);
});

test("Ersetzen und Löschen räumt alte Dateien auf; Wiederholung lädt kein zweites Bild hoch", async () => {
  const f=setup();
  const p=payload({profile:profile({photo:await photo()})});
  await f.call(p);
  await f.call(p);
  assert.equal(f.objects.size,1);
  const first=f.docs.get("editorialTeam/current").profiles[0].photoPath;
  await f.call({...p,commandId:"profileReplace001",expectedRevision:1});
  assert.equal(f.objects.has(first),false);
  assert.equal(f.objects.size,1);
  await f.call({commandId:"profileRemove0001",operation:"removeProfile",expectedRevision:2,profileId:profile().id});
  assert.equal(f.objects.size,0);
  assert.equal(f.docs.get("editorialTeam/current").profiles.length,0);
});

test("Fehlgeschlagener Upload verändert den Firebase-Teamstand nicht", async () => {
  const f=setup(); f.state.saveError=true;
  await assert.rejects(f.call(payload({profile:profile({photo:await photo()})})), e=>e.code==="unavailable");
  assert.equal(f.docs.has("editorialTeam/current"),false);
  assert.equal(f.objects.size,0);
});

test("Verlorene Transaktionsantwort löscht kein bereits gespeichertes Profilbild", async () => {
  let loseReply=true;
  const f=setup([], {afterCommit:async()=>{if(loseReply){loseReply=false;throw new Error("Antwort verloren");}}});
  const result=await f.call(payload({profile:profile({photo:await photo()})}));
  assert.equal(result.state,"applied");
  const saved=f.docs.get("editorialTeam/current").profiles[0];
  assert.equal(f.objects.has(saved.photoPath),true);
});

test("Fehler beim Entfernen eines alten Bilds beschädigt die Speicherung nicht; Wiederholung räumt auf", async () => {
  const f=setup();
  await f.call(payload({profile:profile({photo:await photo()})}));
  f.state.deleteError=true;
  const request=payload({commandId:"profileCleanup001",expectedRevision:1,profile:profile({photo:""})});
  assert.equal((await f.call(request)).state,"applied");
  assert.equal(f.docs.get("editorialTeam/current").profiles[0].photo,"");
  assert.equal(f.objects.size,1);
  f.state.deleteError=false;
  await f.call(request);
  assert.equal(f.objects.size,0);
});

test("Beschädigte Bilder und gefälschte Bildtypen werden verworfen", async () => {
  for(const value of ["data:image/png;base64,SGFsbG8=",(await photo()).replace("image/png","image/jpeg"),
    "data:image/svg+xml;base64,PHN2Zz4=", "https://example.invalid/foto.jpg"]) {
    const f=setup();
    await assert.rejects(f.call(payload({profile:profile({photo:value})})), e=>e.code==="invalid-argument");
    assert.equal(f.objects.size,0);
    assert.equal(f.docs.has("editorialTeam/current"),false);
  }
});

test("Fremde Bildlinks und Pfade dürfen auch zwischen Profilen nicht übernommen werden", async () => {
  const f=setup();
  await f.call(payload({profile:profile({photo:await photo()})}));
  const existing=f.docs.get("editorialTeam/current").profiles[0];
  await assert.rejects(f.call(payload({commandId:"profileSteal00001",expectedRevision:1,
    profile:profile({id:"other",nick:"Anderes Mitglied",photo:existing.photo})})), e=>e.code==="invalid-argument");
  assert.equal(f.objects.size,1);
});

test("Ungültige Felder, Längen und zusätzliche Berechtigungsfelder werden serverseitig verworfen", async () => {
  for(const p of [profile({nick:""}),profile({nick:"a".repeat(51)}),profile({about:"a".repeat(1201)}),
    profile({music:"a".repeat(301)}),profile({functions:["DJ","dj"]}),profile({functions:Array(9).fill("Funktion")}),
    profile({gender:"other"}),profile({id:"../other"}),profile({role:"admin"}),profile({nick:"Test\nName"})]) {
    const f=setup();
    await assert.rejects(f.call(payload({profile:p})),e=>e.code==="invalid-argument");
    assert.equal(f.writes.length,0);
  }
});

test("Maximal 50 Profile; doppelte Namen überschreiben niemanden", async () => {
  const profiles=Array.from({length:50},(_,i)=>({...profile({id:`member-${i}`,nick:`Mitglied ${i}`}),photoPath:""}));
  const f=setup([["editorialTeam/current",{revision:0,moderators:[],profileRevision:4,contentRevision:0,profiles}]]);
  await assert.rejects(f.call(payload({expectedRevision:4})),e=>e.code==="resource-exhausted");
  await assert.rejects(f.call(payload({expectedRevision:4,profile:profile({id:"member-1",nick:"Mitglied 0"})})),e=>e.code==="already-exists");
  assert.equal(f.docs.get("editorialTeam/current").profileRevision,4);
});

test("Nick-Synchronisierung erhält bereits gespeicherte Profile und deren Revision", async () => {
  const f=setup();
  await f.call(payload());
  f.docs.set("knuddelsRevisions/team",{revision:3,observedAt:f.Timestamp.now()});
  await f.handlers.submitModeratorChange({auth:admin,data:{commandId:"nativeNickCommand1",operation:"add",expectedRevision:0,nick:"Knuddels-Nick"}});
  assert.equal(f.docs.get("editorialTeam/current").profileRevision,1);
  assert.equal(f.docs.get("editorialTeam/current").profiles[0].nick,"Beispiel");
});
