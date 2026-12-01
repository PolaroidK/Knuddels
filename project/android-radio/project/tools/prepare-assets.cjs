// Führende Quellen unter project/assets; nur technische Zielkopien erzeugen.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const directory = path.join(root, 'project/assets');
const { assets } = require('../assets/manifest.json');

function confined(relative, base = root) {
  const full = path.resolve(base, relative);
  if (!full.startsWith(base + path.sep)) throw new Error(`Ungültiger Ressourcenpfad: ${relative}`);
  return full;
}

function prepare(mode) {
  let checked = 0;
  const targets = new Set();
  for (const asset of assets) {
    const source = confined(asset.source, directory);
    const bytes = fs.readFileSync(source);
    if (!/^(logos|icons|backgrounds|fonts|team|licenses)\/[A-Za-z0-9_.-]+$/.test(asset.source)) {
      throw new Error(`Nicht zugeordnete Ressource: ${asset.source}`);
    }
    for (const target of asset.targets) {
      if (targets.has(target)) throw new Error(`Doppeltes Ressourcenziel: ${target}`);
      targets.add(target);
      const web = /^project\/firebase\/hosting\/(preview|public)\/assets\/[A-Za-z0-9_.-]+$/.test(target);
      const native = /^build\/(design|player-ui)\/generated\/shared-(res|assets)\//.test(target);
      if (!web && !native) throw new Error(`Nicht erlaubtes Ressourcenziel: ${target}`);
      const selected = mode === '--web' ? web : mode === '--design' ? target.startsWith('build/design/')
        : mode === '--player-ui' ? target.startsWith('build/player-ui/') : web;
      if (!selected) continue;
      const buildRoot = path.resolve(root, '../../build/android-radio');
      const output = native ? confined(target.slice('build/'.length), buildRoot) : confined(target);
      if (mode === '--check') {
        if (!fs.existsSync(output) || !bytes.equals(fs.readFileSync(output))) {
          throw new Error(`Ressource weicht von ihrer führenden Quelle ab: ${target}`);
        }
      } else if (!fs.existsSync(output) || !bytes.equals(fs.readFileSync(output))) {
        fs.mkdirSync(path.dirname(output), { recursive: true });
        fs.writeFileSync(output, bytes);
      }
      checked++;
    }
  }
  console.log(`${assets.length} führende Ressourcen, ${checked} technische Ziele ${mode === '--check' ? 'geprüft' : 'bereitgestellt'}.`);
}

if (require.main === module) {
  const mode = process.argv[2];
  if (!['--check', '--web', '--design', '--player-ui'].includes(mode)) throw new Error('Modus --check, --web, --design oder --player-ui erforderlich.');
  prepare(mode);
}
module.exports = { prepare };
