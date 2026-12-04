import test from 'node:test';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { createCaseAnalysis } from '../../../src/case-analysis.mjs';
test('Gemeinsamer EMS-Transport behandelt HTTP-/Loginfehler, Zeitlimit und Abbruch', async () => {
  // Derselbe Transport wie im ausgelieferten Script, nur die Gegenstelle ist künstlich.
  function transport(reply) {
    let aborted = 0;
    const api = runInNewContext('(' + createCaseAnalysis.toString() + ')()', {
      setTimeout, clearTimeout, URL, Intl, Date,
      DOMParser: class { parseFromString(text) { return { text }; } },
      GM_xmlhttpRequest: options => { queueMicrotask(() => reply(options)); return { abort() { aborted++; options.onabort(); } }; }
    });
    return { api, aborted: () => aborted };
  }
  const success = transport(options => options.onload({ status: 200, responseText: '<div id="content">Künstlicher Fall</div>' }));
  assert.equal((await success.api.gmRequest('https://fixture.knuddels.de/ac/ac_viewcase.pl?id=1')).text, '<div id="content">Künstlicher Fall</div>');
  for (const reply of [
    options => options.onload({ status: 503, responseText: 'Fehler' }),
    options => options.onload({ status: 200, responseText: '<html>Login</html>', finalUrl: 'https://fixture.knuddels.de/login' }),
    options => options.onload({ status: 200, responseText: '<div></div>', finalUrl: 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=2' }),
    options => options.onload({ status: 200, responseText: '<div></div>', finalUrl: 'https://andere.invalid/ac/ac_viewcase.pl?id=1' }),
    options => options.onerror(), options => options.ontimeout()
  ]) await assert.rejects(transport(reply).api.gmRequest('https://fixture.knuddels.de/ac/ac_viewcase.pl?id=1'), /fehlgeschlagen|Zeitüberschreitung|anderen Meldung/);
  const timeout = transport(() => {});
  await assert.rejects(timeout.api.gmRequest('https://fixture.knuddels.de/ac/ac_viewcase.pl?id=1', { timeout: 5 }), /Zeitüberschreitung/);
  assert.equal(timeout.aborted(), 1);
  const controller = new AbortController(), canceled = transport(() => {});
  const pending = canceled.api.gmRequest('https://fixture.knuddels.de/ac/ac_viewcase.pl?id=1', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(canceled.aborted(), 1);
});
