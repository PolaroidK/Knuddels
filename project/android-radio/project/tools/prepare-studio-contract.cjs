const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../firebase');
const modules = ['studio-contract', 'studio-access', 'studio-broadcast', 'studio-queue', 'studio-migration', 'studio-invalidation'];
for (const name of modules) {
  const source = fs.readFileSync(path.join(root, 'functions', name + '.js'));
  for (const codebase of ['functions-publish', ...(['studio-contract', 'studio-queue', 'studio-access'].includes(name) ? ['functions-read'] : []),
    ...(name === 'studio-invalidation' ? ['functions-desktop'] : [])]) {
    const target = path.join(root, codebase, name + '.js');
    if (process.argv.includes('--check')) {
      if (!fs.existsSync(target) || !source.equals(fs.readFileSync(target))) throw Error('Studio-Vertrag weicht ab: ' + target);
    } else fs.writeFileSync(target, source);
  }
}
console.log('Gemeinsame Studio-Vertragsmodule bytegleich.');
