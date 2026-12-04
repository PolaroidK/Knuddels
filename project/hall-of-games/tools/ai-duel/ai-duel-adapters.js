// Registriert ausschließlich Adapter, die echte Domain-Partien simulieren.
'use strict';

const adapters = [require('./adapters/four-knuddel-adapter'), require('./adapters/dame-adapter'), require('./adapters/chess-adapter'), require('./adapters/reversi-adapter'), require('./adapters/halma-adapter'), require('./adapters/knuddelkaestchen-adapter'), require('./adapters/knuddelmuehle-adapter'), require('./adapters/knack-adapter'), require('./adapters/knuno-adapter'), require('./adapters/mau-mau-adapter'), require('./adapters/knuddel-aergere-dich-nicht-adapter'), require('./adapters/knuddelzehn-adapter'), require('./adapters/knuddelpoker-adapter'), require('./adapters/knuffeln-adapter'), require('./adapters/knuddelcode-adapter')];

function find(id) { return adapters.find((adapter) => adapter.id === id); }
function ids() { return adapters.map((adapter) => adapter.id); }

module.exports = { find, ids };
