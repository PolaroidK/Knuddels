// Kleine Regressionstests für Teilnahmeprüfung, Präsenz und Meldungsbearbeitung.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = path.join(__dirname, '..', 'src', 'backend');
const clientSource = path.join(__dirname, '..', 'src', 'client');
let onlineUsers = [];
const context = {
  Gender: { Male: 'male' },
  UserType: { Human: 'human' },
  ChannelJoinPermission: { accepted: () => 'accepted', denied: (message) => ({ message }) },
  KnuddelsServer: { getChannel: () => ({ getOnlineUsers: () => onlineUsers }) },
  console
};
vm.createContext(context);
vm.runInContext("String.prototype.escapeKCode = function() { return this.replace(/°/g, ''); };", context);
function load(relative) {
  vm.runInContext(fs.readFileSync(path.join(source, relative), 'utf8'), context, { filename: relative });
}

assert(!/lounge\./.test(fs.readFileSync(path.join(source, 'application', 'OnlyMenProfileService.js'), 'utf8')), 'Profilablauf darf nicht direkt von der Lounge abhängen.');
assert(!/lounge\./.test(fs.readFileSync(path.join(source, 'application', 'OnlyMenMomentService.js'), 'utf8')), 'Momentablauf darf nicht direkt von der Lounge abhängen.');
assert(!/function (?:activeUser|mayInteractPublicly)/.test(fs.readFileSync(path.join(source, 'core', 'OnlyMenApplication.js'), 'utf8')), 'Der Composition Root darf keine Teilnahmeregeln enthalten.');
[
  'app/only-men-profile-state.js', 'app/only-men-profile-renderer.js', 'app/only-men-profile-controller.js',
  'app/only-men-profile-preferences-state.js', 'app/only-men-profile-preferences-renderer.js', 'app/only-men-profile-preferences-controller.js',
  'app/only-men-interest-state.js', 'app/only-men-interest-renderer.js', 'app/only-men-interest-controller.js'
].forEach(function(file) { assert(fs.existsSync(path.join(clientSource, file)), 'Client-Modul fehlt: ' + file); });
['app/only-men-profile.js', 'app/only-men-profile-preferences.js', 'app/only-men-interest.js'].forEach(function(file) {
  assert(!fs.existsSync(path.join(clientSource, file)), 'Veraltetes Sammelmodul vorhanden: ' + file);
});
assert(/data-onlymen-event="openInterest"[^>]*>Interesse<\/button>/.test(fs.readFileSync(path.join(clientSource, 'only-men-header.html'), 'utf8')), 'Die Headeraktion Interesse muss das eigene Overlay öffnen.');

load('core/OnlyMenNamespace.js');
load('core/OnlyMenListTransfer.js');
load('application/OnlyMenEligibilityService.js');
load('application/OnlyMenPresenceService.js');
load('application/OnlyMenProfileService.js');
load('application/OnlyMenReportService.js');
load('application/OnlyMenWordFilterService.js');
load('application/OnlyMenAppUpdateService.js');
load('repositories/OnlyMenUserInteractionRepository.js');
load('core/OnlyMenLifecycle.js');
load('core/OnlyMenEventRouter.js');

function user(id, allowed) {
  const persistence = {};
  const participant = {
    getUserId: () => id,
    getAge: () => allowed ? 24 : 17,
    isAgeVerified: () => allowed,
    getGender: () => allowed ? context.Gender.Male : 'other',
    hasProfilePhoto: () => false,
    getNick: () => 'User' + id,
    isChannelOwner: () => true,
    isChannelModerator: () => false,
    isAppManager: () => false,
    getPersistence: () => ({ getObject: (key, fallback) => persistence[key] || fallback, setObject: (key, value) => { persistence[key] = value; } }),
    sendPrivateMessage: (message) => { participant.lastMessage = message; }
  };
  return participant;
}

const eligible = context.OM.service.createEligibilityService();
assert.equal(eligible.isAllowed(user(1, true)), true);
assert.equal(eligible.isAllowed(user(2, false)), false);

const interactionRepository = context.OM.repository.createUserInteractionRepository();
const momentSender = user(30, true);
const firstTarget = user(31, true);
const secondTarget = user(32, true);
interactionRepository.setMomentCooldownFor(momentSender, firstTarget, 12345);
assert.equal(interactionRepository.momentCooldownFor(momentSender, firstTarget), 12345, 'Moment-Cooldown gilt für das gewählte Nick-Paar');
assert.equal(interactionRepository.momentCooldownFor(momentSender, secondTarget), 0, 'ein anderer Empfänger ist nicht gesperrt');

