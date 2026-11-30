'use strict';
const assert = require('assert'), load = require('../support/load-app-module');
const App = { _panelViews: {}, panelViewLoaders: { living: '_loadLivingRoomView' }, _selectPanelView: () => 'living', _isMichaseckeAdmin: () => false, _userId: () => '42', _loadLivingRoomView: () => ({ eventType: 'livingView' }) };
load('server/use-cases/load-panel-view.js', App);
assert.strictEqual(App._loadPanelView({}, 'living').eventType, 'livingView');
assert.strictEqual(App._panelViews['42'], 'living');
