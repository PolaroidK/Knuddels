// Paketbau-Fixture: Projekt- und Uploadkopie des Arbeitsbestands mit stimmigen Manifesten unter build/mischwerk/test-temp/.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { tempDir } = require('../../../../../tools/testing/paths.cjs');
const { createDelivery } = require('../../tools/build/prepare-upload.cjs');
const { runtimeFiles, isBinary } = require('../../tools/checks/lengths.cjs');
const { manifestGroups } = require('../../tools/lib/upload-manifests.cjs');
function fixture(t, bundled = false) {
  const base = tempDir('mischwerk', { t, prefix: 'uploadpruefung-' });
  const project = path.join(base, 'PROJEKT'), upload = path.join(base, 'UPLOAD');
  const source = path.resolve(__dirname, '../..');
  fs.mkdirSync(path.join(project, 'deployment'), { recursive:true });
  fs.cpSync(path.join(source, 'app'), path.join(project, 'app'), { recursive:true });
  fs.cpSync(path.join(source, 'app'), path.join(upload, 'MischWerk'), { recursive:true });
  fs.copyFileSync(path.join(source, 'package.json'), path.join(project, 'package.json'));
  fs.writeFileSync(path.join(project, 'deployment/live.json'), JSON.stringify({ localUploadRoot:upload }));
  const folder = path.join(project, 'deployment', 'manifests');
  fs.cpSync(path.join(source, 'deployment', 'manifests'), folder, { recursive:true,
    filter:file => fs.statSync(file).isDirectory() || file.endsWith('.json') });
  const file = path.join(folder, 'manifest-live.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifest.delivery = 'upload-directory'; manifest.bundled = bundled; manifest.localUploadRoot = upload;
  manifest.localUploadDirectory = path.join(upload, 'MischWerk');
  const delivery = bundled ? createDelivery(project) : new Map();
  const files = bundled ? [...delivery.keys()] : runtimeFiles;
  for (const [relative, bytes] of delivery) fs.writeFileSync(path.join(upload, 'MischWerk', relative), bytes);
  for (const relative of runtimeFiles.filter(file => !files.includes(file))) fs.unlinkSync(path.join(upload, 'MischWerk', relative));
  // Die Fixture gehört zum gerade getesteten Quellstand, nicht zum vorherigen Upload.
  const release = JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8'));
  manifest.version = release.version; manifest.buildNumber = release.buildNumber;
  const digest = input => crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex').toUpperCase();
  const groups=manifestGroups(files,isBinary);
  manifest.fileManifests=Object.keys(groups).map(name=>({path:name}));
  for(const part of manifest.fileManifests){
    const partFile=path.join(folder,part.path);
    const data={};
    data.version=manifest.version;
    data.buildNumber=manifest.buildNumber;
    data.files=groups[part.path].map(file=>({path:'MischWerk/'+file}));
    part.fileCount=data.files.length;
    for(const entry of data.files){
      const input=path.join(upload,entry.path);
      entry.bytes=fs.statSync(input).size;entry.sha256=digest(input);
    }
    fs.writeFileSync(partFile,JSON.stringify(data)+'\n');
    part.bytes=fs.statSync(partFile).size;part.sha256=digest(partFile);
  }
  manifest.fileCount=manifest.fileManifests.reduce((total,part)=>total+part.fileCount,0);
  fs.writeFileSync(file, JSON.stringify(manifest));
  return { project, upload };
}
module.exports = { fixture };
