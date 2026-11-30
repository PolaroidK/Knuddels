'use strict';
const assert = require('assert'), load = require('../support/load-app-module');
for (const action of ['create', 'delete']) for (const outcome of [false, 'throw']) {
  const entries = [{ id: '1', userId: '1', text: 'Vorhanden' }];
  const app = { settings: { features: { guestbook: true } }, persistenceKeys: {}, _cleanText: value => value || '',
    _getGuestbook: () => entries, _loadUserNumber: () => 0, _newId: () => '2', _userId: () => '1', _userNick: () => 'Test',
    _isMichaseckeAdmin: () => false, _isGuestbookDeleteAllowed: () => true,
    _saveGuestbook: () => { if (outcome === 'throw') throw new Error('private'); return false; },
    _saveUserNumber: () => assert.fail('Kein Cooldown nach Schreibfehler'), _getProfile: () => assert.fail('Keine Belohnung nach Schreibfehler') };
  load('server/use-cases/' + (action === 'create' ? 'create-guestbook-entry' : 'delete-guestbook-entry') + '.js', app);
  const result = action === 'create' ? app._addGuestbookEntry({}, { text: 'Neuer Gruß' }) : app._deleteGuestbookEntry({}, { id: '1' });
  assert.strictEqual(result.errorScope, 'guestbook');
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].text, 'Vorhanden');
}
