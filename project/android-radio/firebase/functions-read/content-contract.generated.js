// Generiert aus functions/content-contract.js; nur dort bearbeiten.
// Führender gemeinsamer Inhaltsvertrag; Browser- und Read-Fassungen werden daraus erzeugt.
const PAGE_IDS = ['start', 'team', 'wunschbox', 'sendeplan', 'historie', 'hoerercharts'];
const DEFAULT_PAGES = {
  start: { heading: 'Die Mischung macht’s.', intro: 'Schön, dass du da bist. Mach’s dir bequem, entdecke unser Radio und schalte ein, wenn dir nach guter Musik ist.', welcomeHeading: '', welcomeContent: { version: 1, blocks: [] } },
  team: { heading: 'Wir sind das Team hinter dem Sound.', intro: 'Mit Leidenschaft für Musik und einem offenen Ohr für euch.' },
  wunschbox: { heading: 'Welcher Song darf’s für dich sein?', intro: 'Dein Musikwunsch direkt ins Studio.' },
  sendeplan: { heading: 'Dein Sendeplan für die ganze Woche.', intro: 'Die Mischung macht’s – entdecke dein Programm.' },
  historie: { heading: 'Welcher Song war das gerade?', intro: 'Die letzten Songs aus unserem Programm – zum Wiederfinden und Weiterentdecken.' },
  hoerercharts: { heading: 'Ab in die Charts', intro: 'Manche Songs bleiben hängen, andere werden zu echten Lieblingsliedern. Hier gebt ihr den Ton an und bringt die Musik nach oben, die euch begeistert.\n\nAus euren Favoriten werden Monat für Monat unsere Hörercharts. Ob geliebter Klassiker oder frische Entdeckung – jede Stimme mischt mit.\n\nWie gefallen dir die zuletzt gespielten Songs?' },
};
function object(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) throw new Error('Das Inhaltsformat ist ungültig.');
}
function plainText(value, max, required = false, multiline = false) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) || (!multiline && /[\r\n\t]/.test(value)) || (required && !value.trim())) throw new Error(`Bitte verwende höchstens ${max} Zeichen${multiline ? '' : ' ohne Zeilenumbruch'}.`);
  return value.trim();
}
function fromPlain(value) {
  if (typeof value !== 'string') throw new Error('Der Text ist ungültig.');
  return { version: 1, blocks: value ? value.replace(/\r\n?/g, '\n').split('\n').map(text => ({ type: 'paragraph', runs: [{ text }] })) : [] };
}
function richText(value, max) {
  object(value, ['version', 'blocks']);
  if (value.version !== 1 || !Array.isArray(value.blocks) || value.blocks.length > max + 1) throw new Error('Das Inhaltsformat ist ungültig.');
  let spans = 0, nodes = 0;
  const runs = values => {
    if (!Array.isArray(values) || values.length > 300) throw new Error('Zu viele Textabschnitte.');
    return values.map(run => {
      object(run, ['text', 'strong', 'em']);
      if (++spans > 6001 || typeof run.text !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(run.text) || ['strong', 'em'].some(key => run[key] !== undefined && typeof run[key] !== 'boolean')) throw new Error('Der Textabschnitt ist ungültig.');
      return { text: run.text, ...(run.strong ? { strong: true } : {}), ...(run.em ? { em: true } : {}) };
    });
  };
  const blocks = value.blocks.map(block => {
    if (++nodes > 6001) throw new Error('Zu viele Inhaltsblöcke.');
    if (block.type === 'paragraph') { object(block, ['type', 'runs']); return { type: 'paragraph', runs: runs(block.runs) }; }
    object(block, ['type', 'items']);
    if (!['bulletList', 'orderedList'].includes(block.type) || !Array.isArray(block.items) || !block.items.length || block.items.length > 100) throw new Error('Die Liste ist ungültig.');
    return { type: block.type, items: block.items.map(item => { if (++nodes > 6001) throw new Error('Zu viele Listenpunkte.'); object(item, ['runs']); return { runs: runs(item.runs) }; }) };
  });
  const result = { version: 1, blocks };
  if (richPlain(result).length > max) throw new Error(`Bitte verwende höchstens ${max} Zeichen.`);
  return result;
}
function richPlain(value) {
  return value.blocks.flatMap(block => block.type === 'paragraph' ? [block.runs.map(run => run.text).join('')] : block.items.map(item => item.runs.map(run => run.text).join(''))).join('\n');
}
function pageContent(pageId, content) {
  if (!PAGE_IDS.includes(pageId)) throw new Error('Diese Seite ist unbekannt.');
  object(content, ['schemaVersion', 'heading', 'intro', ...(pageId === 'start' ? ['welcomeHeading', 'welcomeContent'] : [])]);
  if (content.schemaVersion !== 1) throw new Error('Die Inhaltsversion wird nicht unterstützt.');
  return { schemaVersion: 1, heading: plainText(content.heading, 160, true), intro: plainText(content.intro, 500, false, true),
    ...(pageId === 'start' ? { welcomeHeading: plainText(content.welcomeHeading, 160), welcomeContent: richText(content.welcomeContent, 6000) } : {}) };
}
function publicPage(pageId, stored) {
  if (!PAGE_IDS.includes(pageId)) throw new Error('Diese Seite ist unbekannt.');
  const value = stored || { ...DEFAULT_PAGES[pageId], schemaVersion: 1, revision: 0 };
  if (!Number.isSafeInteger(value.revision) || value.revision < 0) throw new Error('Die Inhaltsrevision ist ungültig.');
  const content = pageContent(pageId, { schemaVersion: value.schemaVersion, heading: value.heading, intro: value.intro,
    ...(pageId === 'start' ? { welcomeHeading: value.welcomeHeading, welcomeContent: value.welcomeContent } : {}) });
  return { pageId, revision: value.revision, ...content };
}
function revisions(value = {}) {
  object(value, ['schemaVersion', 'pages', 'team']);
  if (value.schemaVersion !== undefined && value.schemaVersion !== 1) throw new Error('Das Änderungssignal ist ungültig.');
  object(value.pages || {}, PAGE_IDS);
  const number = value => { if (!Number.isSafeInteger(value) || value < 0) throw new Error('Die Revision ist ungültig.'); return value; };
  return { schemaVersion: 1, pages: Object.fromEntries(PAGE_IDS.map(id => [id, number(value.pages?.[id] ?? 0)])), team: number(value.team ?? 0) };
}
module.exports = { PAGE_IDS, DEFAULT_PAGES, plainText, fromPlain, richText, richPlain, pageContent, publicPage, revisions };
