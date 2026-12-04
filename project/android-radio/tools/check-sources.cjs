const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const firebase = path.resolve(__dirname, '../firebase');
let checked = 0;
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (['node_modules', '.firebase', 'assets'].includes(entry.name)) continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (/\.(js|cjs|mjs)$/.test(file)) {
      const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
      if (result.status !== 0) process.exit(result.status ?? 1);
      checked++;
    } else if (entry.name.endsWith('.json')) {
      JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      checked++;
    } else if (entry.name.endsWith('.html')) {
      const html = fs.readFileSync(file, 'utf8');
      for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/\bsrc\s*=/.test(match[1]) || !match[2].trim()) continue;
        const result = spawnSync(process.execPath, ['--check', '--input-type=' +
          (/type\s*=\s*["']module["']/.test(match[1]) ? 'module' : 'commonjs')],
          { input: match[2], stdio: ['pipe', 'inherit', 'inherit'] });
        if (result.status !== 0) process.exit(result.status ?? 1);
      }
      checked++;
    }
  }
}
walk(firebase);
walk(__dirname);
console.log(`${checked} Firebase-/Web-/Werkzeugdateien syntaktisch geprüft.`);
