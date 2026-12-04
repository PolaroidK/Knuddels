import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCaseAnalysis } from '../../../src/case-analysis.mjs';
import { distributionPath } from '../../../tools/build.mjs';
test('Gemeinsamer EMS-Abgleich ordnet Unicode und Sonderzeichen strikt zu und ist eingebettet', async () => {
  const api = createCaseAnalysis();
  const match = (email, nick, entryMail, entryNick) => !!api.selectReported([{ role: 'reported', nick: entryNick, email: entryMail }], { email, nick });
  assert(match('', 'Jörg', '', 'Jo\u0308rg'));
  assert(match('grüße@example.de', '', 'grüße@example.de', 'Nick'));
  assert(match('weiß@example.de', '', 'weiß@example.de', 'Nick'));
  assert(match('', 'Älex&ß-Test_2', '', 'A\u0308lex&ß-Test_2'));
  assert(match('grüße+team&test@example.de', '', 'grüße+team&test@example.de', 'Nick'));
  assert(match('', 'Dollar$§', '', 'Dollar$§'));
  assert(match('test$§@example.de', '', 'test$§@example.de', 'Nick'));
  assert(!match('', 'Müller', '', 'Mueller'));
  assert(!match('test@example.invalid', 'AndererNick', 'test@example.invalid', 'Nick'), 'Nick und E-Mail werden gemeinsam statt alternativ verglichen.');
  for (const [name, module] of [['extended_admincall.js', 'admincall/case-context.mjs'], ['Extended_EMS.js', 'ems/analysis.mjs']]) {
    const source = readFileSync(new URL('../../../src/' + module, import.meta.url), 'utf8');
    assert(source.includes("from '../case-analysis.mjs'"));
    assert(!source.includes('function normalizeLookupValue') && !source.includes('function isTargetEmsUser'));
    const delivered = readFileSync(distributionPath(name), 'utf8');
    assert(delivered.includes(createCaseAnalysis.toString()), 'Der vollständige gemeinsame Baustein ist eingebettet: ' + name);
  }
});
