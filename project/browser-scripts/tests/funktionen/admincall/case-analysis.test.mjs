import test from 'node:test';
import assert from 'node:assert/strict';
import { createCaseAnalysis } from '../../../src/case-analysis.mjs';

const api = createCaseAnalysis();
test('Native Windows-1252-Suchkennung bleibt beim Lesen und über zehn Folgeseiten unverändert', async () => {
  const first = 'https://fixture.knuddels.de/ac/ac_search.pl?domain=knuddels.de&mode=search&involvedemail=test_/gr%E4_%DF%2B%26@example.invalid&involvementtype=3&types=77&page=0';
  const mail = 'test_/grä_ß+&@example.invalid';
  assert.equal(api.searchValue(first, 'involvedemail'), mail);
  assert.equal(api.searchValue(first.replace('%E4_%DF', '%C3%A4_%C3%9F'), 'involvedemail'), mail);
  const requested = [];
  const result = await api.collectSearch(first, {
    request: async target => { requested.push(target); return Number(new URL(target).searchParams.get('page')); },
    parse: page => ({ reports: Array.from({ length: 25 }, (_, index) => `https://fixture.knuddels.de/ac/ac_viewcase.pl?id=${page * 25 + index + 1}`),
      pages: Array.from({ length: 10 }, (_, index) => `ac_search.pl?domain=knuddels.de&page=${index}`), totalPages: 10 })
  });
  assert.equal(result.complete, true);
  assert.equal(result.pages, 10);
  assert.equal(result.reports.length, 250);
  assert.equal(requested.length, 10);
  for (const target of requested) {
    assert(target.includes('involvedemail=test_/gr%E4_%DF%2B%26@example.invalid'));
    assert(!target.includes('%EF%BF%BD'));
    assert.equal(api.searchValue(target, 'involvedemail'), mail);
    assert.equal(api.searchValue(target, 'types'), '77');
    assert.equal(api.searchValue(target, 'involvementtype'), '3');
  }
  assert.equal(api.paginationUrl('?page=1&involvedemail=andere@example.invalid', first), null);
  assert.equal(api.paginationUrl('https://fremd.invalid/ac/ac_search.pl?page=1', first), null);
});
const url = (id) => `https://fixture.knuddels.de/ac/ac_viewcase.pl?id=${id}`;
const entry = (id, nick = 'AktuellerNick', options = {}) => ({ id: String(id), type: 'Extremistische Aussage melden',
  date: api.dateValue('01.02.2026'), mergedIds: [], related: [], sanction: 'Verwarnung', ...options,
  participants: options.participants || [{ role: 'reported', nick, email: 'test@example.invalid', judgement: 'justified', ae: true, knownType: true, ...options.person }] });
const summarize = (records, options = {}) => api.summarize(records, { nick: 'AktuellerNick', email: 'test@example.invalid',
  currentId: '900', year: 2026, ownComplete: true, emailComplete: true, ...options });

test('Sichtbare Admincomments bleiben bei Abruffehlern erhalten, ohne Jahreszahlen daraus abzuleiten', () => {
  const notes = [{ text: 'PrüfAdmin: (02.03.2026, 12:00:00) [AntiExtreme] (7 Tage) gesperrt! | MS: *1', ids: ['1'] },
    { text: 'PrüfAdmin: (02.03.2026, 12:01:00) [AntiExtreme] Profil entfernt | MS: *1', ids: ['1'] },
    { text: 'Aktueller Fall', ids: ['901'] }];
  const result = summarize([entry(1), entry(900, undefined, { mergedIds: ['901'] })], { adminNotes: notes, ownComplete: false });
  assert.equal(result.nextNumber, '[ZAHL]');
  assert.equal(result.previousCount, null);
  assert.equal(result.ownComplete, false);
  assert.match(result.history, /^Aus den angezeigten Admin Comments:/);
  assert(result.history.includes('gesperrt!'));
  assert(result.history.includes('Profil entfernt'));
  assert(!result.history.includes('Aktueller Fall'));
  assert(!result.history.includes('Weitere ermittelte Vorverstöße'), 'Derselbe verlinkte Fall wird nicht doppelt ausgegeben.');
  assert.equal(summarize([], { adminNotes: notes.slice(0, 2) }).nextNumber, '1', 'Admincomment-Daten sind keine Vorfallsdaten.');
});

