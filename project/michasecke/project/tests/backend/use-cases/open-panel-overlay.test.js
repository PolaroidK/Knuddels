'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
let received=[];
const App={_preparePanelOverlay:(user,view)=>(received=[user,view],{pageData:{initialView:view}})};
load('server/use-cases/open-panel-overlay.js',App);
assert.deepStrictEqual(JSON.parse(JSON.stringify(App._openPanelOverlay('U','today'))),{overlay:{pageData:{initialView:'today'}}});
assert.deepStrictEqual(received,['U','today']);
