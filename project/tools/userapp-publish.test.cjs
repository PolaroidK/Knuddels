'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inventory } = require('./userapp-inventory.cjs');
const { publish } = require('./userapp-publish.cjs');

test('Freigabe beschreibt den vollständig bereitgestellten Uploadstand', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-publish-'));
  try {
    const input = path.join(root, 'build'), releases = path.join(root, 'releases');
    fs.mkdirSync(input); fs.writeFileSync(path.join(input, 'main.js'), 'synthetisch');
    const result = publish(input, releases, { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 1 });
    const approval = JSON.parse(fs.readFileSync(result.approval, 'utf8'));
    assert.equal(approval.appName, 'OnlyMen');
    assert.equal(approval.appVersion, '1.0');
    assert.equal(approval.buildNumber, 1);
    assert.ok(approval.releaseId);
    assert.deepEqual(approval.files, inventory(result.target));
    assert.deepEqual(approval.files, inventory(input));
    assert.equal(result.approval, path.join(releases, '.freigaben', 'OnlyMen.json'));
    fs.writeFileSync(path.join(input, 'main.js'), 'neuer Stand');
    const updated = publish(input, releases, { appName: 'OnlyMen', appVersion: '1.1', buildNumber: 2 });
    const next = JSON.parse(fs.readFileSync(updated.approval, 'utf8'));
    assert.notEqual(next.releaseId, approval.releaseId);
    assert.deepEqual(next.files, inventory(updated.target));
    assert.equal(fs.readFileSync(path.join(updated.target, 'main.js'), 'utf8'), 'neuer Stand');
    assert.deepEqual(fs.readdirSync(releases).filter(name => name.startsWith('.userapp-')), [], 'Arbeitsordner werden direkt gelöscht.');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('Gesperrte oder ungültige Bereitstellung erhält den vorherigen Stand', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-publish-'));
  try {
    const input = path.join(root, 'build'), releases = path.join(root, 'releases');
    fs.mkdirSync(input); fs.writeFileSync(path.join(input, 'main.js'), 'alt');
    const old = publish(input, releases, { appName: 'Michasecke', appVersion: '1.0', buildNumber: 1 });
    const before = fs.readFileSync(old.approval);
    fs.writeFileSync(path.join(input, 'main.js'), 'neu');
    const lock = path.join(releases, '.freigaben', '.Michasecke.lock');
    fs.writeFileSync(lock, 'belegt');
    assert.throws(() => publish(input, releases, { appName: 'Michasecke', appVersion: '1.0', buildNumber: 1 }));
    assert.deepEqual(fs.readFileSync(old.approval), before);
    assert.equal(fs.readFileSync(path.join(old.target, 'main.js'), 'utf8'), 'alt');
    assert.equal(fs.readFileSync(lock, 'utf8'), 'belegt');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('Ein fremder oder veränderter Uploadordner wird nicht überschrieben', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-publish-'));
  try {
    const input = path.join(root, 'build'), releases = path.join(root, 'releases');
    fs.mkdirSync(input); fs.writeFileSync(path.join(input, 'main.js'), 'neu');
    fs.mkdirSync(path.join(releases, 'OnlyMen'), { recursive: true });
    fs.writeFileSync(path.join(releases, 'OnlyMen', 'fremd.txt'), 'erhalten');
    const metadata = { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 1 };
    assert.throws(() => publish(input, releases, metadata), /unvollständig/);
    assert.equal(fs.readFileSync(path.join(releases, 'OnlyMen', 'fremd.txt'), 'utf8'), 'erhalten');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
