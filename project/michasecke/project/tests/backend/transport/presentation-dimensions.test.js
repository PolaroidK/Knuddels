'use strict';
const assert=require('assert'),load=require('../support/load-app-module'),App={};
load('server/transport/headerbar-configuration.js',App);load('server/transport/overlay-configuration.js',App);
assert.strictEqual(App.headerbarConfiguration.height,340);
assert.strictEqual(App.overlayConfiguration.width,550);
assert.strictEqual(App.overlayConfiguration.height,400);
assert(App.headerbarConfiguration.height+32+App.overlayConfiguration.height<=800,'Headerbar, Overlay-Tab und Overlay müssen in einer typischen Desktopansicht sichtbar bleiben.');
