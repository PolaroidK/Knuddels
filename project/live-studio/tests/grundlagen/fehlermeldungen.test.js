"use strict";
const test = require("node:test");
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createUserError, userErrorMessage, createApplicationIpc } = require('../../src/user-errors');
const { firebaseErrorMessage, createFirebaseProfileClient } = require('../../src/firebase-profile-client');

test("Systemfehler und Firebase-Fehler erscheinen deutsch und ohne interne Einzelheiten", async () => {
  const handlers = new Map();
  const ipc = createApplicationIpc({ handle(name, handler) { handlers.set(name, handler); } });
  ipc.handle('test:own', () => { throw createUserError('Das Mikrofon ist nicht verfügbar.'); });
  ipc.handle('test:system', () => { throw Object.assign(new Error('EACCES: private-path'), { code: 'EACCES' }); });
  ipc.handle('test:unknown', () => { throw new TypeError('Unexpected English detail: secret'); });
  ipc.handle('test:success', () => ({ saved: true }));
  assert.equal((await handlers.get('test:own')()).mischwerkUserError, 'Das Mikrofon ist nicht verfügbar.');
  assert.match((await handlers.get('test:system')()).mischwerkUserError, /Zugriff wurde verweigert/);
  assert.deepEqual(await handlers.get('test:unknown')(), { mischwerkUserError: 'Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.' });
  assert.deepEqual(await handlers.get('test:success')(), { saved: true });
  for (const code of ['ENOENT','EACCES','EPERM','ENOSPC','EBUSY','ECONNREFUSED','ECONNRESET','ENOTFOUND','EAI_AGAIN','ETIMEDOUT']) {
    assert.notEqual(userErrorMessage({code}), userErrorMessage({}));
    assert.doesNotMatch(userErrorMessage({code}), /secret|private-path/);
  }
  for (const code of ['INVALID_PASSWORD','INVALID_LOGIN_CREDENTIALS','PERMISSION_DENIED','INVALID_REFRESH_TOKEN','TOKEN_EXPIRED','USER_DISABLED','RESOURCE_EXHAUSTED','UNAVAILABLE','DEADLINE_EXCEEDED','NOT_FOUND','ABORTED','FAILED_PRECONDITION','INTERNAL','UNKNOWN: raw English secret']) {
    assert.doesNotMatch(firebaseErrorMessage(code), /raw English|secret|Error:|PERMISSION_DENIED/);
    assert.match(firebaseErrorMessage(code), /[äöüß]|Die |Der |Das |Firebase |E-Mail|Dieses /);
  }
  const client = createFirebaseProfileClient({ apiKey:'synthetic', projectId:'test-project', fetchImpl: async()=>({ok:false,status:403,json:async()=>({error:{status:'PERMISSION_DENIED',message:'Missing or insufficient permissions: secret'}})}) });
  await assert.rejects(client.signIn('test@example.invalid','synthetic-password'), /Zugriff auf dieses Profil abgelehnt/);

  let api, mode = 'success';
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../src/preload.js'),'utf8'), {
    require: () => ({contextBridge:{exposeInMainWorld(_name,value){api=value;}},ipcRenderer:{
      async invoke() {
        if(mode==='transport') throw new Error("Error invoking remote method 'test': English private detail");
        if(mode==='user') return {mischwerkUserError:'Die Datei wurde nicht gefunden.'};
        return {saved:true};
      },on(){},removeListener(){},
    }}),
  });
  let methods = 0;
  for (const [name, method] of Object.entries(api)) {
    if(name.startsWith('on')) continue;
    mode='success'; assert.equal((await method()).saved,true);
    mode='user'; await assert.rejects(method(), {message:'Die Datei wurde nicht gefunden.'});
    mode='transport'; await assert.rejects(method(), {message:'Die Verbindung zum Programm wurde unterbrochen. Bitte starte MischWerk Live Studio erneut.'});
    methods++;
  }
  console.log(JSON.stringify({localizedSystemErrors:10,localizedFirebaseErrors:true,allPreloadMethodsChecked:methods,unknownDetailsNotExposed:true,successfulResponsesUnchanged:true}));
});
