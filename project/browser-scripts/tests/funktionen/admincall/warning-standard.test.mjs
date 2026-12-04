import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { webcrypto } from 'node:crypto';
import { buildWarningMacro, caseHeadings, isLongStandardText, macroLimits, validateWarningCollection, warningCategories } from '../../../src/warning-format.mjs';
import { distributionPath } from '../../../tools/build.mjs';

const standard = JSON.parse(readFileSync(new URL('../../../src/Warntexts_default.json', import.meta.url), 'utf8'));
const delivered = readFileSync(distributionPath('extended_admincall.js'), 'utf8');
const modules = Object.fromEntries(delivered.split('// Modul: ').slice(1).map(part => [part.slice(0, part.indexOf('\n')), part.slice(part.indexOf('\n'))]));
const runtime = ['../warning-format.mjs', 'settings-storage.mjs', 'warning-collection.mjs'].map(name => modules[name]).join('\n');
function installation(saved) {
  const manager = new Map(), local = new Map();
  if (saved !== undefined) local.set('warnTexts', typeof saved === 'string' ? saved : JSON.stringify(saved));
  local.set('reportStyle', 'Light');
  local.set('unrelated', 'Erhalten');
  const api = runInNewContext(runtime + '\n({ WarnTextCollection, WarnText, settingStorage })', {
    GM_getValue: (key, fallback) => manager.get(key) ?? fallback,
    GM_setValue: (key, value) => manager.set(key, value), crypto: webcrypto,
    localStorage: { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key) }
  });
  return { ...api, manager, local };
}
// Frühere lange Standardnachrichten als Altstand für die einmalige Kürzung.
const longTexts = {
  "145ba226-d912-4f23-8625-33682bb57fe7": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage beleidigst oder provozierst du andere. Auch wenn dich etwas ärgert, erwarten wir einen respektvollen Umgang. Persönliche Angriffe helfen nicht dabei, einen Streit zu klären.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "7d778a5b-8af2-4f1d-8ff4-9ac71e97bc6a": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Du hast Werbung für eine externe Seite gemacht. Unser Chat soll dem Austausch miteinander dienen. Werbung für fremde Seiten ist hier nicht gestattet.#Verzichte künftig auf solche Werbung und halte dich an unsere AGB und den Knigge.",
  "1ba33e51-99de-41cc-b601-db44853445e0": "Hallo {user}, ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Nachricht überschreitest du die persönlichen Grenzen eines anderen Menschen. Sexuelle Gespräche setzen voraus, dass alle Beteiligten damit einverstanden sind. Unerwünschte sexuelle Bemerkungen oder Anfragen sind hier nicht in Ordnung.#Für sexuelle Gespräche nutze die entsprechenden Erotikchannels. Achte auch dort darauf, dass alle Beteiligten mit dem Gespräch einverstanden sind.#Verzichte künftig auf solche Nachrichten und respektiere die Grenzen anderer. Beachte dazu auch unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "652fcfc7-5a68-4cb1-ba24-323095b97e19": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Du hast öffentlich auf einen externen Messenger oder eine andere Kommunikationsplattform verwiesen. Solche Verweise sind bei Knuddels nicht gestattet.#Verzichte künftig darauf und halte dich an unsere AGB und den Knigge.",
  "dd60311f-112c-4af4-9b39-6545616b3d48": "Hallo {user}, ich habe eine Meldung zu deiner Nachricht erhalten.#Deine öffentliche sexuelle Anfrage passt nicht in diesen Channel. Andere Mitglieder sollten beim normalen Chatten nicht ungefragt mit solchen Anfragen konfrontiert werden.#Für sexuelle Themen gibt es entsprechende Erotic-Channels wie \\_/Erotic\\_, \\_/Matratzensport\\_ oder \\_/Verbotene Spiele\\_. Auch dort müssen alle Beteiligten mit dem Gespräch einverstanden sein.#Verzichte künftig außerhalb entsprechender Channels auf solche öffentlichen Anfragen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "abc10105-248c-458c-b7bb-b379ad4e6a05": "Hallo {user}, ich habe eine Meldung zu deiner Nachricht erhalten.#Du hast öffentlich nach einem sexuellen Rollenspiel gefragt. Solche Anfragen passen nicht in diesen Channel und können andere Mitglieder stören oder ihnen unangenehm sein.#Nutze für sexuelle Themen entsprechende Erotic-Channels wie \\_/Erotic\\_, \\_/Matratzensport\\_ oder \\_/Verbotene Spiele\\_. Achte auch dort darauf, dass alle Beteiligten mit dem Gespräch einverstanden sind.#Verzichte künftig außerhalb entsprechender Channels auf solche öffentlichen Anfragen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "a6ba19fb-ee58-4a0a-945f-ec35b90a6d32": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Für öffentliche Gespräche sind bei Knuddels Deutsch und Englisch vorgesehen. So können andere Mitglieder dem Gespräch folgen und unsere Moderatoren bei Problemen helfen.#Verzichte künftig auf öffentliche Nachrichten in anderen Sprachen und beachte unseren Knigge.",
  "aet-verwarnung-neu": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage hast du eine Grenze überschritten. Auch im Chat kommt es darauf an, wie wir miteinander umgehen. Andere abzuwerten, auszugrenzen oder gegen sie Stimmung zu machen, ist hier nicht in Ordnung.#Verzichte künftig auf solche Aussagen und halte dich an unseren Knigge und die AGB.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-menschenverachtung": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Eine Gruppenzugehörigkeit sagt nichts über den Wert eines Menschen aus. Mit deiner Aussage wertest du Menschen pauschal ab und verstärkst Vorurteile. Jeder Mensch verdient einen respektvollen Umgang.#Verzichte künftig auf solche Abwertungen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-rassismus": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Rassistische Aussagen verletzen Menschen und verstärken Vorurteile. Jeder Mensch verdient den gleichen Respekt. Deshalb ist es nicht in Ordnung, andere auf diese Weise abzuwerten.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-antisemitismus": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Deine Aussage greift antisemitische Vorurteile auf. Solche Aussagen schüren Feindseligkeit gegenüber jüdischen Menschen und können Betroffene tief verletzen. Das möchten wir hier nicht hinnehmen.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-ableismus": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage wertest du Menschen wegen einer Behinderung oder Beeinträchtigung ab. Das ist verletzend und verstärkt Vorurteile. Eine Behinderung macht einen Menschen nicht weniger wert.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-gewichtsdiskriminierung": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Das Körpergewicht eines Menschen ist kein Grund, ihn abzuwerten oder lächerlich zu machen. Solche Aussagen können sehr verletzend sein. Niemand sollte sich hier wegen seines Körpers rechtfertigen müssen.#Verzichte künftig auf solche Bemerkungen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-misogynie-sexismus": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Menschen wegen ihres Geschlechts abzuwerten, ist nicht in Ordnung. Sexistische und frauenfeindliche Aussagen verletzen und tragen dazu bei, dass sich Betroffene hier nicht willkommen fühlen.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-misandrie": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Männer wegen ihres Geschlechts pauschal abzuwerten oder ihnen mit Hass zu begegnen, ist nicht in Ordnung. Männerfeindliche Aussagen verletzen und tragen dazu bei, dass sich Betroffene hier nicht willkommen fühlen.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-lgbtiq": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Niemand sollte hier wegen seiner sexuellen Orientierung, geschlechtlichen Identität oder Geschlechtsmerkmale abgewertet werden. Deine Aussage kann Menschen genau deshalb verletzen oder ausgrenzen. Alle sollen sich bei uns willkommen fühlen können.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-religioese-intoleranz": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Menschen wegen ihres Glaubens oder ihrer religiösen Zugehörigkeit abzuwerten, ist nicht in Ordnung. Unterschiedliche Überzeugungen gehören zu unserer Community. Auch wenn du eine Überzeugung nicht teilst, verdienen die Menschen dahinter Respekt.#Verzichte künftig auf solche Abwertungen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-gewalt": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Gewalt zu bejubeln, gutzuheißen oder herunterzuspielen, geht hier zu weit. Für Menschen, die selbst Gewalt erlebt haben, können solche Aussagen besonders belastend sein. Achte darauf, welches Signal du damit sendest.#Verzichte künftig auf solche Aussagen und halte dich an unseren Knigge und die AGB.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-gewaltandrohung": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage drohst du anderen Gewalt an. Solche Drohungen können Angst auslösen und sind hier nicht erlaubt. Auch im Streit darf niemand bedroht werden.#Verzichte künftig auf solche Drohungen und halte dich an unseren Knigge und die AGB.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-ns-verherrlichung": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Bei Knuddels sollen Menschen respektvoll miteinander umgehen und sich willkommen fühlen. Menschenfeindliche oder demokratiefeindliche Vorstellungen zu unterstützen, widerspricht diesem Miteinander und ist hier nicht erlaubt.#Verzichte künftig auf solche Beiträge und halte dich an unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-ns-belastete-aussage": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Die von dir verwendete Formulierung ist durch ihre Verwendung im Nationalsozialismus historisch belastet. Dieser Hintergrund kann für andere Menschen sehr verletzend sein, auch wenn er dir möglicherweise nicht bewusst war.#Verzichte künftig auf diese Formulierung und orientiere dich an unserer Knuddels-Philosophie.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-holocaust": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage leugnest oder verharmlost du den Holocaust. Damit wird das Leid der Opfer und ihrer Angehörigen herabgesetzt. Solche Aussagen sind hier nicht erlaubt.#Verzichte künftig auf solche Aussagen und halte dich an unseren Knigge und die AGB.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-sed-ddr-verherrlichung": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Deine Aussage stellt die SED-Diktatur beziehungsweise das DDR-Regime verherrlichend dar. Dadurch wird das Unrecht verharmlost, das Menschen unter diesem Regime erfahren haben. Für Betroffene und ihre Angehörigen kann das sehr verletzend sein.#Verzichte künftig auf solche Darstellungen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-religioes": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Der eigene Glaube rechtfertigt es nicht, andere Menschen abzuwerten, ihnen Rechte abzusprechen oder Gewalt zu unterstützen. Deine Aussage überschreitet diese Grenze. Auch bei unterschiedlichen Überzeugungen erwarten wir einen respektvollen Umgang.#Verzichte künftig auf solche Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-afd-propaganda": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage machst du politische Werbung beziehungsweise verbreitest politische Propaganda. Das ist hier nicht erlaubt.#Verzichte künftig darauf, den Chat für solche Werbung zu nutzen, und orientiere dich an unserer Knuddels-Philosophie.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-demagogie": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Mit deiner Aussage machst du Stimmung gegen andere Menschen und verstärkst Feindbilder. So entstehen Anfeindungen, die einen respektvollen Austausch erschweren. Auch bei Themen, die dich aufregen, erwarten wir einen sachlichen Umgang.#Verzichte künftig auf solche hetzenden Aussagen und beachte unseren Knigge.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "aet-fall-verschwoerung": "Hallo {user},#ich habe eine Meldung zu deiner Nachricht erhalten.#Deine Aussage verbreitet verschwörungsideologische Vorstellungen und macht Menschen pauschal für Missstände verantwortlich. Solche Schuldzuweisungen können Misstrauen und Anfeindungen verstärken. Hinterfrage solche Behauptungen, bevor du sie weitergibst.#Verzichte künftig auf solche pauschalen Anschuldigungen und orientiere dich an unserer Knuddels-Philosophie.#Bitte denk daran: Hinter jedem Bildschirm steht ein echter Mensch mit eigenen Gefühlen.",
  "fb5fc277-0927-49dd-b31d-c82d932554a3": "Hallo {user},#ich habe deine Profil-Tabs gesperrt, weil sie einen öffentlichen Verweis auf einen externen Messenger oder eine andere Kommunikationsplattform enthalten. Solche Verweise sind bei Knuddels nicht gestattet.#Entferne die entsprechenden Angaben aus deinem Profil. Sobald du das erledigt hast, kannst du dich wegen der Freigabe an mich wenden.#Verzichte künftig auf solche Angaben und halte dich an unsere AGB.",
  "7a94cde0-2930-41d3-ae48-0806abb93a29": "Hallo {user}, du hast leider erneut ein Foto hochgeladen, welches mit unseren °>/h Fotoregeln<° nicht übereinstimmt. Diese Nachricht dient als ausdrücklicher Hinweis. Bitte halte dich künftig an die Fotoregeln und lade nur Bilder hoch, auf denen du gut zu erkennen bzw. selbst abgebildet bist.#Solltest du Probleme damit haben, einschätzen zu können, welches Bild unseren Fotoregeln entspricht, kannst du dich auch gerne jederzeit an ein Mitglied des Profil-Teams wenden. Solltest du einen direkten Ansprechpartner des Teams suchen, kannst du im Chat _/team Profil_ eingeben. Dort findest du Teammitglieder, welche aktuell online sind.#Für Rückfragen stehe ich dir gerne zur Verfügung.#Ich bitte dich, meine Hinweisnachricht entsprechend zu beherzigen, denn das Profilfoto sollte ja schließlich dazu dienen zu erkennen, mit wem man eigentlich spricht.#Liebe Grüße"
};
const plain = value => JSON.parse(JSON.stringify(value));