test('Q-10/11: ausschließlich aktuelles Jahr plus aktueller Fall; gesamte ältere Nickvorgeschichte seit 2010', () => {
  const records = [entry(1), entry(2), entry(3), ...Array.from({ length: 15 }, (_, i) => entry(i + 10, undefined, { date: api.dateValue(`01.01.${2010 + i}`) }))];
  const result = summarize(records);
  assert.equal(result.nextNumber, '4');
  assert.equal(result.previousCount, 15);
  assert.equal(result.numberLine, '4. in 2026\n\n15 Vorverstöße des Nicks vor aktuellem Jahr');
  assert.equal(result.incidents.length, 18);
  const nextYear = summarize(records, { year: 2027 });
  assert.equal(nextYear.nextNumber, '1');
  assert.equal(nextYear.previousCount, 18);
  assert.match(nextYear.numberLine, /1\. in 2027/);
  assert.equal(summarize([], { email: '' }).nextNumber, '1', 'Eine vollständige leere Nicksuche bleibt unabhängig von fehlender E-Mail.');
});

test('Q-12/13: transitive Zusammenführungen, doppelte Meldungen und aktuelle Komponenten zählen genau einmal', () => {
  const records = [entry(1, undefined, { mergedIds: ['2'] }), entry(2, undefined, { mergedIds: ['3'] }), entry(3), entry(3),
    entry(4), entry(900, undefined, { mergedIds: ['901'] }), entry(901), entry(902, undefined, { mergedIds: ['901'] })];
  const result = summarize(records);
  assert.equal(result.nextNumber, '3');
  assert.equal(result.incidents.length, 2);
  assert.deepEqual(result.incidents[0].ids, ['1', '2', '3']);
  assert(!result.incidents.some(incident => incident.ids.some(id => ['900', '901', '902'].includes(id))));
  assert.equal(summarize([entry(1), entry(2)]).nextNumber, '3', 'Ähnliche Inhalte ohne Zusammenführungsbeleg bleiben getrennte Vorfälle.');
});

test('Q-14/15: AE-Maßnahmen zählen auch bei Profilfoto; unberechtigte, offene und widersprüchliche Fälle nicht', () => {
  const result = summarize([
    entry(1, undefined, { type: 'Profilbilder melden', person: { ae: true } }),
    entry(2, undefined, { person: { ae: false } }),
    entry(3, undefined, { person: { judgement: 'unjustified' } }),
    entry(4, 'AndererNick', { person: { judgement: 'unknown' } })
  ]);
  assert.equal(result.nextNumber, '2');
  assert.equal(result.incidents.length, 1);
  assert(api.isAe('[AET] Profilfoto als Fake entfernt'));
  assert(api.isAe('[AntiExtreme] Maßnahme'));
  assert(!api.isAe('Profilbilder melden'));
  for (const records of [[entry(1, undefined, { person: { judgement: 'unknown' } })], [entry(1, undefined, { date: null })],
    [entry(1), entry(1, undefined, { person: { judgement: 'unjustified' } })],
    [entry(1, undefined, { mergedIds: ['2'] }), entry(2, undefined, { person: { judgement: 'unjustified' } })]]) {
    const uncertain = summarize(records);
    assert.equal(uncertain.nextNumber, '[ZAHL]');
    assert.equal(uncertain.previousCount, null);
    assert.equal(uncertain.ownComplete, false);
  }
});

