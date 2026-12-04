"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createFirebaseProfileClient } = require("../../../src/firebase-profile-client");
const { createFirebaseHandoverClient } = require("../../../src/firebase-handover-client");
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test("Profilprüfung und DJ-Vorladen vermeiden doppelte Abfragen und erneuern Tokens gemeinsam", async () => {
  let uid = "first";
  let calls = 0;
  let gate = deferred();
  const handovers = createFirebaseHandoverClient({ projectId: "synthetic-radio", requireConfiguration() {},
    getSessionIdentity: () => ({ uid }), getIdToken: async () => "synthetic-token",
    requestJson: async () => { ++calls; return gate.promise; } });
  const warm = handovers.listDjAccounts();
  const simultaneous = handovers.listDjAccounts();
  await new Promise(setImmediate);
  assert.equal(calls, 1, "Vorladen und Öffnen teilen denselben Abruf");
  gate.resolve({ accounts: [{uid:"first",username:"Eigenes Konto"},{uid:"second",username:"Zweiter DJ"}] });
  assert.deepEqual(await warm, await simultaneous);
  gate = deferred();
  const refresh = handovers.listDjAccounts({refresh:true});
  const visible = await handovers.listDjAccounts();
  assert.deepEqual(visible, [{uid:"second",username:"Zweiter DJ"}], "Eine offene Aktualisierung verzögert die vorhandene Liste nicht");
  handovers.clearDjAccountsCache();
  uid = "second";
  gate.resolve({ accounts: [{uid:"first",username:"Alter Bestand"}] });
  await refresh;
  gate = deferred();
  const next = handovers.listDjAccounts();
  await new Promise(setImmediate);
  assert.equal(calls, 3, "Kontowechsel verwirft alte Listen und verspätete Antworten");
  gate.resolve({accounts:[{uid:"third",username:"Dritter DJ"}]});
  assert.deepEqual(await next, [{uid:"third",username:"Dritter DJ"}]);

  const requests = [];
  const delayedList = deferred();
  const tokenGate = deferred();
  const client = createFirebaseProfileClient({ apiKey:"A".repeat(39), projectId:"synthetic-radio",
    fetchImpl: async (url) => {
      requests.push(url);
      const json = url.includes("signInWithPassword")
        ? {localId:"first",email:"test@example.test",displayName:"Test DJ",idToken:"synthetic-token",refreshToken:"synthetic-refresh",expiresIn:"3600"}
        : url.includes("listDjAccounts") ? await delayedList.promise
          : url.includes("securetoken") ? await tokenGate.promise
            : url.includes("accounts:lookup") ? assert.fail("Die bereits bestätigte Kontenidentität darf keinen weiteren Lookup benötigen")
              : {fields:{payload:{stringValue:'{}'}}};
      return {ok:true,status:200,async json(){return json;}};
    } });
  await client.signIn("test@example.test", "synthetisches-passwort");
  assert.equal((await client.getSession()).displayName, "Test DJ", "Die langsame DJ-Liste blockiert die Profilprüfung nicht");
  await new Promise(setImmediate);
  assert.equal(requests.filter(url => url.includes("listDjAccounts")).length, 1, "Anmeldung lädt die Liste bereits vor");
  delayedList.resolve({accounts:[]});
  const originalNow = Date.now;
  try {
    const future = originalNow() + 3600_000;
    Date.now = () => future;
    const first = client.loadProfile("account");
    const second = client.loadProfile("account");
    await new Promise(setImmediate);
    assert.equal(requests.filter(url => url.includes("securetoken")).length, 1, "Parallele Profilabfragen erneuern den Token nur einmal");
    tokenGate.resolve({user_id:"first",id_token:"synthetic-renewed",refresh_token:"synthetic-refresh",expires_in:"3600"});
    await Promise.all([first,second]);
  } finally { Date.now = originalNow; }
  await client.signOut();
  assert.equal((await client.getSession()).signedIn, false);
  console.log("Profilprüfung und DJ-Vorladen: keine doppelten Abfragen, sofortige Cacheanzeige, Kontowechsel und gemeinsame Tokenerneuerung bestanden.");
});
