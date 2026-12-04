// Registriert ausschließlich Adapter, die echte Domain-Partien simulieren.
'use strict';

const adapters = [require('./adapters/FourKnuddelAdapter'), require('./adapters/DameAdapter'), require('./adapters/ChessAdapter'), require('./adapters/ReversiAdapter'), require('./adapters/HalmaAdapter'), require('./adapters/KnuddelkaestchenAdapter'), require('./adapters/KnuddelmuehleAdapter'), require('./adapters/KnackAdapter'), require('./adapters/KnunoAdapter'), require('./adapters/MauMauAdapter'), require('./adapters/KnuddelAergereDichNichtAdapter'), require('./adapters/KnuddelzehnAdapter'), require('./adapters/KnuddelpokerAdapter'), require('./adapters/KnuffelnAdapter'), require('./adapters/KnuddelcodeAdapter')];

function find(id) { return adapters.find((adapter) => adapter.id === id); }
function ids() { return adapters.map((adapter) => adapter.id); }

module.exports = { find, ids };
