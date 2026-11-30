'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
const App={};
const session={};
load('server/use-cases/close-panel-overlay.js',App,{});
assert.strictEqual(App._closePanelOverlay({}, {}, session).closeOverlay.session,session);
