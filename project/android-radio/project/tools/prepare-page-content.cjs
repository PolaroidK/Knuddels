const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../firebase');
const source = fs.readFileSync(path.join(root, 'functions/content-contract.js'), 'utf8');
const header = '// Generiert aus functions/content-contract.js; nur dort bearbeiten.\n';
const outputs = [
  ['functions-read/content-contract.generated.js', header + source],
  ['hosting/preview/content-contract.generated.mjs', header + source.replace('module.exports =', 'export')],
];
for (const [relative, content] of outputs) {
  const file = path.join(root, relative);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content) throw new Error('Bitte node project/tools/prepare-page-content.cjs ausführen.');
  } else fs.writeFileSync(file, content);
}
