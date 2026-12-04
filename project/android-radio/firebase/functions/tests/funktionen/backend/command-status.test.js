const { test } = require('node:test');
const assert = require('node:assert/strict');
const { commandStatus, attemptStatus } = require('../../../command-status');
test('Auftragsversuche bestätigen erst einen nicht leeren vollständigen Satz; Ablehnung hat Vorrang', () => {
  assert.equal(attemptStatus([]).state, 'pending');
  assert.equal(attemptStatus([{ state: 'applied' }, { state: 'pending' }]).state, 'pending');
  assert.equal(attemptStatus([{ state: 'applied' }, { state: 'applied', resultRevision: 3 }]).resultRevision, 3);
  assert.equal(attemptStatus([{ state: 'superseded' }, { state: 'rejected', resultMessage: 'Abgewiesen' }]).state, 'rejected');
  assert.equal(commandStatus({ state: 'retrying' }).state, 'pending');
});