let storedPresence = [];
const presence = context.OM.service.createPresenceService({
  loadPresence: () => storedPresence,
  savePresence: (value) => { storedPresence = value; }
});
const joined = user(1, true);
onlineUsers = [joined];
let opened = 0;
let broadcasts = 0;
let bars = 0;
let startupBars = 0;
const profiles = { get: () => ({ displayName: 'Max', about: 'Ruhig und neugierig', vibe: 'Vers', relationshipStatus: 'Single', style: 'Spontanes Date', status: 'Lust auf Nachrichten', tags: ['Bär'], ageMin: 25, ageMax: 42, hasAcceptedPrivacy: true }) };
const lounge = { open: () => { opened += 1; }, showBar: () => { bars += 1; }, showBarForOnlineUsers: () => {}, forget: () => {}, broadcastProfiles: () => { broadcasts += 1; } };
const lifecycle = context.OM.core.createLifecycle(lounge, presence, { current: () => {} }, profiles, eligible, { forget: () => {} });
lifecycle.onUserJoined(joined);
assert.equal(storedPresence.length, 1, 'sichtbares Profil wird beim Beitritt wiederhergestellt');
assert.equal(storedPresence[0].about, 'Ruhig und neugierig', 'Kontaktanzeige enthält die Beschreibung');
assert.equal(storedPresence[0].vibe, 'Vers', 'Kontaktanzeige enthält den Vibe');
assert.equal(storedPresence[0].relationshipStatus, 'Single', 'Kontaktanzeige enthält den Beziehungsstatus');
assert.equal(storedPresence[0].ageMin, 25, 'Kontaktanzeige enthält das Such-Mindestalter');
assert.equal(storedPresence[0].ageMax, 42, 'Kontaktanzeige enthält das Such-Höchstalter');
assert.equal(opened, 0, 'Beitritt öffnet die Lounge nicht automatisch');
assert.equal(bars, 1, 'Beitritt lädt die Schnellzugriffsleiste');
lifecycle.onUserLeft(joined);
assert.equal(storedPresence.length, 0, 'Austritt entfernt die Anzeige');
assert.equal(broadcasts, 2, 'Änderungen werden an offene Lounges gesendet');
lounge.showBarForOnlineUsers = () => { startupBars += 1; };
lifecycle.onAppStart();
assert.equal(startupBars, 1, 'App-Start lädt die Schnellzugriffsleiste für anwesende Nutzer');

let loungeOpenedFromBar = 0;
const router = context.OM.core.createEventRouter({ hasAcceptedPrivacy: () => true }, { open: () => { loungeOpenedFromBar += 1; } }, {}, {}, {}, eligible);
router(joined, 'openLounge', {}, null);
assert.equal(loungeOpenedFromBar, 1, 'Headerbar-Ereignis öffnet die Lounge');
router(user(2, false), 'openLounge', {}, null);
assert.equal(loungeOpenedFromBar, 1, 'nicht teilnahmeberechtigte Nutzer lösen keine WebApp-Aktion aus');
let consentPrompts = 0;
const gatedRouter = context.OM.core.createEventRouter({ hasAcceptedPrivacy: () => false }, { open: () => { loungeOpenedFromBar += 1; }, openPrivacyConsent: () => { consentPrompts += 1; } }, {}, {}, {}, eligible);
gatedRouter(joined, 'openLounge', {}, null);
assert.equal(consentPrompts, 1, 'ohne Einwilligung öffnet jeder App-Zugriff die Aktivierung');

let interestTarget = 'nicht aufgerufen';
const interestRouter = context.OM.core.createEventRouter({ hasAcceptedPrivacy: () => true }, { openInterest: (ignoredUser, targetId) => { interestTarget = targetId; } }, {}, {}, {}, eligible);
interestRouter(joined, 'openInterest', {}, null);
assert.equal(interestTarget, undefined, 'Die Headeraktion Interesse öffnet auch ohne Ziel das Interesse-Overlay.');

