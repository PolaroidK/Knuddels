"use strict";

// Führende Rechteprüfung. Technische Auslieferungskopien werden reproduzierbar erzeugt.
const CATALOG = Object.freeze([
  { key: "scheduleEdit", label: "Sendeplan verwalten", description: "Sendungen im Sendeplan bearbeiten." },
  { key: "scheduleOwnEdit", label: "Eigene Sendungen bearbeiten", description: "Nur Sendungen des fest zugeordneten Moderationsnicks bearbeiten." },
  { key: "scheduleDraft", label: "Sendeplanentwürfe einreichen", description: "Änderungen am Sendeplan zur Freigabe einreichen." },
  { key: "scheduleOwnDraft", label: "Eigene Sendungsentwürfe", description: "Eigene Sendungen zur Freigabe einreichen." },
  { key: "homepageEdit", label: "Homepage pflegen", description: "Texte und Inhalte der Homepage gestalten." },
  { key: "pageStartEdit", label: "Startseite bearbeiten", description: "Texte der Startseite bearbeiten." },
  { key: "pageTeamEdit", label: "Teamseite bearbeiten", description: "Texte der Teamseite bearbeiten." },
  { key: "pageWishEdit", label: "Wunschboxseite bearbeiten", description: "Texte der Wunschboxseite bearbeiten." },
  { key: "pageScheduleEdit", label: "Sendeplanseite bearbeiten", description: "Texte der Sendeplanseite bearbeiten." },
  { key: "pageHistoryEdit", label: "Historienseite bearbeiten", description: "Texte der Historienseite bearbeiten." },
  { key: "pageChartsEdit", label: "Chartseite bearbeiten", description: "Texte der Chartstürmerseite bearbeiten." },
  { key: "pageStartDraft", label: "Entwürfe für Startseite", description: "Texte für die Startseite zur Freigabe einreichen." },
  { key: "pageTeamDraft", label: "Entwürfe für Teamseite", description: "Texte für die Teamseite zur Freigabe einreichen." },
  { key: "pageWishDraft", label: "Entwürfe für Wunschboxseite", description: "Texte für die Wunschboxseite zur Freigabe einreichen." },
  { key: "pageScheduleDraft", label: "Entwürfe für Sendeplanseite", description: "Texte für die Sendeplanseite zur Freigabe einreichen." },
  { key: "pageHistoryDraft", label: "Entwürfe für Historienseite", description: "Texte für die Historienseite zur Freigabe einreichen." },
  { key: "pageChartsDraft", label: "Entwürfe für Chartseite", description: "Texte für die Chartseite zur Freigabe einreichen." },
  { key: "designManage", label: "Design auswählen", description: "Die gemeinsame Gestaltung von Webseite und Android-App ändern." },
  { key: "teamProfilesEdit", label: "Teamprofile pflegen", description: "Öffentliche Teamprofile und Fotos bearbeiten. Vergibt keine Moderationszulassung." },
  { key: "teamOwnEdit", label: "Eigenes Teamprofil bearbeiten", description: "Nur das fest zugeordnete Teamprofil bearbeiten." },
  { key: "teamDraft", label: "Teamprofilentwürfe einreichen", description: "Teamprofile zur Freigabe einreichen." },
  { key: "teamOwnDraft", label: "Eigenes Profil zur Freigabe", description: "Das eigene Teamprofil zur Freigabe einreichen." },
  { key: "chartsView", label: "Chartauswertung ansehen", description: "Monatliche Auswertungen ansehen und exportieren." },
  { key: "chartsManage", label: "Chartstürmer freigeben", description: "Den öffentlichen Chartstürmer-Reiter ein- oder ausblenden." },
  { key: "musicPublish", label: "Neue Musik bereitstellen", description: "Neue lokale Titel automatisch für alle bereitstellen. Ohne Freigabe bleiben neue Titel ausschließlich lokal." },
  { key: "musicMetadataEdit", label: "Gemeinsame Musikdaten und Ramp pflegen", description: "Titel-, Tag- und Ramp-Änderungen automatisch für alle übernehmen. Ohne Freigabe wirken Änderungen ausschließlich lokal." },
  { key: "musicAudioEdit", label: "Gemeinsame Audiofassungen ersetzen", description: "Geänderte Audiospuren, etwa nach einem Schnitt, automatisch für alle übernehmen. Ohne Freigabe bleiben sie ausschließlich lokal." },
  { key: "djBroadcast", label: "Live Studio nutzen", description: "Sendungen, persönliche Übergaben und die Wunschregie im Live Studio nutzen." },
]);
const ASSIGNABLE_KEYS = CATALOG.map(item => item.key);
const PAGE_KEYS = Object.freeze({ start: 'pageStartEdit', team: 'pageTeamEdit', wunschbox: 'pageWishEdit', sendeplan: 'pageScheduleEdit', historie: 'pageHistoryEdit', hoerercharts: 'pageChartsEdit' });
const PAGE_DRAFT_KEYS = Object.freeze({ start: 'pageStartDraft', team: 'pageTeamDraft', wunschbox: 'pageWishDraft', sendeplan: 'pageScheduleDraft', historie: 'pageHistoryDraft', hoerercharts: 'pageChartsDraft' });
// Diese beiden Altclient-Merkmale sind keine vergebbaren Rechte: nur die feste Kontoinhaberschaft erzeugt sie.
const KEYS = [...ASSIGNABLE_KEYS, "musicUse", "musicManage", "libraryAuthority"];
const validUid = uid => typeof uid === "string" && uid.length > 0 && uid.length <= 128 && !/[\u0000-\u001f\u007f/]/u.test(uid);
const empty = () => Object.fromEntries(ASSIGNABLE_KEYS.map(key => [key, false]));
function flags(value) {
  return value?.enabled === true ? configuredFlags(value) : { ...empty(), musicUse: false, musicManage: false, libraryAuthority: false };
}
function configuredFlags(value) {
  const result = { ...empty(), musicUse: false, musicManage: false, libraryAuthority: false };
  if (value?.version !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 1) return result;
  // Jedes Recht gilt nur, wenn es ausdrücklich gespeichert ist; ein fehlender Schlüssel bedeutet false.
  for (const key of ASSIGNABLE_KEYS) result[key] = value.ownerProtected === true || value.permissions?.[key] === true;
  // Empfang ist Grundfähigkeit eines eingerichteten aktiven Arbeitskontos, kein Kästchen.
  result.musicUse = true;
  result.musicManage = value.ownerProtected === true;
  result.libraryAuthority = value.ownerProtected === true;
  return result;
}
function createPermissions({ db }) {
  async function get(uid, transaction) {
    if (!validUid(uid)) return { ...flags(null), enabled: false, revision: 0 };
    const ref = db.doc("accountPermissions/" + uid);
    const snapshot = transaction ? await transaction.get(ref) : await ref.get();
    const value = snapshot.data();
    return { ...flags(value), enabled: value?.version === 1 && value.enabled === true,
      revision: Number.isSafeInteger(value?.revision) ? value.revision : 0,
      displayName: typeof value?.displayName === "string" ? value.displayName : "" };
  }
  async function isManager(uid, transaction) {
    if (!validUid(uid)) return false;
    const ref = db.doc("permissionManagement/config");
    const config = (transaction ? await transaction.get(ref) : await ref.get()).data();
    return config?.version === 1 && config.ownerUid === uid;
  }
  return { get, isManager };
}
module.exports = { CATALOG, ASSIGNABLE_KEYS, PAGE_KEYS, PAGE_DRAFT_KEYS, KEYS, validUid, empty, flags, configuredFlags, createPermissions };
