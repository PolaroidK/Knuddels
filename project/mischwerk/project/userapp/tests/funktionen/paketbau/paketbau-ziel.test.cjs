// Uploadziel und Freigabe: Desktop-Standardziel, persönlicher Ordner nur per lokaler Einstellung, Freigabe nur für das geprüfte Paket.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { tempDir } = require('../../../../../../tools/testing/paths.cjs');
const { createDelivery } = require('../../../tools/build/prepare-upload.cjs');
const { desktopUploadRoot, resolveUploadRoot, resolveUploadLocation } = require('../../../tools/lib/upload-path.cjs');
const { fixture } = require('../../hilfen/paketbau.fixture.cjs');
test('Verbindlicher Uploadpfad verwendet jeden Nutzerdesktop einschließlich umgeleitetem Desktop ohne Rückfrage', () => {
  const live = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../deployment/live.json'), 'utf8'));
  assert.equal(live.localUploadRoot, desktopUploadRoot);
  for (const desktop of ['C:/Users/Yves/Desktop', 'C:/Users/alexk/Desktop', 'C:/Users/Hans/Desktop', 'D:/OneDrive/Büro/Desktop']) {
    const folder = path.resolve(desktop);
    assert.equal(resolveUploadRoot(live.localUploadRoot, () => folder), path.join(folder, 'MischWerk', 'UPLOAD'));
  }
  assert.throws(() => resolveUploadRoot('desktop:anderer-ordner'), /Absoluter lokaler Uploadpfad/);
  assert.throws(() => resolveUploadRoot(desktopUploadRoot, () => ''), /Absoluter Desktopordner/);
});
test('Persönlicher Uploadordner gilt nur mit lokaler Einstellung und erhält auf anderen PCs das Desktopziel', t => {
  const base = tempDir('mischwerk', { t, prefix: 'uploadziel-' });
  const settingsFile = path.join(base, 'build.json'), directory = path.join(base, 'Knuddels User Apps', 'MischWerk');
  fs.writeFileSync(settingsFile, JSON.stringify({schemaVersion:1,uploadDirectory:directory}));
  const desktop = () => path.join(base, 'Anderer PC', 'Desktop');
  assert.deepEqual(resolveUploadLocation(desktopUploadRoot, 'MischWerk', {settingsFile,desktop}),
    {root:directory,directory,direct:true});
  fs.writeFileSync(settingsFile, JSON.stringify({schemaVersion:1,uploadDirectory:directory,approvalAppVersion:'0.1'}));
  assert.equal(resolveUploadLocation(desktopUploadRoot, 'MischWerk', {settingsFile,desktop}).approvalAppVersion, '0.1');
  const standard = path.join(desktop(), 'MischWerk', 'UPLOAD');
  assert.deepEqual(resolveUploadLocation(desktopUploadRoot, 'MischWerk', {settingsFile:path.join(base,'nicht-vorhanden.json'),desktop}),
    {root:standard,directory:path.join(standard,'MischWerk'),direct:false});
  const isolated = path.join(base, 'UPLOAD');
  assert.equal(resolveUploadLocation(isolated, 'MischWerk', {settingsFile,desktop}).directory, path.join(isolated,'MischWerk'));
  for (const settings of [{schemaVersion:2,uploadDirectory:directory},{schemaVersion:1,uploadDirectory:'relativ'},
      {schemaVersion:1,uploadDirectory:path.parse(directory).root}]) {
    fs.writeFileSync(settingsFile, JSON.stringify(settings));
    assert.throws(() => resolveUploadLocation(desktopUploadRoot, 'MischWerk', {settingsFile,desktop}));
  }
  fs.writeFileSync(settingsFile, '{ungültig');
  assert.throws(() => resolveUploadLocation(desktopUploadRoot, 'MischWerk', {settingsFile,desktop}), SyntaxError);
});
test('Externe Freigabe entspricht MyChannel Deploy und erhält bei Fehlern die bisherige Freigabe', t => {
  const f = fixture(t, true), directory = path.join(f.upload, 'MischWerk');
  const {writeUploadApproval} = require('../../../tools/lib/upload-approval.cjs');
  const release = {...JSON.parse(fs.readFileSync(path.join(f.project,'package.json'),'utf8')),appName:'MischWerk'};
  const delivery = createDelivery(f.project);
  const file = writeUploadApproval(directory, release, delivery, '0.1');
  const bytes = fs.readFileSync(file), approval = JSON.parse(bytes);
  assert.equal(path.relative(directory,file).startsWith('..'),true,'Freigabe liegt außerhalb der Uploaddateien');
  assert.equal(approval.schemaVersion,1);assert.equal(approval.appName,'MischWerk');
  assert.equal(approval.appVersion,'0.1');assert.equal(approval.buildNumber,release.buildNumber);
  assert.match(approval.releaseId,/^[0-9a-f-]{36}$/);
  assert.deepEqual(approval.files.map(row=>row.path),[...delivery.keys()].sort());
  for(const row of approval.files){
    const actual = fs.readFileSync(path.join(directory,row.path));
    assert.equal(row.size,actual.length);assert.equal(row.sha256,crypto.createHash('sha256').update(actual).digest('hex'));
  }
  assert.match(fs.readFileSync(path.join(directory,'app.config'),'utf8'),new RegExp('appVersion = '+release.version.replaceAll('.','\\.')));
  assert.deepEqual(fs.readdirSync(directory).sort(),['app.config','main.js','server','www']);
  fs.appendFileSync(path.join(directory,'main.js'),'\n');
  assert.throws(()=>writeUploadApproval(directory,release,delivery,'0.1'),/geprüften Paket/);
  assert.deepEqual(fs.readFileSync(file),bytes,'Fehlgeschlagener Abgleich ersetzt keine Freigabe');
  assert.deepEqual(fs.readdirSync(path.dirname(file)),['MischWerk.json']);
});