let storedProfile = {};
let profileSaved = null;
const profileService = context.OM.service.createProfileService({
  load: () => storedProfile,
  save: (ignoredUser, value) => { storedProfile = value; }
}, presence);
profileService.acceptPrivacy(joined);
assert.equal(profileService.hasAcceptedPrivacy(joined), true, 'erst die explizite Aktivierung schaltet OnlyMen frei');
profileSaved = profileService.save(joined, { alias: ' Alex ', about: 'Ruhig und neugierig', vibe: 'Vers', relationshipStatus: 'Single', style: 'Spontanes Date', status: 'Nur schauen', ageMin: '25', ageMax: '42', tags: ['Bär'], customTags: 'Bart, Sportlich', showPhoto: false });
assert.equal(storedProfile.alias, 'Alex', 'nur das optionale Alias wird gespeichert');
assert.equal(storedProfile.vibe, 'Vers', 'Vibe wird gespeichert');
assert.equal(storedProfile.ageMin, 25, 'Mindestalter wird gespeichert');
assert.equal(storedProfile.ageMax, 42, 'Höchstalter wird gespeichert');
assert.equal(storedProfile.customTags.length, 2, 'eigene Tags werden getrennt gespeichert');
assert.equal(profileSaved.profile.displayName, 'User1 (Alex)', 'Anzeige zeigt Nick und Alias gemeinsam');
profileService.save(joined, { alias: '', style: 'Spontanes Date', status: 'Nur schauen', tags: [] });
assert.equal(profileService.get(joined).displayName, 'User1', 'ohne Alias bleibt der Knuddels-Nick sichtbar');

let storedReports = [];
for (let i = 0; i < 11; i += 1) storedReports.push({ id: 'r' + i, createdAt: Date.now(), reporter: 'R' + i, subject: 'S' + i, reason: 'Grund' + i, status: 'Neu' });
const reports = context.OM.service.createReportService({ loadReports: () => storedReports, saveReports: (value) => { storedReports = value; } }, {});
const moderator = user(9, true);
assert.equal(reports.current().length, 11);
assert(storedReports.every(report => !('reporter' in report)), 'Meldungen enthalten keine Identität der meldenden Person');
assert.equal(reports.complete(moderator, 'r10').success, true);
assert.equal(storedReports[10].status, 'Erledigt');

let storedWords = [];
let blockedWordLoads = 0;
let wordFilterEvent = null;
const wordFilter = context.OM.service.createWordFilterService({
  loadBlockedWords: () => { blockedWordLoads += 1; return storedWords; },
  saveBlockedWords: (value) => { storedWords = value; }
});
const appManager = user(10, true);
appManager.isChannelOwner = () => false;
appManager.isAppManager = () => true;
wordFilter.add(appManager, ' Verboten ', { sendEvent: (type, data) => { wordFilterEvent = { type, data }; } });
assert.deepEqual(storedWords, ['verboten'], 'AppManager kann ein Wort sperren');
assert.match(wordFilterEvent.data.message, /wurde gesperrt/);
const author = user(11, true);
assert.equal(wordFilter.mayShowPublicMessage({ getText: () => 'Das ist verboten!', getAuthor: () => author }), false, 'gesperrte Wörter unterdrücken öffentliche Nachrichten');
assert.match(author.lastMessage, /„verboten“/, 'Hinweis nennt das gesperrte Wort');
assert.equal(wordFilter.mayShowPublicActionMessage({ getText: () => 'Das ist v e r b 0 t e n.', getAuthor: () => author }), false, 'Leerzeichen und Leetspeak umgehen die Wortliste nicht');
assert.equal(wordFilter.mayShowPublicActionMessage({ getText: () => 'harmlos bleibt erlaubt', getAuthor: () => author }), true, 'nicht gesperrte Wörter bleiben erlaubt');
assert.equal(blockedWordLoads, 1, 'die Wortliste wird für Nachrichten aus dem Speicher-Cache gelesen');

let filteredProfileWrites = 0;
const filteredProfiles = context.OM.service.createProfileService({
  load: () => ({}), save: () => { filteredProfileWrites += 1; }
}, presence, wordFilter);
profileSaved = filteredProfiles.save(joined, { alias: 'v e r b 0 t e n', status: 'Nur schauen', tags: [] });
assert.equal(filteredProfileWrites, 0, 'Wortfilter blockiert Alias, Profiltext und eigene Tags vor dem Speichern');
assert.match(profileSaved.message, /nicht erlaubt/);

require('./testAppUpdate');

console.log('Verhaltenstests erfolgreich.');

require('./testCorrections');
require('./testAdministration');
require('./testCommunication');
