import test from 'node:test';
import assert from 'node:assert/strict';
import { claimQuotes, formatQuote, hasFormatCharacters, quoteColor, remainingQuotes, toggleQuote } from '../../../src/admincall/quote-text.mjs';

const make = (key, author, statement, timestamp = '29.11.2026, 20:28 Uhr', highlighted = false) => {
  const data = { author, statement, timestamp };
  return { key, ...data, block: formatQuote(data, highlighted) };
};
const quotes = [make('a', 'Böser', 'Erstens', undefined, true), make('b', 'Anna', 'Zweitens'), make('c', 'Böser', 'Drittens', '29.11.2026, 20:30 Uhr', true)];
const run = (content, key, known = new Set(), list = quotes) => toggleQuote(content, list, key, known);

test('Protokollzeile: Farbe nur für Nick und Aussage, Zeitangabe neutral', () => {
  assert.deepEqual(quoteColor, { start: '°R°', end: '°r°' });
  assert.equal(quotes[0].block, '°R°Böser: Erstens°r°\n29.11.2026, 20:28 Uhr');
  assert.equal(quotes[1].block, 'Anna: Zweitens\n29.11.2026, 20:28 Uhr');
  assert.equal(formatQuote({ author: '', statement: 'Ohne Verfasser', timestamp: '' }, false), 'Ohne Verfasser');
  for (const char of ['_', '°', '#', '§', '"']) assert(hasFormatCharacters({ author: 'A', statement: 'x' + char }));
  assert(!hasFormatCharacters({ author: 'A', statement: 'Normal!' }));
});

test('Protokollreihenfolge ist unabhängig von der Klickreihenfolge; Entfernen stellt den Text wieder her', () => {
  let text = run('', 'c').content;
  text = run(text, 'a').content;
  text = run(text, 'b').content;
  assert.equal(text, quotes.map(quote => quote.block).join('\n\n'));
  text = run(text, 'b').content;
  assert.equal(text, quotes[0].block + '\n\n' + quotes[2].block);
  assert.equal(run(run(text, 'a').content, 'c').content, '');
});

test('eigener Text bleibt erhalten; ohne eindeutige Position folgt das Ende', () => {
  const own = 'Eigene Einordnung.\n\n' + quotes[1].block + '\n\nEigener Abschluss.';
  assert.equal(run(own, 'a').content, 'Eigene Einordnung.\n\n' + quotes[0].block + '\n\n' + quotes[1].block + '\n\nEigener Abschluss.');
  assert.equal(run(own, 'c').content, own + '\n\n' + quotes[2].block);
  assert.equal(run(own, 'b').content, 'Eigene Einordnung.\n\nEigener Abschluss.');
  const swapped = quotes[2].block + '\n\n' + quotes[1].block;
  assert.equal(run(swapped, 'a').content, swapped + '\n\n' + quotes[0].block, 'Umgestellte Zeilen ergeben keine eindeutige Position.');
  for (const placeholder of ['', '#', '[CHATTEXT]']) assert.equal(run(placeholder, 'a').content, quotes[0].block);
});

test('veränderte Zeilen werden nicht gelöscht, vollständig entfernte lassen sich neu übernehmen', () => {
  const known = new Set(['a']);
  for (const changed of ['°R°Böser: Erstens, ergänzt°r°\n29.11.2026, 20:28 Uhr', '°R°Anders: Text°r°\n29.11.2026, 20:28 Uhr', 'Böser: Erstens\n29.11.2026, 20:29 Uhr', '°R°Böser: Erstens°r°\nkeine Zeit']) {
    assert.deepEqual(run(changed, 'a', known), { action: 'modified', content: changed });
    assert(remainingQuotes(changed, quotes, known).has('a'));
  }
  assert.equal(run('Böser: Erstens', 'a').action, 'modified', 'Auch nach Neuladen wird derselbe Wortlaut ohne Farbe erkannt.');
  assert.equal(run('Eigener Text', 'a', known).action, 'added');
  assert.equal(remainingQuotes('Eigener Text', quotes, known).size, 0);
  assert.equal(run(quotes[0].block, 'b').action, 'added', 'Gleiche Minute einer fremden Zeile zählt nicht als Veränderung.');
});

test('eigener Text mit Nick blockiert kein erneutes Übernehmen', () => {
  for (const text of ['Böser: siehe oben', '°R°Böser: siehe oben°r°', 'Böser: E', 'Böser:']) {
    assert.equal(run(text, 'a', new Set(['a'])).action, 'added', text);
    assert(!remainingQuotes(text, quotes, new Set(['a'])).has('a'));
  }
  assert.equal(run('Böser: Erstens und mehr', 'a', new Set(['a'])).action, 'modified');
  assert.equal(run('Böser: Anders\n29.11.2026, 20:28 Uhr', 'a').action, 'modified', 'Nach Neuladen eindeutig über Verfasser und Zeit.');
  const same = [...quotes, make('d', 'Böser', 'Ganz anders')];
  assert.equal(run('Böser: Anders\n29.11.2026, 20:28 Uhr', 'a', new Set(), same).action, 'added', 'Bei mehreren möglichen Zeilen wird nichts geraten.');
});

test('gleichlautende Zeilen werden getrennt gezählt und bekannte bevorzugt', () => {
  const same = [make('x', 'A', 'Hallo'), make('y', 'A', 'Hallo'), make('z', 'A', 'Hallo')];
  const block = same[0].block;
  assert.deepEqual([...claimQuotes(block, same, new Set()).claims.keys()], ['x']);
  assert.deepEqual([...claimQuotes(block, same, new Set(['y'])).claims.keys()], ['y']);
  const two = run(block, 'z', new Set(['y']), same);
  assert.equal(two.content, block + '\n\n' + block);
  assert.deepEqual([...claimQuotes(two.content, same, new Set(['y', 'z'])).claims.keys()], ['y', 'z']);
  assert.equal(run(two.content, 'y', new Set(['y', 'z']), same).content, block);
});
