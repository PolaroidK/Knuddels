'use strict';

const assert = require('assert');
const load = require('../support/load-app-module');

const App = {
  openMichasecke: (user, view) => ({ user, view }),
  runMichaseckeUpdateCommand: user => ({ user, command: 'update' })
};

load('server/controllers/chat-command-registry.js', App);
assert.strictEqual(typeof App.chatCommands.update, 'function');
assert.strictEqual(App.chatCommands.update('Micha').command, 'update');
assert.strictEqual(typeof App.chatCommands.gästebuch, 'function');
assert.strictEqual(App.chatCommands.gaestebuch, undefined, 'Nur /gästebuch soll registriert sein.');
