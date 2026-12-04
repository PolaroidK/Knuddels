import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEmsProfile, statusColor } from '../../../src/ems/profile.mjs';

test('S-02 bis S-04: benannte Profildaten, Geschlecht und fehlende Einzelwerte', () => {
  for (const token of ['männlich', 'mÃ¤nnlich', 'mÃƒÂ¤nnlich', 'm�nnlich', 'männl.']) {
    const parsed = parseEmsProfile({ nick: 'JÃ¶rg $&  (alt)', info: '40 Jahre, ' + token + ', 12.345 Minuten (Registriert: 01.01.2010, 12:34), Stammi' });
    assert.equal(parsed.nick, 'JÃ¶rg $&  (alt)', 'Nur das bekannte Geschlechtsfeld wird repariert.');
    assert.equal(parsed.gender, 'männlich');
    assert.equal(parsed.age, '40');
    assert.equal(parsed.minutes, '12.345');
    assert.equal(parsed.registration, '01.01.2010, 12:34');
    assert.equal(parsed.status, 'Stammi');
  }
  for (const token of ['weiblich', 'divers']) assert.equal(parseEmsProfile({ nick: 'Ä', info: '21 Jahre, ' + token }).gender, token);
  const native = parseEmsProfile({ nick: 'PrüfNick', info: '35 Jahre, weibl., 1.263 Minuten (Reg.: 24.08.26, 19:45), Mitglied' });
  assert.equal(native.gender, 'weiblich');
  assert.equal(native.registration, '24.08.26, 19:45');
  assert.equal(native.status, 'Mitglied');
  const partial = parseEmsProfile({ nick: 'Ü', info: 'Status: Ehrenmitglied' });
  assert.equal(partial.age, ''); assert.equal(partial.minutes, ''); assert.equal(partial.registration, '');
  assert.equal(partial.gender, 'Nicht angegeben'); assert.equal(partial.status, 'Ehrenmitglied');
  assert.doesNotThrow(() => parseEmsProfile({ nick: 'ß' }));
});

test('S-02: bisherige Statusfarben ergänzen den ausgeschriebenen Status', () => {
  assert.equal(statusColor('Familymitglied'), '#0080FF');
  assert.equal(statusColor('Stammi'), '#01DF01');
  assert.equal(statusColor('Ehrenmitglied'), '#01DF01');
  assert.equal(statusColor('Admin'), '#FE2E2E');
  assert.equal(statusColor('Nicht bekannt'), 'inherit');
});
