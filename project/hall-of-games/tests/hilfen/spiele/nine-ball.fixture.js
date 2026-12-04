// Fixture 9-Ball: nutzt die gemeinsame Pool-Fixture mit fester Stoßauflösung (siehe billiard.fixture.js).
const pool = require('./billiard.fixture');

module.exports = { setup: options => pool.setup('nine-ball', options), start: options => pool.start('nine-ball', options), grundtest: pool.pool('nine-ball') };
