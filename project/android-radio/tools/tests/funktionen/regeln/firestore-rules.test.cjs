const assert = require("node:assert/strict");
const { before, test } = require("node:test");

const project = process.env.GCLOUD_PROJECT;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
for (const host of [firestoreHost, authHost]) assert.match(host || "", /^(127\.0\.0\.1|localhost):\d+$/, "Nur lokale Emulatoren sind zulässig");
assert.match(project || "", /^demo-/, "Nur ein Demoprojekt der Emulatoren ist zulässig");
const base = `http://${firestoreHost}/v1/projects/${project}/databases/(default)/documents/`;
const users = {};

async function call(method, document, token, fields) {
  return fetch(base + document, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    ...(fields ? { body: JSON.stringify({ fields }) } : {}),
  });
}

before(async () => {
  for (const name of ["owner", "other", "editor"]) {
    const result = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator-only`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }),
    });
    assert.equal(result.status, 200, "Lokale anonyme Anmeldung muss funktionieren");
    const data = await result.json();
    users[name] = { uid: data.localId, token: data.idToken };
  }
  for (const document of ["publicContent/revisions", "listenerChartSettings/homepage", "appearanceSettings/current", "editorialContent/start", "editorialContentCommands/known", "station/current", "currentTrack/current", `users/${users.owner.uid}/wishStatuses/known`, `users/${users.other.uid}/wishStatuses/known`, "wishOwners/known", "pendingWishes/known", "wishSubmitLimits/known", "private/config", "station/current/private/config"]) {
    const response = await call("PATCH", document, "owner", { fixture: { booleanValue: true } });
    assert.equal(response.status, 200, "Emulator-Admin muss Testdaten vorab anlegen können");
  }
  for (const location of ['liveStudioWishControl/current', 'liveStudioWishCommands/known',
    `users/${users.owner.uid}/profiles/account/djAccess/server`])
    assert.equal((await call('PATCH', location, 'owner', { fixture: { booleanValue: true } })).status, 200);
  for (const [name, rights] of [['owner', {djBroadcast:true}], ['editor', {musicUse:true,musicManage:true}]]) {
    assert.equal((await call('PATCH', `accountPermissions/${users[name].uid}`, 'owner', {
      version:{integerValue:'1'},revision:{integerValue:'1'},enabled:{booleanValue:true},ownerProtected:{booleanValue:name==='editor'},permissions:{mapValue:{fields:Object.fromEntries(Object.entries(rights).map(([key,value])=>[key,{booleanValue:value}]))}}
    })).status,200);
  }
  for (const location of [`djKnuddelsLinks/${users.owner.uid}`, `djKnuddelsLinks/${users.other.uid}`, 'djKnuddelsNickIndex/known'])
    assert.equal((await call('PATCH', location, 'owner', { nick: { stringValue: 'Prüfnick' } })).status, 200);
});

test('Saisonstatus ist öffentlich lesbar und für Clients nicht schreibbar', async () => {
  for (const token of [undefined, users.owner.token, users.other.token]) {
    assert.equal((await call('GET', 'appearanceSettings/current', token)).status, 200);
    await denied('GET', 'appearanceSettings', token);
    await denied('GET', 'appearanceSettings/other', token);
    await denied('PATCH', 'appearanceSettings/current', token, { appearance: { stringValue: 'christmas' } });
    await denied('DELETE', 'appearanceSettings/current', token);
  }
});

test('Knuddels-Verknüpfungen bleiben serverseitig schreibbar; nur Redaktion oder der zugehörige DJ liest die Zuordnung', async () => {
  const own = `djKnuddelsLinks/${users.owner.uid}`;
  const other = `djKnuddelsLinks/${users.other.uid}`;
  assert.equal((await call('GET', own, users.owner.token)).status, 200);
  for (const location of [own, other]) assert.equal((await call('GET', location, users.editor.token)).status, 200);
  await denied('GET', other, users.owner.token);
  await denied('GET', other, users.other.token);
  await denied('GET', own);
  for (const token of [undefined, users.owner.token, users.other.token, users.editor.token]) {
    await denied('GET', 'djKnuddelsLinks', token);
    await denied('GET', 'djKnuddelsNickIndex/known', token);
    for (const location of [own, other, 'djKnuddelsNickIndex/known']) {
      await denied('PATCH', location, token, { nick: { stringValue: 'Gefälschter Nick' } });
      await denied('DELETE', location, token);
    }
  }
});
test('Chartfreigabe: angemeldete Clients lesen nur das bekannte Dokument; fremde Pfade und Schreibzugriff bleiben gesperrt',async()=>{
  for(const token of [users.owner.token,users.other.token]){
    assert.equal((await call('GET','listenerChartSettings/homepage',token)).status,200);
    for(const location of ['listenerChartSettings','listenerChartSettings/other','listenerChartSettings/homepage/private/known'])await denied('GET',location,token);
    for(const method of ['PATCH','DELETE'])await denied(method,'listenerChartSettings/homepage',token,method==='PATCH'?{visible:{booleanValue:false}}:undefined);
    await denied('PATCH','listenerChartSettings/new',token,{visible:{booleanValue:true}});
  }
  assert.equal((await call('GET','listenerChartSettings/homepage')).status,200);
});

test('Nur das bekannte Revisionssignal ist öffentlich lesbar; Listing und Schreiben bleiben gesperrt',async()=>{
  assert.equal((await call('GET','publicContent/revisions')).status,200);
  for(const token of [undefined,users.owner.token]){
    for(const location of ['publicContent','publicContent/other','editorialContent','editorialContent/start','editorialContentCommands','editorialContentCommands/known'])await denied('GET',location,token);
    for(const method of ['PATCH','DELETE'])await denied(method,'publicContent/revisions',token,method==='PATCH'?{team:{integerValue:'99'}}:undefined);
  }
});

async function denied(method, document, token, fields) {
  const response = await call(method, document, token, fields);
  assert.ok([401, 403].includes(response.status), `${method} ${document}: erwartet gesperrt, erhalten ${response.status}`);
}

test('Sendeplan und private Speicherbelege bleiben ausschließlich über Callables erreichbar', async () => {
  for (const token of [undefined, users.owner.token, users.other.token]) {
    for (const document of ['publicSchedules/2026-11-09', 'scheduleChanges/known', 'scheduleCommandOwners/known', 'scheduleEntryIds/known']) {
      for (const method of ['GET', 'PATCH', 'DELETE']) await denied(method, document, token,
        method === 'PATCH' ? { forbidden: { booleanValue: true } } : undefined);
    }
  }
});

test("station/current: angemeldeter Client darf lesen", async () => {
  assert.equal((await call("GET", "station/current", users.owner.token)).status, 200);
});
test("station/current: öffentlicher Einzelabruf ohne UID, Liste und fremde Felder bleiben gesperrt", async () => {
  assert.equal((await call('GET','station/current')).status,200);
  await denied('GET','station');
  await denied('GET','station/other');
});
test("currentTrack/current: Encoder-Titel ist öffentlich lesbar", async () => {
  assert.equal((await call("GET", "currentTrack/current")).status, 200);
});
test("currentTrack/current: Clients dürfen den Encoder-Titel nicht schreiben", async () => {
  await denied("PATCH", "currentTrack/current", users.owner.token, { forbidden: { booleanValue: true } });
});
test("Eigener Wunschstatus ist lesbar", async () => {
  assert.equal((await call("GET", `users/${users.owner.uid}/wishStatuses/known`, users.owner.token)).status, 200);
});
test("Fremder Wunschstatus ist gesperrt", async () => denied("GET", `users/${users.owner.uid}/wishStatuses/known`, users.other.token));
test("Wunschstatus ohne Anmeldung ist gesperrt", async () => denied("GET", `users/${users.owner.uid}/wishStatuses/known`));
test("Eigene Wunschstatusliste ist lesbar", async () => {
  assert.equal((await call("GET", `users/${users.owner.uid}/wishStatuses`, users.owner.token)).status, 200);
});
test("Fremde Wunschstatusliste ist gesperrt", async () => denied("GET", `users/${users.owner.uid}/wishStatuses`, users.other.token));

for (const identity of ["owner", "other", "guest"]) {
  for (const document of ["wishOwners/known", "pendingWishes/known", "wishSubmitLimits/known", "private/config", "station/current/private/config", "users/unknown/profile/private", 'liveStudioWishControl/current', 'liveStudioWishCommands/known']) {
    test(`Privater Pfad ${document}: ${identity} darf nicht lesen`, async () => denied("GET", document, users[identity]?.token));
  }
  for (const kind of ["station", "ownWish", "otherWish", "mapping", "inbox", "limit", "private", "nested", 'wishControl', 'wishCommands']) {
    for (const operation of ["create", "update", "delete"]) {
      test(`Client-Schreibsperre: ${identity}/${kind}/${operation}`, async () => {
        const paths = {
          station: "station/current",
          ownWish: `users/${users.owner.uid}/wishStatuses/known`,
          otherWish: `users/${users.other.uid}/wishStatuses/known`,
          mapping: "wishOwners/known",
          inbox: "pendingWishes/known",
          limit: "wishSubmitLimits/known",
          private: "private/config",
          nested: "station/current/private/config",
          wishControl: 'liveStudioWishControl/current', wishCommands: 'liveStudioWishCommands/known',
        };
        const document = operation === "create" ? paths[kind] + "-new" : paths[kind];
        const method = operation === "delete" ? "DELETE" : "PATCH";
        await denied(method, document, users[identity]?.token, method === "PATCH" ? { forbidden: { booleanValue: true } } : undefined);
      });
    }
  }
}

test('Zentrale Rechte und private Kontonamen können weder selbst vergeben noch fremd ausgelesen werden', async()=>{
  for(const token of [undefined,users.owner.token,users.other.token,users.editor.token]) {
    for(const document of ['permissionManagement/config','permissionManagement/private/accountNames/known','accountPermissions/'+users.other.uid+'/history/known'])
      for(const method of ['GET','PATCH','DELETE'])await denied(method,document,token,method==='PATCH'?{enabled:{booleanValue:true}}:undefined);
    for(const document of ['accountPermissions/'+users.owner.uid,'accountPermissions/'+users.other.uid])
      for(const method of ['PATCH','DELETE'])await denied(method,document,token,method==='PATCH'?{enabled:{booleanValue:true}}:undefined);
    await denied('GET','accountPermissions',token);
  }
  assert.equal((await call('GET','accountPermissions/'+users.owner.uid,users.owner.token)).status,200);
  await denied('GET','accountPermissions/'+users.owner.uid,users.other.token);
});
test('Ein altes Editorprofil allein verleiht keine zentralen Musikrechte und ist nicht mehr direkt lesbar',async()=>{
  await call('PATCH','musikredaktion_userProfiles/'+users.other.uid,'owner',{role:{stringValue:'editor'},libraryOwner:{booleanValue:true}});
  await denied('GET','musikredaktion_catalog',users.other.token);
  await denied('GET','musikredaktion_userProfiles/'+users.other.uid,users.other.token);
  await denied('GET','musikredaktion_userProfiles/'+users.other.uid,users.editor.token);
});
