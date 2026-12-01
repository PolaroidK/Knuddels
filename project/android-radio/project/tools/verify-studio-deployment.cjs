'use strict';
// Reiner Verwaltungs-/Quellarchivabgleich. Keine Function-Aufrufe oder Datenänderungen.
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { connectProduction } = require('./studio-operator-cloud.cjs');
const { deploymentInventory, REQUIRED_FUNCTIONS } = require('./studio-operator-inventory.cjs');
const { codeDigest } = require('./studio-operator.cjs');
const C = require('../firebase/functions/studio-contract');
async function verifyHosting(connection) {
  const base = 'https://firebasehosting.googleapis.com/v1beta1/';
  const releases = await connection.request(base + 'sites/radio-mischwerk/releases?pageSize=5');
  const release = releases?.releases?.[0], name = release?.version?.name;
  if (!/^sites\/radio-mischwerk\/versions\/[A-Za-z0-9_-]+$/.test(name) || release.type !== 'DEPLOY') throw Error('hosting_release_unverified');
  const files = []; let pageToken;
  do {
    const url = new URL(base + name + '/files'); url.searchParams.set('pageSize', '1000');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const result = await connection.request(url.href); files.push(...(result?.files ?? [])); pageToken = result?.nextPageToken;
  } while (pageToken);
  const root = path.resolve(__dirname, '../firebase/hosting/public');
  const generated = new Set(['/__/firebase/init.js', '/__/firebase/init.json']);
  for (const file of files) {
    if (generated.has(file.path)) continue;
    const local = path.resolve(root, '.' + file.path), relative = path.relative(root, local);
    if (relative.startsWith('..') || path.isAbsolute(relative) || !fs.existsSync(local)
        || C.hash(require('node:zlib').gzipSync(fs.readFileSync(local), { level: 9 })) !== file.hash) throw Error('hosting_source_differs');
  }
  if (!files.length) throw Error('hosting_files_missing');
  const latest = await connection.request(base + 'sites/radio-mischwerk/releases?pageSize=1');
  if (latest?.releases?.[0]?.version?.name !== name) throw Error('hosting_release_changed');
  return { verified: true, sourceFiles: files.filter(x => !generated.has(x.path)).length,
    firebaseGeneratedFiles: files.filter(x => generated.has(x.path)).length, releaseTime: release.releaseTime, versionHash: C.hash(name) };
}
const folders = { studioBroadcastAction: 'functions-publish', studioWishAction: 'functions-publish', publishKnuddelsState: 'functions-publish',
  forwardLiveStudioWishes: 'functions-publish', getPublicStationState: 'functions-read', getWishboxStatus: 'functions-read', getWishStatus: 'functions-read',
  submitWish: 'functions', getScheduleEditorAccess: 'functions', submitModeratorChange: 'functions', manageAccountPermissions: 'functions-desktop', listDjAccounts: 'functions-desktop' };
async function main() {
  const connection = await connectProduction();
  try {
    const before = await deploymentInventory(connection), verified = [];
    if (before.unavailable.length || before.functions.missingRequired.length) throw Error('deployment_incomplete');
    for (const id of REQUIRED_FUNCTIONS) {
      const source = await connection.readSourceArchive(id), folder = path.resolve(__dirname, '../firebase', folders[id]);
      const program = [
        'import sys,io,zipfile,pathlib,hashlib,json',
        'root=pathlib.Path(sys.argv[1]); z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
        'files=sorted(p for p in root.iterdir() if p.is_file() and (p.suffix==".js" or p.name in ("package.json","package-lock.json")))',
        'members={n.lstrip("./"):n for n in z.namelist()}',
        'matched=all(p.name in members and z.getinfo(members[p.name]).file_size<8000000 and z.read(members[p.name])==p.read_bytes() for p in files)',
        'print(json.dumps({"runtimeFiles":len(files),"matched":matched}))',
      ].join('\n');
      const result = spawnSync('python', ['-c', program, folder], { input: source.bytes, maxBuffer: 100000, windowsHide: true });
      if (result.status !== 0) throw Error('archive_comparison_unavailable');
      const match = JSON.parse(result.stdout.toString());
      if (!match.matched) throw Error('deployed_source_differs');
      const actual = before.functions.items.find(x => x.id === id);
      if (actual.updateTime !== source.metadata.updateTime || actual.sourceReferenceHash !== C.digest(source.metadata.buildConfig.source)) throw Error('deployment_changed');
      verified.push({ id, updateTime: actual.updateTime, sourceReferenceHash: actual.sourceReferenceHash,
        runtimeFiles: match.runtimeFiles, archiveHash: C.hash(source.bytes) });
    }
    const hosting = await verifyHosting(connection);
    const after = await deploymentInventory(connection);
    if (C.digest(before.functions) !== C.digest(after.functions) || !after.rules.matchesLocal) throw Error('deployment_changed_or_rules_differ');
    const deploymentReady = after.indexes.every(x => x.state === 'READY') && after.ttl.every(x => x.state === 'ACTIVE');
    const result = { schemaVersion: 1, environment: 'production', projectId: connection.actor.projectId, projectNumber: connection.actor.projectNumber,
      sourceDigest: codeDigest(), checkedAt: Date.now(), handlerBodiesVerified: true, deploymentReady, functions: verified, hosting, metadata: after };
    const destination = path.resolve(__dirname, '../../../../build/android-radio/studio-v2-deployment'); fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(path.join(destination, 'verified.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify({ projectId: result.projectId, totalFunctions: after.functions.total, verifiedHandlers: verified.length,
      rulesMatch: after.rules.matchesLocal, hosting, indexesReady: after.indexes.every(x => x.state === 'READY'),
      ttlActive: after.ttl.every(x => x.state === 'ACTIVE'), currentState: after.currentState }));
  } finally { await connection.close(); }
}
if (require.main === module) main().catch(error => {
  const code = error.code ?? error.message;
  console.error(JSON.stringify({ error: /^[a-z][a-z0-9_]{1,80}$/.test(code) ? code : 'deployment_verification_unavailable' })); process.exitCode = 1;
});
