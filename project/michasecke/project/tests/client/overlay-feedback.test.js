'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const handlers = {}, status = {}, loading = {}, input = { value: 'Ein Gruß' };
let renders = 0, showEntries = 0;
const M = {
  currentView: 'guestbook', store: {},
  setSection(key, value) { this.store[key] = value; },
  byId: () => input, showGuestbookEntries: () => { showEntries++; },
  renderGuestbook: () => { renders++; },
  initialize() {},
  setOverlayLoading(view, value) { loading[view] = value; },
  setStatus(id, message, error) { status[id] = { message, error }; }
};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/api/overlay-events.js'), 'utf8'), {
  window: { MichaseckeClient: M }, document: { querySelector: () => null },
  Client: { addEventListener(type, callback) { handlers[type] = callback; } }
});
M.bindOverlayEvents();
handlers.panelShell({ data: { shell: { isAdmin: false }, showGuestbookEntries: true,
  clearGuestbookForm: true, message: 'Dein Gruß steht jetzt im Gästebuch.' } });
assert.strictEqual(input.value, '');
assert.strictEqual(showEntries, 1);
assert.strictEqual(renders, 1);
assert.strictEqual(status.guestbookStatus.error, false);
assert.match(status.guestbookStatus.message, /Gruß/);
assert.match(status.guestbookFeedback.message, /Gruß/, 'Die Rückmeldung bleibt auch außerhalb des geschlossenen Formulars sichtbar.');
handlers.panelShell({ data: { shell: {}, statusTarget: 'taskStatus', message: 'Erledigt' } });
assert.strictEqual(status.taskStatus.message, 'Erledigt');
M.currentView = 'today';
handlers.todayError({ data: { message: 'Bitte erneut versuchen.' } });
assert.strictEqual(status.moodStatus.error, true);
assert.strictEqual(loading.today, false, 'Ein Fehler muss den Ladezustand beenden.');
M.currentView = 'guestbook';
input.value = 'Ein weiterer Gruß';
handlers.actionApplied({ data: { feedback: { clearGuestbookForm: true, message: 'Gespeichert' } } });
assert.strictEqual(input.value, '');
assert.strictEqual(status.guestbookStatus.message, 'Gespeichert');