test('neuer Standard: 20 AE-Themen, neun normale Nachrichten und zwei Originale', () => {
  assert.equal(standard.aetWarns.length, 20);
  assert.equal(warningCategories.filter(key => key !== 'aetWarns').flatMap(key => standard[key]).length, 11);
  assert.deepEqual(standard.aetWarns.map(topic => topic.title), [
    'Allgemeine AE-Verwarnung', 'GBH', 'Rassismus', 'Antisemitismus', 'Ableismus', 'Gewichtsdiskriminierung',
    'Misogynie / Sexismus', 'Misandrie / Männerhass', 'LGBTIQ+-Feindlichkeit', 'Religiöse Intoleranz', 'Gewaltverherrlichung', 'Gewaltandrohung',
    'Rechtsextremismus', 'NS-belastete Redewendungen', 'Holocaustleugnung / -verharmlosung', 'SED-/DDR-Verherrlichung',
    'Religiöser Extremismus', 'Politische Propaganda', 'Demagogie', 'Verschwörungsideologie'
  ]);
  for (const topic of standard.aetWarns) {
    assert(topic.text.startsWith('Hey, es gab eine Meldung zu deiner Nachricht.#'));
    assert(topic.comment.startsWith('Aufgrund'));
    assert.equal(topic.shortAction, 'VW & Aufklärung');
    assert(topic.description.length > 10);
  }
  assert.match(standard.aetWarns.find(topic => topic.title === 'NS-belastete Redewendungen').comment, /historischen Hintergrund/);
  assert(!JSON.stringify(standard).includes('other Kommunikations'));
  assert(standard.commonWarns.find(topic => topic.title.startsWith('dubiose')).text.includes('\\_/Erotic\\_'));
  assert.equal(standard.profilePictureWarns[0].id, '7a94cde0-2930-41d3-ae48-0806abb93a29');
  assert.equal(standard.profilePictureWarns[0].comment, '[Bildbeschreibung]\n\nAls nicht [erkennbar/selbst] verschoben.\n3. Verstoß => VW + AI Eintrag');
  assert(standard.verifyWarns[0].text.startsWith('Hallo {user},#du fielst durch die Erstellung von Fakenicks auf.'));
  assert.equal(standard.verifyWarns[0].comment, 'Verwarnt wg. Fakenickerstellung');
  validateWarningCollection(standard, standard);
});

