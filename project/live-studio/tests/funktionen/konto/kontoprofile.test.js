"use strict";
const test = require("node:test");
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const vm=require('node:vm');
const {createProfileStore}=require('../../../src/profile-store');
const {createSettingsStore}=require('../../../src/settings-store');
const {normalizeDuckingDb,normalizeNoiseReduction}=require('../../../src/microphone-settings');
const {sanitizePlaylistDefinitions}=require('../../../src/library-ipc');

async function run(){
  const base=path.resolve(__dirname, '../../../../../build/live-studio/test-work');
  await fs.mkdir(base,{recursive:true});
  const directory=await fs.mkdtemp(path.join(base,'account-profiles-'));
  try{
    const store=createProfileStore(directory);
    await store.initialize();
    const originalPath=store.getSettingsPath('default');
    const original=createSettingsStore(originalPath);
    const privateServer={username:'synthetischer-dj-a',passwordEncrypted:'synthetisch-privat-a',mountpoint:'/dj17'};
    await original.save({server:privateServer,serverProfiles:[privateServer],activeServerId:'default',
      microphone:{deviceId:'synthetisches-gerät',volume:1,ducking:.45,voiceProfile:'radio',hotkey:'F9'},
      library:{musicFolder:'C:\\Synthetische Musik',jingleFolder:'C:\\Synthetische Jingles',playlists:[],queue:['privat-a']}});
    const before=await fs.readFile(originalPath);
    const stopped=[];
    const maps=Array.from({length:4},()=>new Map([['alter-titel','synthetischer-pfad']]));
    const {createProfilesRuntime}=require('../../../src/main-profiles');
    const {createSettingsRuntime}=require('../../../src/main-settings');
    const settings=createSettingsRuntime({});settings.prepare();
    const profiles=createProfilesRuntime({
      settings,
      catalog:{setWatchedFolder:(kind,folder)=>stopped.push({kind,folder}),
        mediaFiles:maps[0],jingleFiles:maps[1],mediaCloudTrackIds:maps[2],jingleCloudTrackIds:maps[3]},
    }, {store});
    profiles.prepare();
    const context={scope:{selectAccountProfile:profiles.selectAccountProfile,
      readStoredSettings:profiles.readStoredSettings,saveStoredSettings:profiles.saveStoredSettings,
      id:()=>profiles.activeProfileId}};
    await context.scope.selectAccountProfile({uid:'dj-a',displayName:'DJ A'},{claimLegacy:true});
    assert.equal(context.scope.id(),'default');
    assert.deepEqual(await fs.readFile(originalPath),before,'eine vorhandene Sitzung übernimmt ihren Bestand ohne Änderung');
    await context.scope.selectAccountProfile({uid:'dj-b',displayName:'DJ B'});
    const betaId=context.scope.id();
    assert.notEqual(betaId,'default');
    const beta=await context.scope.readStoredSettings();
    assert.deepEqual(beta.server,{},'ein anderer DJ erhält keine vorherigen Sendezugänge');
    assert.equal(beta.serverProfiles,undefined);
    assert.deepEqual(beta.library.queue,[],'die vorige Warteschlange wird nicht übernommen');
    assert.equal(beta.library.musicFolder,'C:\\Synthetische Musik','der Musikordner dieses PCs bleibt verfügbar');
    assert.equal(beta.library.jingleFolder,'C:\\Synthetische Jingles');
    assert.equal(beta.microphone.deviceId,'system-default');
    assert.ok(maps.every(map=>map.size===0),'alte Titelzuordnungen werden beim Kontowechsel verworfen');
    assert.deepEqual(stopped,[{kind:'music',folder:null},{kind:'jingles',folder:null}]);
    assert.deepEqual(await fs.readFile(originalPath),before,'der bisherige persönliche Bestand bleibt erhalten');
    await context.scope.saveStoredSettings({server:{username:'synthetischer-dj-b',passwordEncrypted:'synthetisch-privat-b'}});
    await context.scope.selectAccountProfile({uid:'dj-a',displayName:'DJ A'});
    assert.equal(context.scope.id(),'default');
    assert.deepEqual((await context.scope.readStoredSettings()).server,privateServer,'der erste DJ erhält seinen eigenen lokalen Zugang zurück');
    await context.scope.selectAccountProfile({uid:'dj-b',displayName:'DJ B'});
    assert.equal(context.scope.id(),betaId);
    assert.equal((await context.scope.readStoredSettings()).server.username,'synthetischer-dj-b');

    const restored=createProfileStore(directory);
    assert.equal((await restored.activateFirebaseAccount('radio-mischwerk','dj-a')).activeProfileId,'default','die Zuordnung übersteht einen Neustart');
    const otherProject=await restored.activateFirebaseAccount('anderes-projekt','dj-a');
    assert.notEqual(otherProject.activeProfileId,'default','gleichlautende Kontokennungen verschiedener Projekte bleiben getrennt');
    const concurrent=await Promise.all(['dj-c','dj-d'].map(uid=>restored.activateFirebaseAccount('radio-mischwerk',uid)));
    assert.notEqual(concurrent[0].activeProfileId,concurrent[1].activeProfileId);
    const registry=await restored.initialize();
    assert.equal(new Set(registry.profiles.map(profile=>profile.id)).size,registry.profiles.length);
    const registryPath=path.join(directory,'profiles.json');
    const registryBefore=await fs.readFile(registryPath);
    await assert.rejects(restored.activateFirebaseAccount('../fremd','dj-e'),/zugeordnet/);
    await assert.rejects(restored.activateFirebaseAccount('radio-mischwerk',''),/zugeordnet/);
    assert.deepEqual(await fs.readFile(registryPath),registryBefore);

    const signedOutDirectory=path.join(directory,'ohne-bestehende-sitzung');
    const signedOut=createProfileStore(signedOutDirectory);
    await signedOut.initialize();
    const unknownPath=signedOut.getSettingsPath('default');
    await createSettingsStore(unknownPath).save({server:privateServer});
    const newAccount=await signedOut.activateFirebaseAccount('radio-mischwerk','anderer-dj');
    assert.notEqual(newAccount.activeProfileId,'default','ohne bestehende Sitzung darf ein neuer DJ kein ungebundenes Altprofil beanspruchen');
    assert.equal(newAccount.profiles.find(profile=>profile.id==='default').firebaseUid,undefined);
    assert.deepEqual((await createSettingsStore(unknownPath).read()).server,privateServer);

    console.log(JSON.stringify({actualMainProfileSwitch:true,restoredSessionPreservesLegacy:true,
      differentDjHasNoPreviousCredentials:true,queueIsolated:true,localFoldersAvailable:true,
      returnRestoresOwnCredentials:true,restartPreservesBinding:true,projectScopedAccounts:true,
      concurrentBindingsPreserved:true,unknownLegacyProfileProtected:true},null,2));
  }finally{
    if(!directory.startsWith(base+path.sep))throw new Error('Ungültiger isolierter Prüfpfad.');
    await fs.rm(directory,{recursive:true,force:true});
  }
}
test("Kontoprofile bleiben getrennt und verwerfen fremde verspätete Antworten", run);
