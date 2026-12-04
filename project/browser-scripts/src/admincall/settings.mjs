// Persönliche Einstellungen und Wiedervorlagen laden und speichern.
import { loadTextTemplates, saveTextTemplates } from './comment-templates.mjs';
import { settingStorage } from './settings-storage.mjs';
import { WarnTextCollection } from './warning-collection.mjs';

export class ReminderReport
{
  constructor(reportID, reportedUser, reportDate, remindDate, note)
  {
    this.reportID = reportID;
    this.reportedUser = reportedUser;
    this.reportDate = reportDate;
    this.remindDate = remindDate;
    this.note = note ?? '';
  }
}

// class representing user settings
export class Settings
{
   constructor()
   {
   }

   // function to load user settings
   load()
   {
     // setting if report overlay on report overviews should be active
     this.enableReportOverlay = settingStorage.getItem("enableReportOverlay") ?? "nein";
     // setting if "Meldung beantragen" should be shown in main menu
     this.enableReportRequestlink = settingStorage.getItem("newReportLink") ?? "an";
     // setting of the current style (light, Dark)
     this.currentStyle = settingStorage.getItem("reportStyle") ?? "Dark";
     // setting if autorefresh is active
     this.enableAutoRefresh = settingStorage.getItem("enableAutoRefresh") ?? "nein";
     // interval for refreshing overview
     this.overViewRefreshInterval = settingStorage.getItem("refreshInterval") ?? 5000;
     // setting if report contents should be expanded by default
     this.expandReportContents = settingStorage.getItem("expandReportContents") ?? "nein";
     // setting if report actions should be filtered by report type
     this.enableActionFilter = settingStorage.getItem("enableActionFilter") ?? "nein";
     // setting if filter "Meldungen ausblenden, in denen die/der Gemeldete nicht schuldig war" should be active by default
     this.enableGuiltyFilter = settingStorage.getItem("enableGuiltyFilter") ?? "ja";
     // color for reporting user
     this.colorSelectReporter = settingStorage.getItem("colorSelectReporter") ?? "#01DF01";
     // color for reported user
     this.colorSelectReported = settingStorage.getItem("colorSelectReported") ?? "#FE2E2E";
     // setting if deepl translation api should be active
     this.enableDeeplTranslation = settingStorage.getItem("enableDeeplTranslation") ?? "nein";
     // setting if translation button on each message should be shown by default
     this.enableDeeplTranslationRow = settingStorage.getItem("enableDeeplTranslationRow") ?? "nein";
     // api key for deepl translator
     // Frühere Fassungen konnten einen fehlenden Schlüssel als Text speichern.
     this.deeplAPIKey = settingStorage.getItem("deeplAPIKey") ?? "";
     if(/^(?:null|undefined)$/.test(this.deeplAPIKey.trim())) this.deeplAPIKey = "";
     // setting if details (reporter, reported, channel should be shown in overview)
     this.showDetailsInOverview = settingStorage.getItem("showDetailsInOverview") ?? "ja";

     this.remindReports = JSON.parse(settingStorage.getItem("reminderReportData"));

     // texttemplates laden
     this.textTemplates = loadTextTemplates();

     // warntext collection
     this.warnTextCollection = WarnTextCollection.load();
   }

   // function to save the user settings
   save()
   {
     settingStorage.setChanged("newReportLink", this.enableReportRequestlink);
     settingStorage.setChanged("reportStyle", this.currentStyle);
     settingStorage.setChanged("refreshInterval", this.overViewRefreshInterval);
     settingStorage.setChanged("expandReportContents", this.expandReportContents);
     settingStorage.setChanged("enableReportOverlay", this.enableReportOverlay);
     settingStorage.setChanged("enableAutoRefresh", this.enableAutoRefresh);
     settingStorage.setChanged("enableActionFilter", this.enableActionFilter);
     settingStorage.setChanged("enableGuiltyFilter", this.enableGuiltyFilter);
     settingStorage.setChanged("colorSelectReporter", this.colorSelectReporter);
     settingStorage.setChanged("colorSelectReported", this.colorSelectReported);
     settingStorage.setChanged("enableDeeplTranslation", this.enableDeeplTranslation);
     settingStorage.setChanged("enableDeeplTranslationRow", this.enableDeeplTranslationRow);
     settingStorage.setChanged("deeplAPIKey", this.deeplAPIKey ?? "");
     settingStorage.setChanged("showDetailsInOverview", this.showDetailsInOverview);
     this.saveReminders();

     saveTextTemplates(this.textTemplates);

     this.warnTextCollection.save();
   }

   // Wiedervorlagen anderer offener Tabs erhalten: nur die eigenen Änderungen
   // seit dem letzten Abgleich auf den aktuellen Speicherstand anwenden.
   saveReminders()
   {
     var parse = value => value ? JSON.parse(value) ?? [] : [];
     var base = parse(settingStorage.lastSeen('reminderReportData'));
     var current = settingStorage.getItem('reminderReportData');
     var stored = parse(current);
     var mine = this.remindReports ?? [];
     var changedOnly = mine.filter(entry => JSON.stringify(entry) !== JSON.stringify(base.find(old => old.reportID === entry.reportID)));
     var removed = base.filter(old => !mine.some(entry => entry.reportID === old.reportID)).map(old => old.reportID);
     var merged = stored.filter(entry => !removed.includes(entry.reportID));
     changedOnly.forEach(entry => {
       var index = merged.findIndex(other => other.reportID === entry.reportID);
       if(index >= 0) merged[index] = entry;
       // In einem anderen Tab entfernte Einträge nicht über eine Notiz zurückholen.
       else if(!base.some(old => old.reportID === entry.reportID)) merged.push(entry);
     });
     var value = JSON.stringify(merged);
     this.remindReports = JSON.parse(value);
     if(changedOnly.length || removed.length) settingStorage.setItem('reminderReportData', value);
   }
}