test('H-07: Vorfallsdatum statt späterer Maßnahme; ungültige Daten und Zukunft bleiben unbekannt', () => {
  assert.equal(summarize([entry(1, undefined, { date: api.dateValue('31.12.2025'), mergedIds: ['2'] }), entry(2, undefined, { date: api.dateValue('02.01.2026') })]).previousCount, 1);
  assert.equal(api.dateValue('31.02.2026'), null);
  assert.equal(api.dateValue('01.01.70'), null, 'Das native Nullzeit-Datum ist kein Vorfall im Jahr 1970.');
  assert.equal(api.dateValue('31.12.2025 / 01.01.2026'), null);
  assert.equal(api.dateValue('2026-02-31T10:00:00Z'), null);
  assert.equal(api.dateValue('2025-12-31T23:30:00Z').year, 2026, 'Ein ISO-Zeitpunkt wird nach Europe/Berlin eingeordnet.');
  assert.equal(api.dateValue('29.02.2024').year, 2024);
  assert.equal(summarize([entry(1, undefined, { date: api.dateValue('01.01.2027') })]).nextNumber, '[ZAHL]');
  assert.equal(summarize([entry(1, undefined, { status: 'Offen' })]).nextNumber, '[ZAHL]');
  assert.equal(summarize([entry(1, undefined, { date: api.dateValue('31.12.2026') })], { asOf: '2026-11-17' }).nextNumber, '[ZAHL]');
  const partial = summarize([entry(1)], { ownComplete: false });
  assert.equal(partial.nextNumber, '[ZAHL]');
  assert.equal(partial.numberLine, '[JAHRESNUMMER]. in 2026');
  assert(!partial.numberLine.includes('Vorverstöße'));
});

test('Q-17/18: Rolle, Nick und E-Mail müssen zusammen passen; Unicode und Sonderzeichen bleiben erhalten', () => {
  const profiles = [{ role: 'reporter', nick: 'Melder', email: 'test@example.invalid' },
    { role: 'reported', nick: 'Grüße+&$§ (Nick)', email: 'andere@example.invalid' },
    { role: 'reported', nick: 'Zweitnick', email: 'test@example.invalid' }];
  assert.equal(api.selectReported(profiles, { email: 'test@example.invalid' }).nick, 'Zweitnick');
  assert.equal(api.selectReported(profiles, { email: 'test@example.invalid', nick: 'Grüße+&$§ (Nick)' }), null);
  assert.equal(api.selectReported([...profiles, { role: 'reported', nick: 'Dritter', email: 'test@example.invalid' }], { email: 'test@example.invalid' }), null);
  for (const nick of ['Jörg', 'Älex&ß-Test_2', 'Dollar$§', 'Grüße+&$§ (Nick)']) assert.equal(api.normalize(nick.normalize('NFD')), api.normalize(nick));
  assert.notEqual(api.normalize('Müller'), api.normalize('Mueller'));
  assert.notEqual(api.normalizeEmail('e:Ab/C@example.invalid'), api.normalizeEmail('e:ab/c@example.invalid'), 'Verschleierte Suchkennungen werden nicht durch Kleinschreibung zusammengeworfen.');
  const own = summarize([entry(1, 'AKTUELLERNICK'), entry(2, 'Zweitnick'), entry(3, 'AktuellerNick')]);
  assert.equal(own.nextNumber, '3');
  assert.equal(own.positives[0].count, 1);
});

test('Q-19/20: nur positive andere Nicks nennen, übrige nur nach vollständiger Prüfung aggregieren', () => {
  const result = summarize([entry(1), entry(2, 'Zweitnick'), entry(3, 'Zweitnick'), entry(4, 'Zweitnick'), entry(5, 'Drittnick'),
    entry(6, 'Unauffällig 1', { person: { ae: false } }), entry(7, 'Unauffällig 2', { person: { judgement: 'unjustified' } })]);
  assert.equal(result.emsText, 'Positiv - E-Mail vorhanden\n\nWeitere berechtigte AE-Verstöße bei:\nZweitnick (3 Verstöße)\nDrittnick (1 Verstoß)\n\n2 Nicks ohne AE-Verstöße.');
  assert(!result.emsText.includes('AktuellerNick'));
  assert(!result.emsText.includes('Unauffällig'));
  const records = [entry(6, 'Unauffällig', { person: { ae: false } }), entry(7, 'Ungeprüft', { person: { judgement: 'unknown' } })];
  assert.equal(summarize(records).negativeNicks, 1);
  assert.equal(summarize(records, { emailComplete: false }).negativeNicks, 0);
  assert.equal(summarize(records, { emailComplete: false }).emsText, 'Negativ - E-Mail vorhanden');
  assert.equal(summarize(records, { email: '' }).emsText, 'Nicht möglich - keine E-Mail');
  assert.equal(summarize([entry(1)]).emsText, 'Negativ - E-Mail vorhanden');
});

