'use strict';
const assert = require('assert'), load = require('../support/load-app-module');
for (const outcome of [true, false, 'throw']) {
  let saved = { greeting: 'Alt' };
  const app = { settings: saved, _cleanText: value => value || '', _getAllowedChannelNames: () => ['michasecke'],
    _isMichaseckeAdmin: () => true, _saveStoredSettings: value => {
      if (outcome === 'throw') throw new Error('private storage detail');
      if (outcome) saved = value;
      return outcome;
    } };
  load('server/use-cases/save-settings.js', app);
  const result = app._saveMichaseckeSettings({}, { greeting: 'Neu' });
  assert.strictEqual(app.settings.greeting, outcome === true ? 'Neu' : 'Alt');
  assert.strictEqual(saved.greeting, app.settings.greeting, 'Reload entspricht wirksamem Zustand');
  assert.strictEqual(result.errorScope, outcome === true ? undefined : 'admin');
  assert(!JSON.stringify(result).includes('private storage detail'));
}
