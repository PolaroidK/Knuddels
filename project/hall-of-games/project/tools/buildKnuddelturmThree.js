// Bündelt den lokalen three.js-Renderer (Version aus package-lock) für Knuddelturm als klassisches Skript.
const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..', '..');
const source = path.join(root, 'project', 'src', 'client', 'games', 'knuddelturm', 'client', 'entry.js');
const output = path.join(root, 'project', 'src', 'client', 'games', 'knuddelturm', 'app', 'vendor', 'hog-knuddelturm-three.js');
fs.mkdirSync(path.dirname(output), { recursive:true });
esbuild.buildSync({ entryPoints:[source], outfile:output, bundle:true, format:'iife', globalName:'HogKnuddelturmThreeBundle', target:['es2018'], minify:true, legalComments:'none' });
console.log('Knuddelturm-three.js-Bundle: ' + fs.statSync(output).size + ' Byte');
