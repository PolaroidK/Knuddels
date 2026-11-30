'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
const App = {};
load('server/domain/achievement-eligibility.js', App);
load('server/domain/achievement-progress.js', App);

const eligible = App._eligibleAchievements({ visitCount: 5, interactions: 1, actions: { coffee: 1 }, guestbookEntries: 0 });
assert(eligible.includes('first_visit') && eligible.includes('five_visits') && eligible.includes('first_coffee'));
assert(!eligible.includes('regular'));
const progress = App._achievementProgress({}, 'five_tracks');
assert.strictEqual(progress.current, 5);
assert.strictEqual(progress.target, 5);
assert.strictEqual(progress.percent, 100);
assert.strictEqual(progress.label, '5 / 5');
