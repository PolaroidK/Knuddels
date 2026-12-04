// Liefert reproduzierbare Zufallsfolgen für vergleichbare KI-Messläufe.
'use strict';

function create(seed) {
  let value = (Number(seed) || 1) >>> 0;
  return function random() {
    value ^= value << 13; value ^= value >>> 17; value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}

module.exports = { create };
