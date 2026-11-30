'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
const App = { dailyMoodChoices: [{ id: 'cozy', icon: 'mood-cozy', label: 'Gemütlich' }, { id: 'happy', icon: 'mood-happy', label: 'Fröhlich' }] };
load('server/domain/daily-mood.js', App);
const state = App._getDailyMoodState('7', { moodVotes: { 7: 'happy', 8: 'happy', 9: 'cozy' } });
assert.strictEqual(state.selected, 'happy');
assert.strictEqual(state.total, 3);
assert.strictEqual(state.leadingLabel, 'Fröhlich');
