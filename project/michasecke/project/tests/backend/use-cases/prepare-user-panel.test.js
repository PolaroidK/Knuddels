'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
const App={_isHumanUser:()=>false};
load('server/services/prepare-user-panel.js',App);assert.strictEqual(App._prepareUserPanel(null,'unbekannt'),null);
