const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../../studio-contract');

const NOW = 1_800_000_000_000;
const live = { state: 'live', validUntil: NOW + 60_000, revision: 4, wishboxOpen: true, nick: 'Otterchen', topic: 'Thema', lastConfirmedAt: NOW - 1000 };

test('Öffentlicher Senderstand übernimmt Autorität und Epoche unverändert aus dem Protokolldokument', () => {
  const station = C.publicStation(live, { authority: 'studio', protocolEpoch: 'epoch-1' }, {}, NOW);
  assert.equal(station.authority, 'studio');
  assert.equal(station.protocolEpoch, 'epoch-1');
  assert.equal(station.broadcastState, 'live');
});

test('Fehlendes oder unvollständiges Protokolldokument liefert 503 statt erfundener Werte', () => {
  for (const protocol of [undefined, {}, { authority: 'studio' }, { protocolEpoch: 'epoch-1' }, { authority: 'unknown', protocolEpoch: 'epoch-1' }, { authority: 'studio', protocolEpoch: '' }]) {
    assert.throws(() => C.publicStation(live, protocol, {}, NOW), error => error.status === 503 && error.code === 'protocol_unavailable');
  }
});