test('Q-16: alle drei Suchseiten und mehr als 50 Details; Suchbedingungen bleiben unverändert', async () => {
  const first = 'https://fixture.knuddels.de/ac/ac_search.pl?domain=knuddels.de&mode=search&involvedemail=gr%C3%BC%C3%9Fe%2B%26%24%40example.invalid&involvementtype=3&types=42&page=0';
  const requested = [];
  const result = await api.collectSearch(first, { request: async page => { requested.push(page); return new URL(page).searchParams.get('page'); },
    parse: page => ({ reports: Array.from({ length: 20 }, (_, i) => url(+page * 20 + i + 1)), pages: ['?page=0', '?page=1', '?page=2'], totalPages: 3 }) });
  assert.equal(result.complete, true);
  assert.equal(result.reports.length, 60);
  assert.equal(result.pages, 3);
  assert.equal(requested.length, 3);
  for (const page of requested) {
    const query = new URL(page).searchParams;
    assert.equal(query.get('types'), '42');
    assert.equal(query.get('involvementtype'), '3');
    assert.equal(query.get('involvedemail'), 'grüße+&$@example.invalid');
  }
  assert.equal(api.paginationUrl('?page=1&types=99', first), null);
  assert.equal(api.paginationUrl('https://evil.invalid/ac/ac_search.pl?page=1', first), null);
  let active = 0, maximum = 0;
  const details = await api.collectDetails(result.reports, { request: async link => {
    active++; maximum = Math.max(maximum, active); await new Promise(resolve => setTimeout(resolve, 1)); active--;
    return new URL(link).searchParams.get('id');
  }, parse: id => [entry(id)] });
  assert.equal(details.records.length, 60);
  assert.equal(details.checked, 60);
  assert.equal(details.complete, true);
  assert.equal(maximum, 4);
});

test('Such-/Detailfehler, verknüpfte Seiten und Abbruch werden vollständig und begrenzt behandelt', async () => {
  const search = await api.collectSearch('https://fixture.knuddels.de/ac/ac_search.pl?page=0', {
    request: async link => { if (new URL(link).searchParams.get('page') === '1') throw Error('503'); return {}; },
    parse: () => ({ reports: [url(1)], pages: ['?page=1'], totalPages: 2 })
  });
  assert.equal(search.complete, false);
  assert.equal(search.pages, 1);
  const links = [];
  const details = await api.collectDetails([url(1), url(1)], { request: async link => { links.push(link); return link; },
    parse: link => [entry(new URL(link).searchParams.get('id'), undefined, { related: [url(2)], mergedIds: ['2'] })] });
  assert.equal(details.checked, 2);
  assert.equal(links.length, 2);
  const failed = await api.collectDetails([url(1), url(2)], { request: async link => { if (link.endsWith('=2')) throw Error('Fehler'); return {}; }, parse: () => [entry(1)] });
  assert.equal(failed.complete, false);
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(api.collectDetails([url(1), url(2)], { concurrency: 1, signal: controller.signal,
    request: async () => { calls++; controller.abort(); return {}; }, parse: () => [entry(1)] }), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('EMS-Fortschritt liefert geprüfte Profile und unterscheidet Zuordnungs- von Abruffehlern', async () => {
  const events = [];
  const details = await api.collectDetails([url(1), url(2), url(3)], {
    request: async link => { const id = new URL(link).searchParams.get('id'); if (id === '3') throw Error('HTTP'); return id; },
    parse: id => id === '2' ? [] : [entry(id)], onProgress: event => events.push(event)
  });
  assert.equal(details.complete, false);
  assert.equal(details.checked, 1);
  assert.deepEqual(events.find(event => event.id === '1').records.map(record => record.id), ['1']);
  assert.equal(events.find(event => event.failedId === '2').failure, 'unassigned');
  assert.equal(events.find(event => event.failedId === '3').failure, 'fetch');
  assert.deepEqual(details.failedIds.sort(), ['2', '3']);
});
