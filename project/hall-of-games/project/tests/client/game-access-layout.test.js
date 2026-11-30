const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const client = path.resolve(__dirname, '../../src/client');
const read = (file) => fs.readFileSync(path.join(client, file), 'utf8');

test('begrenzt Scrollen auf den Arbeitsbereich und hält Kopf, Navigation und Abschluss erreichbar', () => {
  const css = read('styles/game-access.css');
  assert.match(css, /grid-template-rows:auto auto auto minmax\(0,1fr\) auto/);
  for (const [selector, row] of [['header',1],['.access-tabs',2],['.message',3],['.access-content',4],['footer',5]]) { assert.ok(css.includes('.game-access>' + selector + '{grid-row:' + row + '}')); }
  assert.match(css, /overflow-y:auto;overscroll-behavior:contain/);
  assert.match(css, /scrollbar-width:thin/); assert.match(read('game-access.html'), /Weitere Inhalte ↓/);
  assert.doesNotMatch(css, /(?:^|[;{])content:|gradient\(|box-shadow:0/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test('verwendet kompakte Listen mit umbruchfähigen Namen und jeweils einer passenden Aktion', () => {
  const css = read('styles/game-access.css'), view = read('app/game-access-games.js');
  assert.match(css, /grid-template-columns:minmax\(0,1fr\) 94px 94px/);
  assert.match(css, /game-meta strong\{overflow-wrap:anywhere/);
  assert.match(view, /game\.locked \? 'Freigeben' : 'Sperren'/);
  assert.match(view, /game\.locked \? 'Gesperrt' : 'Verfügbar'/);
  assert.match(view, /Sperrungen betreffen neue Partien sofort/);
  assert.match(view, /Keine Spiele gefunden/); assert.match(view, /toLocaleLowerCase\('de-DE'\)/);
});

test('hält Navigation und Rollen einschließlich des geschützten Reservebereichs korrekt', () => {
  const access = read('app/game-access.js');
  assert.match(access, /label: 'Spiele'/); assert.match(access, /label: 'Inhalte'/);
  assert.match(access, /state\.manager && state\.moderator/); assert.match(access, /state\.reserveManager/);
  assert.match(access, /Polaroid · geschützt/); assert.match(access, /MCM-Bereich/);
  assert.match(access, /mode === 'POPUP'.*frame\.setResizable\(true\)/);
});

test('zeigt einen ausgewählten Inhaltsbereich und lädt die bestehenden Datenverträge', () => {
  const view = read('app/game-access-views.js'), access = read('app/game-access.js'), texts = read('app/game-access-texts.js');
  assert.match(view, /Bearbeitungsbereich/); assert.match(view, /\['results', 'Gewinntexte'\]/);
  assert.match(view, /\['greetings', 'Begrüßungen'\]/); assert.match(view, /if \(state\.manager\)/);
  for (const name of ['results','greetings','updates','reminders','newsletter']) { assert.ok(access.includes("'" + name + "'")); }
  assert.match(texts, /if \(state\.contentArea === 'greetings'\)/);
});

test('zeigt exakte Platzhalter, gültige Grenzen, Nummerierung und eine sichere Vorschau', () => {
  const editor = read('app/game-access-template-editor.js'), greetings = read('app/game-access-greeting-texts.js'), results = read('app/game-access-result-texts.js');
  assert.match(editor, /selectionStart/); assert.match(editor, /area\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/);
  assert.match(editor, /output\.textContent =/); assert.doesNotMatch(editor, /innerHTML/);
  assert.match(editor, /Vereinfachte Vorschau/); assert.match(editor, /maximum = options\.limit \|\| 12/);
  assert.match(editor, /minimum = options\.allowEmpty \? 0 : 1/); assert.match(editor, /list\.children\.length >= maximum/);
  assert.match(greetings, /tokens: \['\{nick\}'\]/); assert.match(greetings, /min: 12/);
  assert.match(results, /\{\{game\}\}.*\{\{winner\}\}.*\{\{score\}\}/); assert.match(results, /min: 18/);
  assert.match(greetings, /period: period, templates: values/);
});

test('erhält fachliche Einschränkung des Testmodus und schützt die Aktualisierung mit Bestätigung', () => {
  const view = read('app/game-access-views.js');
  assert.match(view, /Solo- und Computerpartien von MCM\/AppManagern/); assert.match(view, /Echte Duelle zählen weiter/);
  assert.match(view, /zugleich MCM und AppManager/); assert.match(view, /tools\.confirm\('App aktualisieren\?'/);
  assert.match(view, /Technische Verbindungsdetails/); assert.match(view, /receiver\.error/);
});

test('erhält automatische Newsletter, getrennte Spielmeldungen und ausdrücklich bestätigten Zusatzversand', () => {
  const newsletter = read('app/game-access-newsletter.js');
  assert.match(newsletter, /Automatischer Versand aktiv/); assert.match(newsletter, /Beim Start und beim Abschluss einer Saison/);
  assert.match(newsletter, /Wenn ein Spiel gesperrt oder wieder freigegeben wird/);
  for (const action of ['newsletter-templates','newsletter-send','save-access-messages','save-lobby-announcement']) { assert.ok(newsletter.includes('hog:access:' + action)); }
  assert.match(newsletter, /Zusatzmeldung jetzt an Abonnenten senden/); assert.match(newsletter, /Dies speichert die Vorlage nicht/);
  assert.match(newsletter, /max: 300/); assert.match(newsletter, /max: 600/);
});

test('erhält Intervalle, öffentliche Hinweise und die bestehenden Befehlskürzel', () => {
  const reminders = read('app/game-access-reminders.js') + read('app/game-access-channel-messages.js'), editor = read('app/game-access-template-editor.js');
  assert.match(reminders, /\[15, 30, 60, 90, 120, 180\]/); assert.match(reminders, /commandShortcuts: true/);
  assert.match(reminders, /hog:access:save-reminders/); assert.match(reminders, /hog:access:send-reminder/);
  assert.match(editor, /\['\/games', '\/join <Spiel-ID> <Lobby-ID>', '\/newsletter', '\/newsletter aus', '\/bug'\]/);
});

test('gliedert die Saisonplanung und erhält Teilnehmer, Archiv und Auszahlungsaktionen', () => {
  const plan = read('app/game-access-season-plan.js'), season = read('app/game-access-season.js');
  for (const label of ['Name und Beschreibung','Zeitraum','Teilnahme-Einsatz','Spielauswahl','Zusammenfassung und Freigabe']) { assert.ok(plan.includes(label)); }
  assert.match(plan, /aria-invalid/); assert.match(plan, /getTimezoneOffset/); assert.match(plan, /entryFeeCents/);
  for (const label of ['Teilnehmer & Einzahlungen','Saison-Historie','Fehlgeschlagene Auszahlungen erneut versuchen','Würdigung für Saisonunterstützung','Mindestbetrag: ']) { assert.ok(season.includes(label)); }
  assert.match(season, /hog:access:season-retry-payouts/); assert.match(season, /hog:access:season-end/);
  assert.match(season, /hog:access:save-donation-texts/); assert.match(season, /min: 24, max: 300/);
});

test('schützt offene Entwürfe beim bewussten Abschluss und wartet auf zugeordnete Antworten', () => {
  const access = read('app/game-access.js');
  assert.match(access, /HogAccessDrafts\.capture/); assert.match(access, /HogAccessDrafts\.mount/);
  assert.match(access, /result\.requestId === pending\.id/); assert.match(access, /HogAccessDrafts\.finish\(pending\.key, result\.ok/);
  assert.match(access, /Verwerfen und schließen/); assert.match(access, /„Fertig“ speichert keine Texte/);
  assert.match(access, /newsletter-send\|send-reminder/); assert.match(access, /beforeunload/);
});

test('bietet freiwillige Spenden für den Topf der nächsten Saison getrennt von der Anmeldung an', () => {
  const season = fs.readFileSync(path.join(client, 'app', 'menu-season.js'), 'utf8');
  assert.match(season, /Nächste Saison unterstützen/); assert.match(season, /hog:menu:season-donate/); assert.match(season, /meldet dich nicht zur Saison an/); assert.match(season, /öffentlich mit deinem Nick bedankt/);
});


test('erklärt ein zu niedriges Tageslimit direkt in der Saisonansicht', () => {
  const season = fs.readFileSync(path.join(client, 'app', 'menu-season.js'), 'utf8');
  const seasonStyles = fs.readFileSync(path.join(client, 'styles', 'menu-season.css'), 'utf8');
  assert.match(season, /function limitHelp\(required\)/); assert.match(season, /Knuddelzugriff-Einstellungen für diesen Channel/); assert.match(season, /Tageslimit aktualisieren/); assert.match(season, /executeSlashCommand\('\/knuddelzugriff'/); assert.match(season, /channelName/); assert.match(season, /menu-season-empty/);
  assert.match(seasonStyles, /menu-season-empty\{[^}]*overflow-y:auto;[^}]*overscroll-behavior:contain/);
});


test('zentriert begrenzte Menüansichten innerhalb des Overlays', () => {
  const season = fs.readFileSync(path.join(client, 'styles', 'menu-season.css'), 'utf8');
  const help = fs.readFileSync(path.join(client, 'styles', 'menu-player-help.css'), 'utf8');
  const newsletter = fs.readFileSync(path.join(client, 'styles', 'menu-newsletter.css'), 'utf8');
  assert.match(season, /\.menu-season\{[^}]*max-width:540px;[^}]*margin-inline:auto/);
  assert.match(help, /\.menu-player-help\{[^}]*max-width:560px;[^}]*margin-inline:auto/);
  assert.match(newsletter, /\.menu-newsletter\{[^}]*max-width:510px!important;[^}]*margin-inline:auto/);
});


test('spannt den gemeinsamen Overlayrahmen bis an den Popuprand', () => {
  const frame = fs.readFileSync(path.join(client, 'styles', 'overlay-frame.css'), 'utf8');
  assert.match(frame, /html,\.hog-overlay-page\{[^}]*height:100%/);
  assert.match(frame, /html,\.hog-overlay-page\{[^}]*padding:0/);
  assert.match(frame, /\.hog-overlay-frame\{[^}]*height:100%/);
  ['game-access.html', 'result-announcements.html', 'lobby-panel.html', 'season-setup.html', 'menu.html'].forEach((file) => {
    const html = fs.readFileSync(path.join(client, file), 'utf8');
    assert.match(html, /hog-overlay-page/);
    assert.match(html, /hog-overlay-frame/);
  });
});
