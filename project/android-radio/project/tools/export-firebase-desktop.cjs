const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../..');
// Aufruf: node project/tools/export-firebase-desktop.cjs <absoluter Auslieferungsordner> --version <Version>
// Die Dienste haben keine eigene Versionsquelle im Code; die bestätigte Auslieferungsversion ist deshalb Pflichtargument.
const destination = process.argv[2];
if (!destination || !path.isAbsolute(destination)) throw Error('Ein absoluter bestätigter Auslieferungsordner ist erforderlich.');
const versionIndex = process.argv.indexOf('--version');
const version = versionIndex > 2 ? process.argv[versionIndex + 1] : undefined;
if (!/^\d+(\.\d+){1,2}$/.test(version || '')) throw Error('Die bestätigte Auslieferungsversion ist als --version <Version> erforderlich, etwa --version 1.0.');
const config = JSON.parse(fs.readFileSync(path.join(root, 'project/firebase/firebase.json'), 'utf8'));
const codebase = config.functions.find(value => value.codebase === 'desktop-admin');
const work = path.join(root, '../../build/android-radio/firebase-desktop-export'); fs.mkdirSync(work, { recursive: true });
const target = path.join(work, `Radio-MischWerk-Firebase_${version}.zip`);
const payload = { config: { functions: [codebase], firestore: config.firestore, storage: config.storage },
  guide: `# Radio MischWerk – Firebase-Musikdienste ${version}\n\n`
    + 'Geprüfter Bereitstellungsstand für die bestehende Codebase desktop-admin und ihre gemeinsamen Regeln. '
    + 'Benötigt Node.js 22, npm und berechtigten Zugriff auf das bestehende Projekt radio-mischwerk. '
    + 'Schlüsselwerte sind nicht enthalten; ACOUSTID_APPLICATION_KEY muss bereits geschützt in Secret Manager verfügbar sein.\n\n'
    + 'Abhängigkeiten: npm ci --prefix functions-desktop\n\n'
    + 'Firebase CLI wie geprüft: npx --package firebase-tools@15.37.0 firebase\n\n'
    + 'Lookup gezielt bereitstellen: npx --package firebase-tools@15.37.0 firebase deploy --only functions:desktop-admin:lookupMusicFingerprint --project radio-mischwerk --non-interactive\n\n'
    + 'Die übrigen Desktop-Functions und Regeln nur im jeweils beauftragten abgestimmten Umfang bereitstellen. '
    + 'Dieses Paket enthält keine Homepage, Android-App, anderen Codebases, Anmeldungen, Musikdateien oder Geheimniswerte. '
    + 'Die vollständigen Entwicklungsquellen und Prüfwege bleiben im Repository.\n' };
const program = [
  'import sys,json,pathlib,zipfile',
  'root=pathlib.Path(sys.argv[1]); target=pathlib.Path(sys.argv[2]); extra=json.loads(sys.stdin.read())',
  'source=root/"project/firebase"; directory=source/"functions-desktop"',
  'files=sorted(p for p in directory.iterdir() if p.is_file() and (p.suffix==".js" or p.name in ("package.json","package-lock.json")))',
  'with zipfile.ZipFile(target,"w",zipfile.ZIP_DEFLATED) as z:',
  ' for p in files: z.write(p,"functions-desktop/"+p.name)',
  ' for name in ("firestore.rules","storage.rules","firestore.indexes.json"): z.write(source/name,name)',
  ' z.writestr("firebase.json",json.dumps(extra["config"],ensure_ascii=False,indent=2)+"\\n")',
  ' z.writestr("DEPLOYMENT.md",extra["guide"])',
  'with zipfile.ZipFile(target) as z:',
  ' assert z.testzip() is None',
  ' for p in files: assert z.read("functions-desktop/"+p.name)==p.read_bytes()',
  ' for name in ("firestore.rules","storage.rules","firestore.indexes.json"): assert z.read(name)==(source/name).read_bytes()',
  ' assert not any(pathlib.PurePosixPath(n).name.startswith(".env") or pathlib.PurePosixPath(n).name==".secret.local" for n in z.namelist())',
  ' print(json.dumps({"runtimeFiles":len(files),"archiveFiles":len(z.namelist()),"verified":True}))',
].join('\n');
const verified = JSON.parse(execFileSync('python', ['-c', program, root, target], { input: JSON.stringify(payload), encoding: 'utf8' }));
fs.mkdirSync(destination, { recursive: true }); const final = path.join(destination, path.basename(target));
fs.copyFileSync(target, final);
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if (digest(target) !== digest(final)) throw Error('Die Auslieferungskopie weicht ab.');
const result = { ...verified, output: final, sha256: digest(final), secretsIncluded: false };
fs.writeFileSync(path.join(work, 'verification.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
