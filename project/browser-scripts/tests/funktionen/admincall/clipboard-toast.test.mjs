import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { bundleModules } from '../../../tools/bundle-modules.mjs';
import { runInNewContext } from 'node:vm';
test('Kopierhinweise bleiben beim Seitenwechsel erhalten, auch bei gesperrtem Browserspeicher', async () => {
  const source = bundleModules(fileURLToPath(new URL('../../../src/admincall/main.mjs', import.meta.url)));
  const functions = ['saveClipboardToast', 'readClipboardToast', 'clearClipboardToast',
      'showClipboardToast', 'restoreClipboardToast', 'copyToClipboard'].map(name => {
      const fn = source.match(new RegExp(`function ${name}\\([^\\n]*\\)\\s*\\{[\\s\\S]*?\\n\\}`))?.[0];
      assert.ok(fn, `Kopierfunktion ${name} vorhanden`);
      return fn;
  }).join('\n');
  assert.ok(/initExtensions\(\);\s+restoreClipboardToast\(\);/.test(source), 'Kopierhinweis wird auch auf Übersichten und anderen Folgeseiten wiederhergestellt');

  function storage() {
      const data = new Map();
      return {
          getItem: key => data.get(key) ?? null,
          setItem: (key, value) => data.set(key, value),
          removeItem: key => data.delete(key)
      };
  }

  function page({ session = storage(), local = storage(), writeText = async () => {},
      fallback = false, reportKey = 'aetAdminComment_123456', referrer = '', currentUser = 'Testadmin', timeoutMs } = {}) {
      const toasts = [];
      const writes = [];
      const context = {
          window: { sessionStorage: session, localStorage: local,
              location: { href: 'https://example.invalid/ac/ac_editcase.pl?id=123456' } },
          document: { referrer },
          baseVariables: { currentUser },
          getAetAdminCommentStorageKey: () => reportKey,
          navigator: { clipboard: { writeText: text => { writes.push(text); return writeText(text); } } },
          fallbackCopy: () => fallback,
          showModernToast: (message, duration) => toasts.push({ message, duration }),
          console: { warn() {} },
          setTimeout: (callback, delay) => { const timer = setTimeout(callback, timeoutMs ?? delay); timer.unref(); return timer; },
          clearTimeout,
          $: () => ({ text(value) { this.value = value; return this; }, html() {
              return this.value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
          } })
      };
      const api = runInNewContext(`${functions}\n({ copyToClipboard, restoreClipboardToast })`, context);
      return { ...api, toasts, writes, session, local };
  }

  const command = '/comment Testnick: 2. AE-Verstoß | Testgrund | VW & Aufklärung | *123.456';
  const success = 'Admincomment-Befehl wurde automatisch in die Zwischenablage kopiert.';
  const options = { restoreAfterNavigation: true };
  const settle = () => new Promise(resolve => setImmediate(resolve));

  const edit = page();
  edit.copyToClipboard(command, success, options);
  assert.equal(JSON.parse(edit.session.getItem('acClipboardToast')).status, 'pending', 'Vor dem asynchronen Kopieren wird nur ein unbestätigter Versuch gesichert');
  await settle();
  assert.equal(JSON.parse(edit.session.getItem('acClipboardToast')).status, 'success', 'Erst die erfüllte Zwischenablage-Anfrage bestätigt den Erfolg');
  const overview = page({ session: edit.session, local: edit.local, reportKey: null });
  overview.restoreClipboardToast();
  assert.equal(overview.toasts.length, 1, 'Die Folgeseite zeigt den Kopierhinweis auch ohne Meldenummer');
  assert.ok(overview.toasts[0].message.includes(success) && overview.toasts[0].message.includes('/comment Testnick:'), 'Der Toast zeigt Erfolg und Befehlsvorschau');
  assert.ok(overview.toasts[0].message.includes('VW &amp; Aufklärung'), 'Die Befehlsvorschau wird als Text maskiert');
  assert.equal(overview.writes.length, 0, 'Die Folgeseite bestätigt das Ergebnis ohne erneutes Kopieren');
  overview.restoreClipboardToast();
  const reloaded = page({ session: edit.session, local: edit.local });
  reloaded.restoreClipboardToast();
  assert.equal(overview.toasts.length, 1, 'Der Hinweis wird nach dem Seitenwechsel nur einmal angezeigt');
  assert.equal(reloaded.toasts.length, 0, 'Erneutes Laden zeigt den verbrauchten Hinweis nicht wieder');
  assert.equal(edit.local.getItem('acClipboardToast'), null, 'Auch die lokale Kopie wird nach der Anzeige entfernt');

  for (const fallback of [false, true]) {
      const failed = page({ writeText: () => Promise.reject(new Error('Abgewiesen')), fallback });
      failed.copyToClipboard(command, success, options);
      await settle();
      const completed = page({ session: failed.session, local: failed.local });
      completed.restoreClipboardToast();
      assert.ok(completed.toasts[0].message.includes(fallback ? success : 'Kopieren fehlgeschlagen'), 'Ein fehlgeschlagener Kopierversuch meldet nur bei erfolgreichem Ersatzverfahren Erfolg');
      if (!fallback) {
          assert.ok(completed.toasts[0].message.includes('clipboardFallback'), 'Bei Fehlschlag bleibt der Befehl zum manuellen Übernehmen sichtbar');
          assert.equal(completed.toasts[0].duration, 20000, 'Der Fehlerhinweis bleibt länger sichtbar');
      }
  }

  const pending = page({ writeText: () => new Promise(() => {}) });
  pending.copyToClipboard(command, success, options);
  const interrupted = page({ session: pending.session, local: pending.local });
  interrupted.restoreClipboardToast();
  assert.ok(interrupted.toasts[0].message.includes('nicht bestätigt'), 'Ein Seitenwechsel vor der Rückmeldung erzeugt keine falsche Erfolgsbestätigung');

  const newSessionSource = page();
  newSessionSource.copyToClipboard(command, success, options);
  await settle();
  const unrelated = page({ local: newSessionSource.local, reportKey: 'aetAdminComment_999999' });
  unrelated.restoreClipboardToast();
  assert.equal(unrelated.toasts.length, 0, 'Ein anderer Tab verbraucht den Hinweis nicht für einen fremden Fall');
  assert.ok(newSessionSource.local.getItem('acClipboardToast'), 'Der Hinweis bleibt für die passende Folgeseite erhalten');
  const newSession = page({ local: newSessionSource.local });
  newSession.restoreClipboardToast();
  assert.equal(newSession.toasts.length, 1, 'Die passende Abschlussansicht kann den Hinweis in einer neuen Sitzung anzeigen');

  const referrerSource = page();
  referrerSource.copyToClipboard(command, success, options);
  await settle();
  const referrerOverview = page({ local: referrerSource.local, reportKey: null,
      referrer: 'https://example.invalid/ac/ac_editcase.pl?id=123456' });
  referrerOverview.restoreClipboardToast();
  assert.equal(referrerOverview.toasts.length, 1, 'Auch eine neue Übersichtssitzung kann den Hinweis anhand der Herkunftsseite zuordnen');

  for (const value of ['{ungültig', JSON.stringify({ status: 'success' })]) {
      const invalid = page();
      invalid.session.setItem('acClipboardToast', value);
      invalid.restoreClipboardToast();
      assert.equal(invalid.toasts.length, 0, 'Ungültige Speicherdaten lösen keinen Toast aus');
  }
  const expired = page();
  expired.copyToClipboard(command, success, options);
  await settle();
  const oldNotice = { ...JSON.parse(expired.session.getItem('acClipboardToast')), saved: Date.now() - 121000 };
  for (const target of [expired.session, expired.local]) target.setItem('acClipboardToast', JSON.stringify(oldNotice));
  expired.restoreClipboardToast();
  assert.equal(expired.toasts.length, 1, 'Ein abgelaufener Hinweis wird nach dem ursprünglichen Kopierhinweis nicht erneut angezeigt');
  assert.equal(expired.local.getItem('acClipboardToast'), null, 'Abgelaufene Hinweise werden entfernt');

  const switched = page();
  switched.copyToClipboard(command, success, options);
  await settle();
  const otherUser = page({ session: switched.session, local: switched.local, currentUser: 'Anderer Admin' });
  otherUser.restoreClipboardToast();
  assert.equal(otherUser.toasts.length, 0, 'Nach einem Kontowechsel wird kein fremder Kopierhinweis angezeigt');

  const normal = page();
  normal.copyToClipboard('/m Testnick:Hallo!');
  await settle();
  assert.equal(normal.toasts.length, 1, 'Normales Kopieren zeigt weiterhin sofort einen Toast');
  assert.equal(normal.session.getItem('acClipboardToast'), null, 'Normales Kopieren hinterlegt keinen Hinweis für Folgeseiten');
  const compact = page();
  assert.equal(await compact.copyToClipboard('/macro warn:Testnick|Gültiger Comment|Hallo!', 'Macro Warn Ableismus übernommen', { compact: true, restoreAfterNavigation: true }), true);
  assert.equal(compact.toasts[0].message, 'Macro Warn Ableismus übernommen', 'Verwarnung bestätigt kurz ohne Befehlsvorschau');
  const compactNext = page({ session: compact.session, local: compact.local });
  compactNext.restoreClipboardToast();
  assert.equal(compactNext.toasts[0].message, 'Macro Warn Ableismus übernommen');
  assert.equal(JSON.parse(compact.session.getItem('acClipboardToast') || 'null'), null, 'Verbrauchter kompakter Hinweis bleibt nicht gespeichert.');
  const timed = page({ writeText: () => new Promise(() => {}), timeoutMs: 1 });
  const timeoutResult = timed.copyToClipboard('/macro warn:Testnick|Gültiger Comment|Hallo!', 'Macro Warn Ableismus übernommen', { compact: true });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(await timeoutResult, false, 'Ausbleibende Clipboard-Bestätigung wird als fehlgeschlagen aufgelöst.');
  assert.match(timed.toasts[0].message, /Kopieren fehlgeschlagen/);
  assert(!timed.toasts[0].message.includes('/macro warn:'), 'Kompakter Fehlerhinweis enthält keinen Makrotext.');
  const overwritten = page();
  overwritten.copyToClipboard(command, success, options);
  await settle();
  overwritten.copyToClipboard('/m Testnick:Hallo!');
  await settle();
  assert.equal(overwritten.session.getItem('acClipboardToast'), null, 'Ein späterer Kopiervorgang entfernt den früheren Abschlusshinweis');

  let finishCopy;
  const delayed = page({ writeText: text => text === command
      ? new Promise(resolve => { finishCopy = resolve; }) : Promise.resolve() });
  delayed.copyToClipboard(command, success, options);
  delayed.copyToClipboard('/m Testnick:Hallo!');
  finishCopy();
  await settle();
  assert.equal(delayed.session.getItem('acClipboardToast'), null, 'Eine verspätete Rückmeldung stellt einen bereits verworfenen Hinweis nicht wieder her');

  const blocked = new Proxy({}, { get() { throw new Error('Speicher gesperrt'); } });
  const unavailable = page({ session: blocked, local: blocked });
  unavailable.copyToClipboard(command, success, options);
  await settle();
  unavailable.restoreClipboardToast();
  assert.equal(unavailable.toasts.length, 1, 'Gesperrter Browserspeicher verhindert das eigentliche Kopieren und seinen sofortigen Toast nicht');

});
