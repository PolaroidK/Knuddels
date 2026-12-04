// Fixture Snooker: nutzt die gemeinsame Pool-Fixture mit fester Stoßauflösung (siehe billiard.fixture.js).
const pool = require('./billiard.fixture');

module.exports = { setup: options => pool.setup('snooker', options), start: options => pool.start('snooker', options), grundtest: pool.pool('snooker') };
