// Fixture Speedball: nutzt die gemeinsame Pool-Fixture mit fester Stoßauflösung (siehe billiard.fixture.js).
const pool = require('./billiard.fixture');

module.exports = { setup: options => pool.setup('speedball', options), start: options => pool.start('speedball', options), grundtest: pool.pool('speedball') };
