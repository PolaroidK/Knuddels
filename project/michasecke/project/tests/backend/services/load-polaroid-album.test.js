'use strict';
const assert = require('assert');
const load = require('../support/load-service');
const run = load('load-polaroid-album', { polaroidMomentCatalog: {}, _loadPolaroidMoments: () => [], _projectPolaroidAlbum: () => ({ entries: [] }) });
assert.strictEqual(run().eventType, 'polaroidView');
