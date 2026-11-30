// Gegenproben gegen das Wiki; Fehlerbefunde liefern absichtlich Exit-Code 1.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const { createHarness, ROOT } = require('./platformAudit/KnuddelsBoundaryHarness');
const { BUILD, DIST, API, API_WIKI } = require('./areaPaths');
const results = [];
function check(id, title, probe) {
  try {
    const result = probe() || {};
    results.push({ id, title, status: result.open ? 'Offen' : result.finding ? 'Befund' : 'Bestanden', detail: result.detail || '' });
  } catch (error) {
    results.push({ id, title, status: 'Prüffehler', detail: error.stack });
  }
}
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  });
}
function ordinaryHarness(options) {
  const h = createHarness(), user = h.user(1, options);
  h.seedProfile(user); h.start();
  return { h, user };
}
function populatedHarness() {
  const h = createHarness();
  for (let i = 1; i <= 50; i++) {
    const user = h.user(i);
    h.seedProfile(user, { alias: 'a'.repeat(24), about: 'b'.repeat(240), tags: ['Bär', 'Twink', 'Daddy'], customTags: ['x'.repeat(20), 'y'.repeat(20), 'z'.repeat(20)] });
  }
  h.start(); return h;
}
function assembled(events, field) {
  const window = {};
  let result;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app/only-men-list-transfers.js'), 'utf8'), { window });
  const receive = window.OnlyMenListTransfers.create(field, values => { result = values; });
  for (const event of events.slice().reverse()) receive({ data: event.data });
  return result;
}

