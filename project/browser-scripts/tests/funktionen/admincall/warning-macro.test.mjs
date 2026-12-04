import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWarningMacro, formatWarningMessage, macroLimits } from '../../../src/warning-format.mjs';

test('Q-08: Kurzcomment-Grenzen, Trennzeichen und fehlende Parameter', () => {
  for (const length of [9, 10, 120, 121]) {
    const input = { nick: 'PrüfNickÄ ($&)', comment: 'Ä'.repeat(length), message: 'Hallo!' };
    if (length === 9 || length === 121) assert.throws(() => buildWarningMacro(input), new RegExp(length + ' Zeichen'));
    else assert.equal(buildWarningMacro(input), '/macro warn:PrüfNickÄ ($&)|' + input.comment + '|Hallo!');
  }
  for (const field of ['nick', 'comment', 'message']) {
    assert.throws(() => buildWarningMacro({ nick: 'Testnick', comment: 'Gültiger Comment', message: 'Hallo!', [field]: 'Ungültig | Wert' }), /Makrotrenner/);
  }
  assert.throws(() => buildWarningMacro({ nick: '', comment: 'Gültiger Comment', message: 'Hallo!' }), /Empfänger/);
  assert.throws(() => buildWarningMacro({ nick: 'Testnick', comment: 'Gültiger\nComment', message: 'Hallo!' }), /einer Zeile/);
});

test('Q-09: Nachricht erhält KCode und wörtliche Maskierungen, echte Umbrüche werden #', () => {
  const message = 'Hallo Ä!\r\n\r\n°E°_*Text*_°r° \\_ #\\n wörtlich\nEnde';
  assert.equal(buildWarningMacro({ nick: 'Ä', comment: '10 Zeichen', message }),
    '/macro warn:Ä|10 Zeichen|Hallo Ä!##°E°_*Text*_°r° \\_ #\\n wörtlich#Ende');
});

test('Gesamtgrenze: 500 Zeichen einschließlich Präfix, Nick, Kurzcomment, Trennzeichen und KCode', () => {
  const macro = message => buildWarningMacro({ nick: 'PrüfNickÄ', comment: 'Gültiger Comment', message });
  const prefix = '/macro warn:PrüfNickÄ|Gültiger Comment|';
  assert.deepEqual(macroLimits, { maxLength: 500, maxLineBreaks: 4, minComment: 10, maxComment: 120 });
  const available = macroLimits.maxLength - prefix.length;
  for (const length of [available - 1, available]) assert.equal(macro('Ä'.repeat(length)), prefix + 'Ä'.repeat(length));
  assert.throws(() => macro('Ä'.repeat(available + 1)), /Nachricht.*501.*500/);
  for (const length of [1999, 2000]) assert.throws(() => macro('Ä'.repeat(length)), /Makrobefehl.*500 Zeichen insgesamt/);
  assert.throws(() => macro('Ä'.repeat(2001)), /Makrobefehl.*500 Zeichen insgesamt/);
  const emojiCount = Math.floor(available / 2);
  assert.equal(macro('😀'.repeat(emojiCount)).split('|')[2], '😀'.repeat(emojiCount));
  assert.throws(() => macro('😀'.repeat(emojiCount + 1)), /Makrobefehl.*500 Zeichen insgesamt/);
  assert.throws(() => macro('😀'.repeat(1001)), /Makrobefehl.*500 Zeichen insgesamt/);
  assert.equal(macro('Ä'.repeat(available - 1) + '\r\n').length, 500);
  assert.throws(() => macro('Ä'.repeat(2000) + '\n'), /Makrobefehl.*500 Zeichen insgesamt/);
  assert.equal(macro('Hallo##Absatz\r\nZeile\rEnde').split('|')[2], 'Hallo##Absatz#Zeile#Ende');
  for (const message of ['Hallo#####Ende', 'Hallo##Absatz\r\nZeile\rEnde\nMehr']) {
    assert.throws(() => macro(message), /Nachricht.*5 Zeilenumbrüche.*höchstens 4/);
  }
  const nick = 'Nick Ä \\ ($&)', comment = 'Eigener Comment mit \\ und Leerzeichen';
  const literalPrefix = '/macro warn:' + nick + '|' + comment + '|';
  const body = 'Ä'.repeat(macroLimits.maxLength - literalPrefix.length - 10) + '°E° \\_ #X!';
  const command = buildWarningMacro({ nick, comment, message: body });
  assert.equal(command.length, 500);
  assert.equal(command, literalPrefix + body);
  assert.throws(() => buildWarningMacro({ nick: nick + 'X', comment, message: body }), /501.*500/);
  assert.throws(() => buildWarningMacro({ nick, comment: comment + 'X', message: body }), /501.*500/);
});

test('einmalige Formatkorrektur erhält Wortlaut, KCode und wörtliche Maskierungen', () => {
  const original = 'Hallo Ä!##Einleitung##°E°_*Absatz*_°r° \\_ \\n##Weiter##Noch mehr##Ende';
  const formatted = formatWarningMessage(original);
  assert.equal((formatted.match(/#/g) || []).length, 4);
  const words = value => value.replace(/#+|\r\n|\r|\n/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(words(formatted), words(original));
  assert.equal(formatWarningMessage(formatted), formatted);
  const valid = 'Hallo##Absatz\r\nEnde';
  assert.equal(formatWarningMessage(valid), valid, 'Bereits gültige Formatierung bleibt unverändert.');
});
