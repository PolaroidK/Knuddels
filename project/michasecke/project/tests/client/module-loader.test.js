'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repositoryRoot = path.resolve(__dirname, '..', '..', '..');
const clientRoot = path.join(repositoryRoot, 'project', 'src', 'client');
const packageVersion = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'project', 'package.json'), 'utf8')).version.replace(/\.0$/, '');
const appended = [];
const document = {
  createElement: name => ({ name }),
  body: {
    appendChild: script => {
      appended.push(script);
      if (script.onload) script.onload();
    }
  }
};

vm.runInNewContext(fs.readFileSync(path.join(clientRoot, 'app', 'module-loader.js'), 'utf8'), { document });

assert.strictEqual(appended.length, 33);
assert.strictEqual(appended[0].src, `state/panel-state.js?v=${packageVersion}`);
assert.strictEqual(appended[2].src, `app/channel-theme.js?v=${packageVersion}`);
assert.strictEqual(appended[appended.length - 1].src, `app/bootstrap.js?v=${packageVersion}`);
assert(appended.every(script => script.name === 'script' && script.async === false));
assert.strictEqual(new Set(appended.map(script => script.src)).size, appended.length);
assert(appended.every(script => script.src.endsWith(`?v=${packageVersion}`)), 'Alle Headerbar-Module benötigen die aktuelle Ladeversion.');

appended.length = 0;
vm.runInNewContext(fs.readFileSync(path.join(clientRoot, 'app', 'overlay-module-loader.js'), 'utf8'), { document });
assert.strictEqual(appended.length, 23);
assert.strictEqual(appended[appended.length - 1].src, `app/overlay-bootstrap.js?v=${packageVersion}`);
assert(appended.every(script => script.name === 'script' && script.async === false));
assert(appended.every(script => script.src.endsWith(`?v=${packageVersion}`)), 'Alle Overlay-Module benötigen die aktuelle Ladeversion.');
assert.strictEqual(new Set(appended.map(script => script.src)).size, appended.length);
