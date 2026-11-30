'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..', 'src', 'client');
const viewDir = path.join(root, 'views');
fs.readdirSync(viewDir).filter(name => name.endsWith('.js')).forEach(name => {
  const source = fs.readFileSync(path.join(viewDir, name), 'utf8');
  assert(!/M\.send\s*\(|Client\.sendEvent/.test(source), `${name} enthält Clienttransport.`);
});
assert(/Client\.sendEvent/.test(fs.readFileSync(path.join(root, 'api', 'transport.js'), 'utf8')));
