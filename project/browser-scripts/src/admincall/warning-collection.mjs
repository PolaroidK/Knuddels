// Verwarnungsvorlagen: Standard, Migration und Speicherung.
import { warningCategories, formatWarningMessage, isLongStandardText, validateWarningCollection, plainCaseHeadings } from '../warning-format.mjs';
import { settingStorage } from './settings-storage.mjs';

// Eigener Standard und gemeinsamer Formatvertrag werden beim Build eingebettet.
const WARNING_STANDARD = /*__BROWSER_SCRIPTS_WARNING_STANDARD__*/ {};

export function getWarningMenuTitle(warning)
{
  return warning?.title || 'Unbenannter Verwarntext';
}

// Einheitliche Feldbedeutungen für normale und AE-Themen.
export class WarnText
{
  constructor(title, text, comment, kind = 'normal')
  {
    Object.assign(this, { id: WarnText.uuidv4(), title, text, comment, kind,
      group: 'Eigene Themen', order: 0, description: '', summary: title, shortAction: kind === 'ae' ? 'VW & Aufklärung' : 'VW' });
  }

  static uuidv4() {
    return crypto.randomUUID();
  }
}

// Neu angelegte Vorlagen werden erst mit „Übernehmen“ gespeichert.
export const pendingWarnings = new WeakSet();

export class WarnTextCollection
{
  constructor(value = WARNING_STANDARD)
  {
    validateWarningCollection(value, WARNING_STANDARD);
    Object.assign(this, JSON.parse(JSON.stringify(value)));
    if(this.messageFormatVersion !== 1) {
      warningCategories.forEach(category => this[category].forEach(topic => {
        topic.text = formatWarningMessage(topic.text);
      }));
      this.messageFormatVersion = 1;
    }
    // Neue Standardthemen ergänzen, ohne die Sammlung neu zu laden oder
    // bearbeitete beziehungsweise bewusst gelöschte Themen zurückzusetzen.
    if(this.topicAdditionsVersion !== 1) {
      const addition = WARNING_STANDARD.aetWarns.find(topic => topic.id === 'aet-fall-misandrie');
      if(addition && !this.aetWarns.some(topic => topic.id === addition.id)) {
        const previous = this.aetWarns.findIndex(topic => topic.id === 'aet-fall-misogynie-sexismus');
        this.aetWarns.splice(previous < 0 ? this.aetWarns.length : previous + 1, 0, JSON.parse(JSON.stringify(addition)));
      }
      this.topicAdditionsVersion = 1;
    }
    // Zu lange Standardnachrichten einmalig kürzen; eigene Texte bleiben.
    if(this.shortTextVersion !== 1) {
      warningCategories.forEach(category => this[category].forEach(topic => {
        const replacement = WARNING_STANDARD[category].find(entry => entry.id === topic.id);
        if(replacement && isLongStandardText(topic.id, topic.text)) topic.text = replacement.text;
      }));
      this.shortTextVersion = 1;
    }
    // Überschriften einmalig ohne Farbe; später gesetzte Farbe bleibt.
    if(this.headingFormatVersion !== 1) {
      this.caseTemplate = plainCaseHeadings(this.caseTemplate);
      this.headingFormatVersion = 1;
    }
  }

  save()
  {
    validateWarningCollection(this, WARNING_STANDARD);
    settingStorage.setChanged('warnTexts', JSON.stringify(this, (key, value) => warningCategories.includes(key) && Array.isArray(value)
      ? value.filter(topic => !pendingWarnings.has(topic)) : value));
  }

  static load()
  {
    var value;
    try { value = JSON.parse(settingStorage.getItem('warnTexts')); } catch { value = null; }
    // Die Revision gehört zum gespeicherten Dokument. Nach der einmaligen
    // Umstellung bleiben Bearbeitungen, eigene Themen und Löschungen erhalten.
    if(value?.schemaVersion === WARNING_STANDARD.schemaVersion && value?.standardRevision === WARNING_STANDARD.standardRevision) {
      var migrated = new WarnTextCollection(value);
      if(value.messageFormatVersion !== migrated.messageFormatVersion || value.topicAdditionsVersion !== migrated.topicAdditionsVersion || value.shortTextVersion !== migrated.shortTextVersion
        || value.headingFormatVersion !== migrated.headingFormatVersion) migrated.save();
      return migrated;
    }
    var collection = new WarnTextCollection();
    collection.save();
    return collection;
  }
}
