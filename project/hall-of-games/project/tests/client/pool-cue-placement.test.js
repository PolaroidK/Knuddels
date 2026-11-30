const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
test('verankert die sichtbare Köspitze mittig hinter der Weißen', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'client');
  const styles = fs.readFileSync(path.join(root, 'styles', 'pool', 'pool-table.css'), 'utf8');
  const cue = fs.readFileSync(path.join(root, 'app', 'pool', 'pool-cue-renderer.js'), 'utf8');
  assert.match(styles, /\.pool-cue\{[^}]*width:42%;height:auto;aspect-ratio:800\/267;transform:rotate\(var\(--cue-angle\)\);transform-origin:98\.625% 48\.13%;background-size:100% 100%;background-position:center\}/);
  assert.match(cue, /cueGap = geometry\.radius \/ geometry\.image\.scale/);
  assert.match(cue, /tipX = .* - direction\.x \* cueGap/);
  assert.match(cue, /cueX = tipX - cueLength \* \.98625/);
  assert.match(cue, /cueY = tipY - cueHeight \* \.4813/);
});