test('alle 31 Standardnachrichten passen mit 20 Zeichen Nick und normalem Kurzcomment ins 500-Zeichen-Makro', () => {
  assert.equal(standard.messageFormatVersion, 1);
  for (const category of warningCategories) for (const topic of standard[category]) {
    const nick = 'Ä'.repeat(20);
    const comment = (topic.kind === 'ae' ? '1. AE-Verstoß in 2026 - ' : '') + topic.summary + ' - ' + topic.shortAction + ' - MS: *1.234.567.890';
    const command = buildWarningMacro({ nick, comment, message: topic.text.replaceAll('{user}', nick) });
    assert(command.length <= macroLimits.maxLength, topic.title);
    assert((command.split('|')[2].match(/#/g) || []).length <= 4, topic.title);
  }
});

test('Kurztexte ersetzen einmalig nur unveränderte lange Standardnachrichten', () => {
  const shortened = warningCategories.flatMap(key => standard[key]).filter(topic => longTexts[topic.id]);
  assert.equal(shortened.length, 29);
  const saved = structuredClone(standard);
  delete saved.shortTextVersion;
  for (const category of warningCategories) for (const topic of saved[category]) {
    if (!longTexts[topic.id]) continue;
    assert(isLongStandardText(topic.id, longTexts[topic.id]), topic.title);
    assert(!isLongStandardText(topic.id, topic.text), topic.title);
    topic.text = longTexts[topic.id];
  }
  saved.aetWarns[4].text += ' Eigener Zusatz.';
  saved.aetWarns[5].text = saved.aetWarns[5].text.replaceAll('#', '##');
  saved.aetWarns[6].comment = 'Eigene Sanktion';
  saved.commonWarns.pop();
  const app = installation(saved), collection = app.WarnTextCollection.load();
  const expected = structuredClone(standard);
  expected.aetWarns[4].text = saved.aetWarns[4].text;
  expected.aetWarns[6].comment = 'Eigene Sanktion';
  expected.commonWarns.pop();
  assert.deepEqual(plain(collection), expected);
  assert.deepEqual(JSON.parse(app.manager.get('admincall.settings.warnTexts')), expected);
  collection.aetWarns[0].text = longTexts[collection.aetWarns[0].id]; collection.save();
  assert.equal(app.WarnTextCollection.load().aetWarns[0].text, longTexts[collection.aetWarns[0].id], 'Spätere eigene Bearbeitung wird nicht erneut ersetzt.');
});

test('Misandrie wird bestehenden Sammlungen einmalig hinzugefügt, eigene Änderungen und Löschungen bleiben erhalten', () => {
  const saved = structuredClone(standard);
  delete saved.topicAdditionsVersion;
  saved.aetWarns = saved.aetWarns.filter(topic => topic.id !== 'aet-fall-misandrie');
  saved.commonWarns.pop();
  saved.aetWarns[4].text = 'Eigene Nachricht bleibt erhalten';
  saved.aetWarns[4].comment = 'Eigene Sanktion bleibt erhalten';
  const app = installation(saved);
  const collection = app.WarnTextCollection.load();
  assert.equal(collection.topicAdditionsVersion, 1);
  assert.deepEqual(plain(collection).aetWarns.filter(topic => topic.id !== 'aet-fall-misandrie'), saved.aetWarns);
  assert.deepEqual(plain(collection).commonWarns, saved.commonWarns);
  const topic = collection.aetWarns.find(topic => topic.id === 'aet-fall-misandrie');
  assert.deepEqual(plain(topic), standard.aetWarns.find(topic => topic.id === 'aet-fall-misandrie'));
  assert.equal(topic.group, 'Diskriminierung und Herabwertung');
  assert.equal(topic.shortAction, 'VW & Aufklärung');
  assert.equal(JSON.parse(app.manager.get('admincall.settings.warnTexts')).topicAdditionsVersion, 1);
  topic.text = 'Eigene Misandrie-Vorlage'; collection.save();
  assert.equal(app.WarnTextCollection.load().aetWarns.find(topic => topic.id === 'aet-fall-misandrie').text, 'Eigene Misandrie-Vorlage');
  collection.aetWarns = collection.aetWarns.filter(topic => topic.id !== 'aet-fall-misandrie'); collection.save();
  assert(!app.WarnTextCollection.load().aetWarns.some(topic => topic.id === 'aet-fall-misandrie'));
  const imported = new app.WarnTextCollection(saved);
  assert.equal(imported.aetWarns.filter(topic => topic.id === 'aet-fall-misandrie').length, 1, 'Auch ein älterer aktueller Export erhält die Ergänzung.');
});

test('Formatmigration erhält eigene Inhalte und Löschungen und wird nur einmal gespeichert', () => {
  const saved = structuredClone(standard);
  delete saved.messageFormatVersion;
  saved.aetWarns[4].text = 'Eigene Anrede##Eigene Einleitung##°E°_*Eigene Aussage*_°r° \\_ \\n##Zusatz##Schluss';
  saved.aetWarns[4].comment = 'Eigene Sanktion\n\nbleibt vollständig';
  saved.commonWarns.pop();
  saved.verifyWarns.push({ ...saved.verifyWarns[0], id: 'eigenes-thema', text: 'Eigenes Thema##mit##drei##Absätzen' });
  const app = installation(saved);
  const collection = app.WarnTextCollection.load();
  const migrated = plain(collection);
  assert.equal(collection.messageFormatVersion, 1);
  assert.equal(collection.aetWarns[4].text, 'Eigene Anrede#Eigene Einleitung#°E°_*Eigene Aussage*_°r° \\_ \\n#Zusatz#Schluss');
  for (const category of warningCategories) for (let i = 0; i < saved[category].length; i++) {
    const before = saved[category][i], after = migrated[category][i];
    assert.deepEqual({ ...after, text: before.text }, before, 'Nur die Nachrichtenformatierung darf wechseln.');
    assert.equal(after.text.replace(/#+|\r\n|\r|\n/g, ' '), before.text.replace(/#+|\r\n|\r|\n/g, ' '));
  }
  assert.deepEqual(JSON.parse(app.manager.get('admincall.settings.warnTexts')), migrated);
  collection.aetWarns[4].text = 'Bewusst bearbeitet#####bleibt zur Korrektur sichtbar';
  collection.save();
  assert.equal(app.WarnTextCollection.load().aetWarns[4].text, collection.aetWarns[4].text);
  assert.throws(() => buildWarningMacro({ nick: 'PrüfNickÄ', comment: 'Gültiger Comment', message: collection.aetWarns[4].text }), /5 Zeilenumbrüche/);
});

test('Erststart, alter persönlicher Speicher und beschädigtes JSON werden einmalig umgestellt', () => {
  for (const saved of [undefined, '{kaputt', { commonWarns: [{ id: 'alt', text: 'Alter persönlicher Text' }], aetWarns: [] }]) {
    const app = installation(saved);
    const collection = app.WarnTextCollection.load();
    assert.deepEqual(plain(collection), standard);
    assert.equal(app.local.has('warnTexts'), false);
    assert.equal(app.local.get('unrelated'), 'Erhalten');
    assert.equal(app.settingStorage.getItem('reportStyle'), 'Light');
    assert.equal(app.local.has('reportStyle'), false);
    collection.aetWarns[4].text = 'Eigene Nachricht mit KCode °E° \\_ # und\nAbsatz';
    collection.aetWarns[4].comment = 'Eigene ausführliche Sanktion';
    collection.commonWarns.pop();
    collection.verifyWarns.push(new app.WarnText('Eigenes Thema', 'Hallo {user}', 'Eigener Kommentar'));
    collection.save();
    // Ein wieder auftauchender Website-Altstand darf den neuen Managerspeicher nicht verdecken.
    app.local.set('warnTexts', JSON.stringify({ aetWarns: [{ text: 'Alttext' }] }));
    const restarted = app.WarnTextCollection.load();
    assert.deepEqual(plain(restarted), plain(collection));
    assert.equal(app.local.has('warnTexts'), false, 'Wieder erschienene Website-Altdaten werden ebenfalls entfernt.');
    assert.equal(new app.WarnTextCollection().aetWarns[4].text, standard.aetWarns[4].text);
  }
});

test('AE-Überschriften verlieren einmalig nur ihre Farbe; eigene Texte und später gesetzte Farbe bleiben', () => {
  const colored = caseHeadings.reduce((text, heading) => text.replace('_*' + heading + '*_', '°E°_*' + heading + '*_°r°'), standard.caseTemplate)
    .replace('{quote}', 'Eigener Zusatz °E°bunt°r° °E°_*Eigene Überschrift*_°r°\n{quote}');
  const saved = { ...structuredClone(standard), caseTemplate: colored };
  delete saved.headingFormatVersion;
  saved.aetWarns[4].text = 'Eigene Nachricht °E°_*Sanktion*_°r°'; saved.commonWarns.pop();
  const expected = { ...structuredClone(saved), headingFormatVersion: 1,
    caseTemplate: standard.caseTemplate.replace('{quote}', 'Eigener Zusatz °E°bunt°r° °E°_*Eigene Überschrift*_°r°\n{quote}') };
  const app = installation(saved), collection = app.WarnTextCollection.load();
  assert.deepEqual(plain(collection), expected);
  assert.deepEqual(JSON.parse(app.manager.get('admincall.settings.warnTexts')), expected);
  assert.deepEqual(plain(new app.WarnTextCollection(saved)), expected, 'Alte Exporte werden beim Import ebenso umgestellt.');
  assert.equal(standard.standardRevision, '2026-11-17');
  const own = new app.WarnTextCollection({ ...plain(collection), caseTemplate: collection.caseTemplate.replace('_*Sanktion*_', '°E°_*Sanktion*_°r°') });
  own.save();
  assert(app.WarnTextCollection.load().caseTemplate.includes('°E°_*Sanktion*_°r°'), 'Von Hand gesetzte Farbe bleibt, auch gemischt mit neuer Form.');
});

test('Importvertrag bewahrt Kennungen, Texte und Formatierung und weist alte oder beschädigte Formate ab', () => {
  const app = installation();
  const collection = app.WarnTextCollection.load();
  const exported = plain(collection);
  exported.aetWarns[4].text = '<b>Wörtlich</b> °E° \\_ # {user}\nAbsatz';
  exported.aetWarns[4].comment = 'Lange Sanktion\n\nAbsatz';
  assert.deepEqual(plain(new app.WarnTextCollection(exported)), exported);
  const before = app.manager.get('admincall.settings.warnTexts');
  for (const corrupt of [
    { commonWarns: [], aetWarns: [] },
    { ...exported, standardRevision: 'alt' },
    { ...exported, messageFormatVersion: 2 },
    { ...exported, topicAdditionsVersion: 2 },
    { ...exported, shortTextVersion: 2 },
    { ...exported, headingFormatVersion: 2 },
    { ...exported, caseTemplate: exported.caseTemplate.replace('_*Sanktion*_', '°E°_*Sanktion*_') },
    { ...exported, caseTemplate: '{summary}\n{sanction}' },
    { ...exported, aetWarns: [{ ...exported.aetWarns[0], text: 3 }] },
    { ...exported, aetWarns: [exported.aetWarns[0], exported.aetWarns[0]] },
    { ...exported, commonWarns: [exported.aetWarns[0]] },
    { ...exported, aetWarns: [{ ...exported.aetWarns[0], id: '<script>' }] }
  ]) assert.throws(() => new app.WarnTextCollection(corrupt), /Format|Vorlage|Themenzuordnung/i);
  assert.equal(app.manager.get('admincall.settings.warnTexts'), before);
});
