// Bündelt den verifizierten three.js-Renderer als klassisches, lokales Skript.
const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..', '..');
const source = path.join(root, 'project', 'src', 'client', 'games', 'schach', 'client', 'entry.js');
const output = path.join(root, 'project', 'src', 'client', 'games', 'schach', 'app', 'vendor', 'hog-chess-three.js');
esbuild.buildSync({ entryPoints:[source], outfile:output, bundle:true, format:'iife', globalName:'HogChessThreeBundle', target:['es2018'], minify:true, legalComments:'none' });
console.log('three.js-Bundle: ' + fs.statSync(output).size + ' Byte');
