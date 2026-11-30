'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..', '..', 'src', 'client');
function load(file, client, document) { vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), { window: { MichaseckeClient: client }, document: document || {} }); }
const elements = { actionGrid: {}, interactionTarget: { value: '73' } };
const client = { byId: id => elements[id], send: (type, data) => { elements.sent = { type, data }; }, setStatus: () => {} };
load('interactions/living-room-interactions.js', client);
client.bindLivingRoomInteractions();
elements.actionGrid.onclick({ target: { closest: () => ({ getAttribute: () => 'coffee' }) } });
assert.deepStrictEqual(JSON.parse(JSON.stringify(elements.sent)), { type: 'performInteraction', data: { action: 'coffee', targetUserId: '73' } });
