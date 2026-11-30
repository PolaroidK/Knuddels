'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'state', 'panel-state.js'), 'utf8');
const document = { documentElement: { className: '' }, querySelector: () => ({ style: {} }), getElementById: () => ({ style: {} }) };
const window = { Client: { pageData: { initialView: 'living', presentation: 'popup' } } };

vm.runInNewContext(source, { window, Client: window.Client, document });
assert.strictEqual(window.MichaseckeClient.currentView, 'admin', 'Ein Admin-Popup darf nie auf die ausgeblendete Wohnzimmeransicht zurückfallen.');
assert.strictEqual(window.MichaseckeClient.isPopup, true);
