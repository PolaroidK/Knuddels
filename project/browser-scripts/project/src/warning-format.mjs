// Derselbe Formatvertrag wird beim Build und in der Einstellungsoberfläche verwendet.
// Einzige Stelle für die Grenzen des Verwarnungsmakros.
// maxLength: Macros dürfen laut Chatbutler James höchstens 500 Zeichen haben.
export const macroLimits = Object.freeze({ maxLength: 500, maxLineBreaks: 4, minComment: 10, maxComment: 120 });

export const warningCategories = ['commonWarns', 'aetWarns', 'profileContentWarns', 'profilePictureWarns', 'verifyWarns'];
export const caseHeadings = ['AE-Verstoßnummer', 'EMS-Kontrolle', 'Nickbezogene Vorverstöße und Sanktionen (AE)', 'Verstoß dieser Meldung', 'Zusammenfassung / Benennung', 'Sanktion'];
export const warningFields = ['title', 'group', 'description', 'summary', 'text', 'comment', 'shortAction'];

// Nur für die einmalige Formatkorrektur vorhandener Vorlagen. Kein Wortlaut
// wird gekürzt; überzählige Absatzgrenzen werden durch Leerzeichen ersetzt.
export function formatWarningMessage(message) {
  const encoded = message.replace(/\r\n|\r|\n/g, '#');
  if ((encoded.match(/#/g) || []).length <= macroLimits.maxLineBreaks) return message;
  const paragraphs = encoded.split(/#+/);
  while (paragraphs.length > macroLimits.maxLineBreaks + 1) paragraphs.splice(0, 2, paragraphs[0] + ' ' + paragraphs[1]);
  return paragraphs.join('#');
}

// Fingerabdrücke der früheren, für das Macro zu langen Standardnachrichten.
// Nur unveränderte Texte werden einmalig durch die Kurzfassung ersetzt.
const longStandardTexts = {
  '145ba226-d912-4f23-8625-33682bb57fe7': '412:62243002',
  '7d778a5b-8af2-4f1d-8ff4-9ac71e97bc6a': '297:6325e07f',
  '1ba33e51-99de-41cc-b601-db44853445e0': '658:d9b72ece',
  '652fcfc7-5a68-4cb1-ba24-323095b97e19': '286:e93b11db',
  'dd60311f-112c-4af4-9b39-6545616b3d48': '632:1d09328f',
  'abc10105-248c-458c-b7bb-b379ad4e6a05': '642:94a040a4',
  'a6ba19fb-ee58-4a0a-945f-ec35b90a6d32': '329:fd69852e',
  'aet-verwarnung-neu': '447:41c3adb9',
  'aet-fall-menschenverachtung': '422:5dc8dca3',
  'aet-fall-rassismus': '399:ce2ac372',
  'aet-fall-antisemitismus': '415:9faaa311',
  'aet-fall-ableismus': '411:24144eba',
  'aet-fall-gewichtsdiskriminierung': '426:11aad92a',
  'aet-fall-misogynie-sexismus': '410:e12c51f2',
  'aet-fall-misandrie': '433:22010fe5',
  'aet-fall-lgbtiq': '467:4069b49d',
  'aet-fall-religioese-intoleranz': '468:356e73b1',
  'aet-fall-gewalt': '454:d640a036',
  'aet-fall-gewaltandrohung': '398:52ef71cb',
  'aet-fall-ns-verherrlichung': '450:30faf53b',
  'aet-fall-ns-belastete-aussage': '470:366b70d0',
  'aet-fall-holocaust': '407:101b3262',
  'aet-fall-sed-ddr-verherrlichung': '467:24371110',
  'aet-fall-religioes': '467:5232134f',
  'aet-fall-afd-propaganda': '398:2bb0f2f1',
  'aet-fall-demagogie': '464:fb40555f',
  'aet-fall-verschwoerung': '517:31653327',
  'fb5fc277-0927-49dd-b31d-c82d932554a3': '419:a6c2fb11',
  '7a94cde0-2930-41d3-ae48-0806abb93a29': '863:f0df84c6'
};
export function isLongStandardText(id, text) {
  const value = text.replace(/(?:#|\r\n|\r|\n|\s)+/g, ' ').trim();
  let hash = 0x811c9dc5;
  for (const char of value) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
  return Object.hasOwn(longStandardTexts, id) && longStandardTexts[id] === value.length + ':' + hash.toString(16);
}

// Nur die frühere Farbe der festen Überschriften entfernen.
export function plainCaseHeadings(template) {
  return caseHeadings.reduce((text, heading) => text.replaceAll('°E°_*' + heading + '*_°r°', '_*' + heading + '*_'), template);
}

// Fallkommentar und kurze Makroparameter bleiben voneinander unabhängig.
export function buildWarningMacro({ nick, comment, message }) {
  const length = Array.from(comment || '').length;
  if (length < macroLimits.minComment || length > macroLimits.maxComment) throw new Error('Der Kurzcomment hat ' + length + ' Zeichen. Erlaubt sind ' + macroLimits.minComment + '–' + macroLimits.maxComment + ' Zeichen.');
  if (!nick?.trim() || !message?.trim()) throw new Error('Empfänger oder Verwarnungsnachricht fehlt.');
  for (const [name, value] of Object.entries({ Empfänger: nick, Kurzcomment: comment, Nachricht: message })) {
    if (value.includes('|')) throw new Error('Das Pipe-Zeichen | ist als Makrotrenner reserviert. Bitte ' + name + ' bearbeiten.');
  }
  if (/[\r\n]/.test(nick + comment)) throw new Error('Empfänger und Kurzcomment müssen jeweils in einer Zeile stehen.');
  const encoded = message.replace(/\r\n|\r|\n/g, '#');
  const breaks = (encoded.match(/#/g) || []).length;
  if (breaks > macroLimits.maxLineBreaks) throw new Error('Die Nachricht hat ' + breaks + ' Zeilenumbrüche. Erlaubt sind höchstens ' + macroLimits.maxLineBreaks + '; ## zählt als zwei Umbrüche.');
  const command = '/macro warn:' + nick + '|' + comment + '|' + encoded;
  // Konservativ UTF-16 einschließlich KCode und Zeichenpaaren zählen.
  // Das Gesamtbudget umfasst auch Befehlspräfix, Empfänger und beide Trenner.
  if (command.length > macroLimits.maxLength) throw new Error('Die Nachricht ergibt einen vollständigen Makrobefehl mit ' + command.length + ' Zeichen. Erlaubt sind höchstens ' + macroLimits.maxLength + ' Zeichen insgesamt. Bitte die Nachricht kürzen.');
  return command;
}

export function validateWarningCollection(value, standard) {
  if (!value || value.schemaVersion !== standard.schemaVersion || value.standardRevision !== standard.standardRevision) {
    throw new Error('Diese Vorlagen stammen aus einem alten oder unbekannten Format. Bitte „Standard laden“ verwenden und gewünschte Anpassungen dort neu eintragen. Es wurde nichts importiert.');
  }
  if (value.messageFormatVersion !== undefined && value.messageFormatVersion !== 1) {
    throw new Error('Das Nachrichtenformat der Vorlagen ist unbekannt. Es wurde nichts importiert.');
  }
  if (value.topicAdditionsVersion !== undefined && value.topicAdditionsVersion !== 1) {
    throw new Error('Die Themenergänzung der Vorlagen ist unbekannt. Es wurde nichts importiert.');
  }
  if (value.shortTextVersion !== undefined && value.shortTextVersion !== 1) {
    throw new Error('Das Kurztextformat der Vorlagen ist unbekannt. Es wurde nichts importiert.');
  }
  if (value.headingFormatVersion !== undefined && value.headingFormatVersion !== 1) {
    throw new Error('Das Überschriftenformat der Vorlagen ist unbekannt. Es wurde nichts importiert.');
  }
  const placeholders = ['number', 'ems', 'historyGap', 'history', 'quote', 'summary', 'sanction'];
  let lastHeading = -1;
  if (typeof value.caseTemplate !== 'string' || placeholders.some(key => value.caseTemplate.split('{' + key + '}').length !== 2)
      || caseHeadings.some(heading => {
        // Fette Überschrift; die frühere farbige Form bleibt gültig, halbe Farbcodes nicht.
        const marker = '_*' + heading + '*_';
        const position = value.caseTemplate.indexOf(marker);
        const opened = value.caseTemplate.slice(0, position).endsWith('°E°');
        const closed = value.caseTemplate.slice(position + marker.length).startsWith('°r°');
        const invalid = position <= lastHeading || value.caseTemplate.split(marker).length !== 2 || opened !== closed;
        lastHeading = position;
        return invalid;
      })) {
    throw new Error('Die gemeinsame AE-Kommentarvorlage ist unvollständig.');
  }
  const ids = new Set();
  for (const category of warningCategories) {
    if (!Array.isArray(value[category])) throw new Error('Die Vorlagenkategorie ' + category + ' fehlt.');
    for (const topic of value[category]) {
      if (!topic || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(topic.id) || ids.has(topic.id)
          || warningFields.some(field => typeof topic[field] !== 'string')
          || !Number.isSafeInteger(topic.order) || topic.order < 0 || topic.kind !== (category === 'aetWarns' ? 'ae' : 'normal')) {
        throw new Error('Eine Vorlage ist ungültig oder ihre Kennung ist doppelt.');
      }
      ids.add(topic.id);
      const originalCategory = warningCategories.find(key => standard[key]?.some(entry => entry.id === topic.id));
      if (originalCategory && originalCategory !== category) throw new Error('Die Themenzuordnung einer Standardvorlage darf nicht geändert werden.');
    }
  }
  return value;
}