check('S01', 'JavaScript-Syntax und UTF-8 im Auslieferungsstand', () => {
  let javascript = 0;
  for (const file of files(DIST)) {
    if (!/\.(js|css|html|config)$/.test(file)) continue;
    const bytes = fs.readFileSync(file), text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    assert(!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf), 'BOM: ' + file);
    assert(text.length <= 9500, 'Datei zu groß: ' + file);
    if (file.endsWith('.js')) { new vm.Script(text, { filename: file }); javascript++; }
  }
  return { detail: javascript + ' JavaScript-Dateien; Node-Parser, keine echte Rhino-Ausführung.' };
});
check('S02', 'HTML-Einstiege, lokale Ressourcen und Cache-Kennungen', () => {
  const htmlFiles = files(path.join(DIST, 'www')).filter(file => file.endsWith('.html'));
  for (const file of htmlFiles) {
    const source = fs.readFileSync(file, 'utf8');
    assert(/name="viewport"/.test(source) && /charset="utf-8"/i.test(source));
    assert(/\.r[a-f0-9]{12}\.html$/.test(file));
    for (const match of source.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const url = match[1];
      if (/^(?:[a-z]+:|\/\/|#)/i.test(url)) continue;
      assert(fs.existsSync(path.resolve(path.dirname(file), url.split(/[?#]/)[0])), url);
      assert(/[?&]v=r[a-f0-9]{12}/.test(url), 'Cache-Kennung fehlt: ' + url);
    }
  }
  assert(!files(DIST).some(file => /knuddels-userapps|platformAudit|node_modules|\.gitmodules/.test(file)));
  return { detail: htmlFiles.length + ' HTML-Einstiege mit existierenden, versionierten Ressourcen.' };
});
check('S03', 'Veraltete Event-APIs und direkte HTML-Navigation', () => {
  const text = files(path.join(ROOT, 'project/src/client/app')).map(file => fs.readFileSync(file, 'utf8')).join('\n');
  assert(!/onSendEventReceived|addEventListener\(['"]eventReceived|window\.(?:location|history)|\beval\s*\(/.test(text));
});
check('D01', 'Teilnahmeprüfung und WebApp-Ereignisse', () => {
  const h = createHarness();
  for (const options of [{ age: 17 }, { verified: false }, { gender: 'female' }]) {
    const user = h.user(h.users.length + 1, options);
    assert.equal(h.app.mayJoinChannel(user).allowed, false);
    h.receive(user, 'acceptPrivacy');
    assert.equal(Object.keys(user.getPersistence().values).length, 0);
  }
  assert.equal(h.views.length, 0);
});
check('D02', 'Ansichtsmodus, Größe, Responsivität und Close-Listener', () => {
  const { h, user } = ordinaryHarness({ manager: true });
  assert.equal(h.lastView(user).height, 160);
  for (const type of ['openLounge', 'openProfileEditor', 'openProfilePreferences', 'openInterest', 'openReport', 'openNewsletter']) {
    h.receive(user, type);
    const view = h.lastView(user);
    assert.equal(view.mode, 'overlay'); assert.equal(view.width, 560); assert.equal(view.height, 600);
    assert.equal(view.responsive, true); assert(view.closeListeners.length);
  }
  h.app.chatCommands.om(user);
  assert.equal(h.lastView(user).mode, 'popup'); assert.equal(h.lastView(user).width, 850); assert.equal(h.lastView(user).height, 720);
  const disabled = h.user(2, { unsupported: ['overlay', 'headerbar', 'popup'], manager: true });
  h.seedProfile(disabled); h.app.onUserJoined(disabled); h.receive(disabled, 'openLounge'); h.app.chatCommands.om(disabled);
  assert.equal(h.lastView(disabled), undefined);
  const before = h.views.length;
  const current = h.lastView(user);
  for (const listener of current.closeListeners) listener(user, current);
  assert.equal(h.views.length, before);
});
check('D03', 'Berechtigungen für Wortliste, Meldungen und App-Update', () => {
  const { h, user } = ordinaryHarness();
  h.receive(user, 'addBlockedWord', { word: 'testwort' });
  assert.deepEqual(h.appPersistence.getObject(h.OM.config.blockedWordsKey, []), []);
  h.appPersistence.setObject(h.OM.config.reportsKey, [{ id: 'r1', createdAt: h.context.Date.now(), subject: 'Person', reason: 'Geheime Prüfmeldung', status: 'Neu' }]);
  h.targetRelease.version = h.nextVersion; h.targetRelease.buildNumber = h.OM.buildNumber + 1;
  h.changedAppFiles.push('main.js');
  h.app.chatCommands.om(user);
  h.receive(user, 'refreshAdministrationReports', { status: 'Alle' });
  h.receive(user, 'completeAdministrationReport', { id: 'r1' });
  h.app.chatCommands.update(user);
  assert(user.messages.every(message => !message.includes('Geheime Prüfmeldung')));
  assert(!JSON.stringify(h.events).includes('Geheime Prüfmeldung'));
  assert.equal(h.reports()[0].status, 'Neu');
  assert.equal(h.updates.length, 0);
  assert.deepEqual(h.changedAppFiles, ['main.js']);
  assert(user.messages.some(message => message.includes('nur')));
  h.app.chatCommands.update(h.user(2, { manager: true })); assert.equal(h.updates.length, 1);
  h.app.chatCommands.update(h.user(3, { manager: true })); assert.equal(h.updates.length, 1);
});
check('D04', 'Serverseitige Feldprüfung und Identität des Absenders', () => {
  const { h, user } = ordinaryHarness();
  const other = h.user(2); h.seedProfile(other);
  h.receive(user, 'saveProfile', { userId: 2, alias: '<x>°'.repeat(20), about: 'a'.repeat(500), tags: ['Fremd', 'Bär', 'Bär'], customTags: ['eins', 'zwei', 'drei', 'vier'], ageMin: -5, ageMax: 200, showPhoto: 'true', vibe: 'ungültig' });
  const own = user.getPersistence().getObject(h.OM.config.profileKey);
  assert.equal(own.alias.length, 20); assert.equal(own.about.length, 240);
  assert.equal(own.tags.length, 1); assert.equal(own.customTags.length, 3);
  assert.equal(own.ageMin, 18); assert.equal(own.ageMax, 99); assert.equal(own.showPhoto, false);
  assert.equal(other.getPersistence().getObject(h.OM.config.profileKey).alias, '');
});
check('D05', 'Neustart, veraltete Einwilligung und verlassene Anzeigen', () => {
  const h = createHarness(), valid = h.user(1), stale = h.user(2);
  h.seedProfile(valid); h.seedProfile(stale, { privacyNoticeVersion: 'alt' });
  h.start();
  assert.deepEqual(h.appPersistence.getObject(h.OM.config.presenceKey).map(entry => entry.userId), [1]);
  h.setOnline([stale]); h.app.onUserLeft(valid);
  assert.equal(h.appPersistence.getObject(h.OM.config.presenceKey).length, 0);
});
check('D06', 'Interesse: Wiederholung, Selbstaufruf und abwesendes Ziel', () => {
  const { h, user } = ordinaryHarness(), target = h.user(2);
  h.seedProfile(target); h.app.onUserJoined(target);
  h.receive(user, 'showInterest', { targetId: 2 }); h.receive(user, 'showInterest', { targetId: 2 });
  assert.equal(target.messages.filter(message => message.includes('zeigt Interesse')).length, 1);
  h.receive(user, 'showInterest', { targetId: 1 });
  h.setOnline([user]); h.app.onUserLeft(target); h.receive(user, 'showInterest', { targetId: 2 });
  assert.equal(target.messages.filter(message => message.includes('zeigt Interesse')).length, 1);
});
check('D07', 'Anzeige von Freitext ohne HTML-Interpretation', () => {
  const nodes = [];
  function element() {
    const node = { children: [], textContent: '', appendChild(child) { this.children.push(child); } };
    Object.defineProperty(node, 'innerHTML', { set(value) { assert.equal(value, '', 'Dynamisches HTML statt Text'); this.children = []; } });
    nodes.push(node); return node;
  }
  const document = { createElement: element }, window = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app/only-men-discover-renderer.js'), 'utf8'), { window });
  const payload = '<img src=x onerror=alert(1)>', container = element();
  window.OnlyMenDiscover.createRenderer(document, {}).render(container, [{ userId: 1, displayName: payload, about: payload, tags: [payload] }]);
  assert.equal(nodes.filter(node => node.textContent === payload).length, 3);
});
check('D08', 'Kompaktmenü schließt bei Escape und Desktopbreite', () => {
  const attributes = {}, toggleAttributes = {}, keys = {};
  const menu = {}, toggle = { setAttribute: (key, value) => { toggleAttributes[key] = value; }, getAttribute: key => toggleAttributes[key] };
  const root = { setAttribute: (key, value) => { attributes[key] = value; }, querySelector: selector => selector === '#mobileMenuToggle' ? toggle : menu };
  const query = { matches: true, addEventListener(type, callback) { this.change = callback; } };
  const window = { matchMedia: text => { assert.equal(text, '(max-width:600px)'); return query; } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app/only-men-header-mobile-navigation.js'), 'utf8'), { window, document: { addEventListener: (type, callback) => { keys[type] = callback; } } });
  window.OnlyMenHeaderMobileNavigation.install(root);
  toggle.onclick(); assert.equal(menu.hidden, false);
  keys.keydown({ key: 'Escape' }); assert.equal(menu.hidden, true);
  toggle.onclick(); query.matches = false; query.change(); assert.equal(menu.hidden, true);
  window.setMobileMenu(true); assert.equal(attributes['data-mobile-menu-open'], 'false');
});
check('D09', 'Close-Listener erhält Nachfolgeansicht und entfernt geschlossene Ansicht', () => {
  const { h, user } = ordinaryHarness();
  h.receive(user, 'openLounge'); const previous = h.lastView(user);
  h.receive(user, 'openLounge'); const current = h.lastView(user);
  previous.closeListeners.forEach(listener => listener(user, previous));
  const another = h.user(2); h.app.onUserJoined(another);
  assert.equal(current.events.length, 1);
  current.closeListeners.forEach(listener => listener(user, current));
  h.app.onUserJoined(another); assert.equal(current.events.length, 1);
});
check('F01', 'Begrenzte Anzeigenereignisse und erreichbare Folgeansichten', () => {
  const h = populatedHarness(), user = h.users[0];
  h.receive(user, 'openLounge');
  try { h.receive(user, 'refreshProfiles'); } catch (error) { if (!/Eventgrenze/.test(error.message)) throw error; }
  const refreshLength = h.rejectedEvents.at(-1)?.length || 0;
  const packets = h.events.filter(event => event.type === 'profilesUpdated');
  assert.equal(assembled(packets, 'profiles').length, 50, 'Alle Anzeigen müssen vollständig ankommen.');
  assert(packets.every(event => event.length <= 9000));
  const live = h.views.find(view => view.mode === 'overlay'), send = live.sendEvent;
  live.sendEvent = () => { throw new Error('Simulierter Verbindungsfehler'); };
  h.app.onUserJoined(h.user(51));
  live.sendEvent = send;
  h.setOnline([user]); h.app.onUserLeft(h.users[1]);
  const survivingView = h.views.find(view => view.mode === 'overlay');
  const saved = populatedHarness(), sender = saved.users[0];
  saved.receive(sender, 'openProfileEditor'); const previous = saved.lastView(sender);
  try { saved.receive(sender, 'saveProfileAndOpenPreferences', { status: 'Lust auf Nachrichten', about: 'gespeichert' }); }
  catch (error) { if (!/Eventgrenze/.test(error.message)) throw error; }
  assert.equal(sender.getPersistence().getObject(saved.OM.config.profileKey).about, 'gespeichert');
  const lost = survivingView.events.length === 0, interrupted = saved.lastView(sender) === previous;
  return { finding: h.rejectedEvents.length > 0 || saved.rejectedEvents.length > 0 || lost || interrupted, detail: 'Abgewiesenes profilesUpdated: ' + refreshLength + ' Zeichen; profileSaved: ' + (saved.rejectedEvents.at(-1)?.length || 0) + '; Registrierung verloren: ' + lost + '; Speichernavigation unterbrochen: ' + interrupted + '.' };
});
check('F02', 'Profillöschung mit eigener Bestätigung', () => {
  for (const confirm of [() => undefined, undefined]) {
    const elements = {}, calls = [], keys = {};
    const renderer = { render() {}, setDeleting() {}, editorData: () => ({}), setSaving() {}, setPreferencesOpening() {}, notice() {} };
    const window = { confirm, OnlyMenProfileState: { create: () => ({ current: () => ({}), profileData: data => data }) }, OnlyMenProfileRenderer: { create: () => renderer } };
    const document = { getElementById: id => elements[id] ||= { hidden: id === 'deleteConfirmation', focus() {} }, addEventListener: (type, callback) => { keys[type] = callback; } };
    const context = vm.createContext({ window, document, Client: { pageData: {}, addEventListener() {}, sendEvent: type => calls.push(type) } });
    for (const file of ['only-men-profile-deletion.js', 'only-men-profile-controller.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app', file), 'utf8'), context);
    elements.deleteProfile.onclick(); assert.equal(calls.length, 0); assert.equal(elements.deleteConfirmation.hidden, false);
    elements.cancelDeleteProfile.onclick(); assert.equal(elements.deleteConfirmation.hidden, true);
    elements.deleteProfile.onclick(); keys.keydown({ key: 'Escape', stopImmediatePropagation() {}, preventDefault() {} });
    assert.equal(elements.deleteConfirmation.hidden, true); assert.equal(calls.length, 0);
    elements.deleteProfile.onclick(); elements.confirmDeleteProfile.onclick(); elements.confirmDeleteProfile.onclick();
    assert.deepEqual(calls, ['deleteProfile']);
  }
  return { detail: 'Eigene Bestätigung funktioniert ohne confirm; Abbrechen, Escape und Doppelklick geprüft.' };
});
check('F03', 'Accountlöschung bereinigt strukturierte App-Daten', () => {
  const { h, user } = ordinaryHarness(), other = h.user(2);
  h.seedProfile(other); h.app.onUserJoined(other);
  other.getPersistence().setObject(h.OM.config.interestKey, [{ targetId: 1 }, { targetId: 3 }]);
  other.getPersistence().setObject(h.OM.config.momentPairCooldownKey, { 1: 123, 3: 456 });
  user.getPersistence().setNumber(h.OM.config.reportCooldownKey, 123);
  h.appPersistence.setObject(h.OM.config.reportsKey, [{ id: 'r1', createdAt: h.context.Date.now(), reason: 'Meldung', handledBy: 'Nutzer1', handledById: 1 }]);
  h.setOnline([other]); h.app.onUserDeleted(1, user.getPersistence());
  assert.equal(Object.keys(user.getPersistence().values).length, 0);
  assert.deepEqual(other.getPersistence().getObject(h.OM.config.interestKey), [{ targetId: 3 }]);
  assert.deepEqual(other.getPersistence().getObject(h.OM.config.momentPairCooldownKey), { 3: 456 });
  assert(!h.appPersistence.getObject(h.OM.config.presenceKey).some(entry => entry.userId === 1));
  assert.equal(h.reports()[0].handledBy, undefined);
  return { detail: 'Eigene App-Daten, Präsenz, strukturierte Moderationsbezüge und Ziele in fremden Interaktionshistorien bereinigt.' };
});
check('F04', 'Einwilligungsansicht erhält keine Kontaktanzeigen', () => {
  const { h, user } = ordinaryHarness(), pending = h.user(2);
  h.receive(pending, 'openLounge'); const consent = h.lastView(pending);
  assert(consent.html.path.includes('consent'));
  h.receive(user, 'saveProfile', { about: 'Sichtbarer Profiltext', status: 'Lust auf Nachrichten' });
  const updates = consent.events.filter(event => event.type === 'profilesUpdated');
  return { finding: updates.some(event => event.data.profiles?.some(profile => profile.about === 'Sichtbarer Profiltext')), detail: updates.length + ' profilesUpdated an die Einwilligungsansicht.' };
});
check('F05', 'Begrenzter Meldungsspeicher bei gültigen Eingaben', () => {
  const h = createHarness(); h.start();
  let failure;
  for (let i = 1; i <= 100; i++) {
    const user = h.user(i); h.seedProfile(user);
    try { h.receive(user, 'submitReport', { subject: '\\'.repeat(48), reason: '\\'.repeat(500) }); }
    catch (error) { failure = { index: i, message: error.message }; break; }
  }
  assert.equal(h.reports().length, 100, 'Keine der 100 gültigen Meldungen darf verloren gehen.');
  assert.equal(h.rejectedWrites.length, 0);
  return { finding: !!failure, detail: failure ? 'Meldung ' + failure.index + ': ' + failure.message + '. Eingaben erfüllen 48/500 Zeichen; JSON-Escaping vergrößert den gemeinsamen Wert.' : 'Keine Überschreitung bei 100 Meldungen.' };
});
check('F06', 'Begrenzte und vollständige Wortlistenereignisse', () => {
  const { h, user } = ordinaryHarness({ manager: true });
  h.app.chatCommands.om(user);
  const words = Array.from({ length: 199 }, (_, index) => String(index).padStart(3, '0') + '\\'.repeat(29));
  h.appPersistence.setObject(h.OM.config.blockedWordsKey, words);
  try { h.receive(user, 'addBlockedWord', { word: 'zusatz' }); } catch (error) { if (!/Eventgrenze/.test(error.message)) throw error; }
  assert.equal(assembled(h.events.filter(event => event.type === 'wordFilterUpdated'), 'words').length, 200);
  return { finding: h.rejectedEvents.length > 0, detail: 'Abgewiesenes wordFilterUpdated: ' + (h.rejectedEvents.at(-1)?.length || 0) + ' Zeichen bei höchstens 200 Wörtern mit je höchstens 32 Zeichen.' };
});
check('F07', 'Sperrwörter überstehen das Neuladen vollständig', () => {
  const { h, user } = ordinaryHarness({ manager: true });
  h.app.chatCommands.om(user);
  const repository = h.OM.repository.createChannelStateRepository();
  const words = ['constructor', 'tostring', '__proto__', 'normalwort'];
  for (const word of words) h.receive(user, 'addBlockedWord', { word });
  const stored = h.appPersistence.getObject(h.OM.config.blockedWordsKey, []);
  const filter = h.OM.service.createWordFilterService(repository);
  const retained = Array.from(filter.current());
  return { finding: stored.some(word => !retained.includes(word)), detail: 'Gespeichert: ' + stored.join(', ') + '; geladen: ' + retained.join(', ') + '.' };
});
check('F08', 'Zeitgesteuerte Bereinigung alter Meldungen', () => {
  const { h, user } = ordinaryHarness();
  h.receive(user, 'submitReport', { subject: 'Person', reason: 'Beschreibung' });
  h.advance(31 * 24 * 60 * 60 * 1000);
  const retained = h.reports().length;
  const owner = h.user(2, { owner: true });
  h.app.chatCommands.om(owner); h.receive(owner, 'refreshAdministrationReports', { status: 'Alle' });
  assert.equal(h.reports().length, 0);
  return { finding: retained > 0, detail: 'Nach simulierten 31 Tagen noch ' + retained + ' Meldung gespeichert; anschließend über die Meldungsverwaltung geprüft.' };
});
check('D10', 'Migration alter Meldungen und Schutz bei abgebrochener Speicherung', () => {
  const h = createHarness(), moderator = h.user(1, { owner: true });
  const original = [{ id: 'alt1', createdAt: h.context.Date.now(), subject: 'Person', reason: 'Bestehende Meldung', status: 'Neu' }];
  h.appPersistence.setObject(h.OM.config.reportsKey, original); h.start();
  assert.deepEqual(h.reports(), original);
  const index = h.appPersistence.getObject(h.OM.config.reportsKey);
  assert.equal(index.schema, 3);
  const save = h.appPersistence.setObject;
  h.appPersistence.setObject = (key, value) => { if (key === h.OM.config.reportsKey) throw new Error('Simulierter Indexfehler'); save(key, value); };
  assert.throws(() => h.OM.repository.createReportRepository().saveReports([{ id: 'neu1' }]), /Indexfehler/);
  h.appPersistence.setObject = save;
  assert.deepEqual(h.reports(), original); assert.deepEqual(h.appPersistence.getObject(h.OM.config.reportsKey), index);
  h.app.chatCommands.om(moderator); h.receive(moderator, 'refreshAdministrationReports', { status: 'Alle' });
  assert(assembled(h.events.filter(event => event.type === 'administrationReportsUpdated'), 'reports').some(report => report.reason === 'Bestehende Meldung'));
  h.app.onShutdown(); assert.equal(h.timers.size, 0);
});
check('P01', 'iOS-Voraussetzung in app.config', () => {
  const config = fs.readFileSync(path.join(ROOT, 'project/src/backend/app.config'), 'utf8');
  return { open: !/^appleDeveloperId\s*=\s*\S+/m.test(config), detail: 'Keine appleDeveloperId; laut Wiki Voraussetzung. Geräteprüfung und gültige Betreiberkennung fehlen.' };
});
check('P02', 'Gemeinsame Begrenzung öffentlicher Momente', () => {
  const h = createHarness(), target = h.user(100); h.seedProfile(target);
  for (let i = 1; i <= 31; i++) h.seedProfile(h.user(i));
  h.start();
  for (const user of h.users.filter(user => user !== target)) h.app.chatCommands.mag(user, target.getNick());
  const count = h.publicMessages.length, delayed = h.users.at(-1);
  assert.equal(count, 30); assert(delayed.messages.some(message => message.includes('viele Momente')));
  assert.equal(delayed.getPersistence().getObject(h.OM.config.momentHistoryKey, []).length, 0);
  h.advance(15000); h.app.chatCommands.mag(delayed, target.getNick()); assert.equal(h.publicMessages.length, 31);
  return { detail: count + ' sofortige Sendungen; weitere Anfrage ohne persönlichen Cooldown abgelehnt und nach 15 Sekunden erfolgreich wiederholt.' };
});

const summary = Object.fromEntries(['Bestanden', 'Befund', 'Offen', 'Prüffehler'].map(status => [status, results.filter(result => result.status === status).length]));
function revision(directory, required) {
  // Ohne ersten Commit (unborn HEAD) gibt es noch keine Repository-Revision; die Referenz-Submodule müssen initialisiert sein.
  try { return execFileSync('git', ['-C', directory, 'rev-parse', '--verify', '--quiet', 'HEAD'], { encoding: 'utf8', stdio: 'pipe' }).trim(); }
  catch (error) { if (required) throw new Error('Referenz nicht initialisiert: ' + directory); return null; }
}
const build = fs.readFileSync(path.join(DIST, 'server/core/OnlyMenAssetRevision.js'), 'utf8').match(/'(r[a-f0-9]+)'/)[1];
const workingTreeChanged = execFileSync('git', ['-C', ROOT, 'status', '--porcelain', '--', '.'], { encoding: 'utf8' }).trim().length > 0;
const report = { references: { app: revision(ROOT, false), build, workingTreeChanged, wiki: revision(API_WIKI, true), examples: revision(API, true) }, summary, results };
const output = path.join(BUILD, 'knuddels-platform-audit.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
for (const result of results) console.log(result.status + ' ' + result.id + ': ' + result.title + (result.detail ? ' — ' + result.detail : ''));
console.log(JSON.stringify(summary));
process.exitCode = summary.Prüffehler ? 2 : summary.Befund ? 1 : 0;
