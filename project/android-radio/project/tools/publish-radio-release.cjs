const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

function sameAssets(release, expected) {
  return Array.isArray(release?.assets) && release.assets.length === Object.keys(expected).length
    && new Set(release.assets.map(asset=>asset.name)).size === release.assets.length
    && release.assets.every(asset=>Object.hasOwn(expected,asset.name) && expected[asset.name] === asset.digest);
}
function planRelease(previous, {commit,assets,remoteTagCommit}) {
  if (remoteTagCommit !== commit) throw new Error('Der GitHub-Tag zeigt nicht auf den geprüften Commit.');
  if (!previous) return 'create';
  if (sameAssets(previous,assets)) return 'unchanged';
  throw new Error('Der vorhandene Release weicht vom geprüften Stand ab und bleibt geschützt.');
}
function main() {
  const {GITHUB_REPOSITORY:repository,GITHUB_SHA:commit,VERSION:version}=process.env;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository||'') || !/^[a-f0-9]{40}$/.test(commit||'')
      || !/^\d+\.\d+$/.test(version||'')) throw new Error('Der geprüfte Release-Kontext fehlt.');
  const root=path.resolve(__dirname,'../..');
  const names=[`Radio-MischWerk_${version}_APP.apk`,`Radio-MischWerk_${version}_WATCH.apk`];
  const files=names.map(name=>path.join(root,'../../build/android-radio/github-assets',name));
  const assets=Object.fromEntries(files.map((file,index)=>[names[index],'sha256:'+createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
  const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const tag = 'android-radio/v' + version;
  if (process.env.GITHUB_REF_NAME !== tag) throw new Error('Version und Radio-Tag stimmen nicht überein.');
  const resolvedTag = execFileSync('git', ['rev-parse', 'refs/tags/' + tag + '^{commit}'],
    { cwd: root, encoding: 'utf8' }).trim();
  if (resolvedTag !== commit) throw new Error('Der Radio-Tag zeigt nicht auf den geprüften Commit.');
  const route=`repos/${repository}/releases/tags/${encodeURIComponent(tag)}`;
  let previous;
  try { previous=JSON.parse(gh('api',route)); }
  catch(error) { if (!/HTTP 404/.test(String(error.stderr))) throw new Error('Der vorhandene Release konnte nicht sicher gelesen werden.'); }
  const readRemoteTagCommit = () => {
    const ref = JSON.parse(gh('api', `repos/${repository}/git/ref/tags/${encodeURIComponent(tag)}`));
    let remoteObject = ref.object;
    if (remoteObject?.type === 'tag') {
      remoteObject = JSON.parse(gh('api', `repos/${repository}/git/tags/${remoteObject.sha}`)).object;
    }
    return remoteObject?.type === 'commit' ? remoteObject.sha : null;
  };
  const plan=planRelease(previous,{commit,assets,remoteTagCommit:readRemoteTagCommit()});
  const notes=path.join(root,'project/docs/RELEASE_NOTES.md');
  if (plan === 'create') {
    const options = ['--verify-tag', '--repo', repository,
      '--title', 'Radio MischWerk ' + version, '--notes-file', notes];
    if (version === '1.0') options.push('--prerelease');
    gh('release', 'create', tag, ...files, ...options);
  }
  const verified=JSON.parse(gh('api',route));
  if (readRemoteTagCommit() !== commit || !sameAssets(verified,assets)
      || (previous && verified.id !== previous.id)) throw new Error('Der abschließende Release-Dateiabgleich ist fehlgeschlagen.');
  console.log(JSON.stringify({releaseVerified:true,tag:tag,commit,assets,previousReleasePreserved:!!previous}));
}
if(require.main===module)try{main();}catch(error){console.error(error.message);process.exitCode=1;}
module.exports={planRelease,sameAssets};
