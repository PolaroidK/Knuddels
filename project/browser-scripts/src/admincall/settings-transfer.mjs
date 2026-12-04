// Einstellungen und Vorlagen importieren.
import { baseVariables } from './case-context.mjs';
import { DEFAULT_TEMPLATES } from './comment-templates.mjs';
import { escapeTemplateHtml, showModernToast } from './dialogs.mjs';
import { applySettings } from './settings-apply.mjs';
import { bindCommentTemplates } from './template-editor.mjs';
import { WarnTextCollection } from './warning-collection.mjs';
import { bindWarns } from './warning-editor.mjs';

export function importSettings(uri)
{
  fetch(uri)
   .then(res => res.json())
   .then(out => {
         // Vollständig prüfen, bevor Einstellungen oder Speicher verändert werden.
         var collection = new WarnTextCollection(out.warnTextCollection);
         var reminders = out.remindReports;
         if(reminders !== undefined && reminders !== null &&
            (!Array.isArray(reminders) || reminders.some(entry => !entry ||
              typeof entry.reportID !== 'string' || !/^\*?\d+(?:\.\d+)*$/.test(entry.reportID) ||
              typeof entry.reportedUser !== 'string' || typeof entry.remindDate !== 'string' ||
              !Number.isFinite(Date.parse(entry.remindDate)) ||
              (entry.note !== undefined && typeof entry.note !== 'string'))))
           throw new Error('Die Wiedervorlagen sind ungültig. Es wurde nichts importiert.');
         var settings = baseVariables.settings;
         // In älteren Exporten fehlende Felder behalten ihren bisherigen Wert.
         ['enableReportOverlay', 'enableReportRequestlink', 'currentStyle', 'enableAutoRefresh', 'overViewRefreshInterval',
          'expandReportContents', 'enableActionFilter', 'enableGuiltyFilter', 'colorSelectReporter', 'colorSelectReported',
          'enableDeeplTranslation', 'enableDeeplTranslationRow', 'deeplAPIKey', 'showDetailsInOverview'].forEach(function(key) {
           if(typeof out[key] !== 'string' && typeof out[key] !== 'number') out[key] = settings[key];
         });
         if(!(Number(out.overViewRefreshInterval) >= 5000)) out.overViewRefreshInterval = settings.overViewRefreshInterval;
         settings.enableReportOverlay = out.enableReportOverlay;
         settings.enableReportRequestlink = out.enableReportRequestlink;
         settings.currentStyle = out.currentStyle;
         settings.enableAutoRefresh = out.enableAutoRefresh;
         settings.overViewRefreshInterval = out.overViewRefreshInterval;
         settings.expandReportContents = out.expandReportContents;
         settings.enableActionFilter = out.enableActionFilter;
         settings.enableGuiltyFilter = out.enableGuiltyFilter;
         settings.colorSelectReporter = out.colorSelectReporter;
         settings.colorSelectReported = out.colorSelectReported;
         settings.enableDeeplTranslation = out.enableDeeplTranslation;
         settings.enableDeeplTranslationRow = out.enableDeeplTranslationRow;
         settings.deeplAPIKey = /^(?:null|undefined)?$/.test(String(out.deeplAPIKey ?? '').trim()) ? '' : out.deeplAPIKey;
         settings.showDetailsInOverview = out.showDetailsInOverview;
         settings.warnTextCollection = collection;
         if(reminders !== undefined) settings.remindReports = reminders;

         Object.keys(DEFAULT_TEMPLATES).forEach(function(key) {
           settings.textTemplates[key] = Object.assign({}, DEFAULT_TEMPLATES[key], Object.fromEntries(Object.entries(out.textTemplates?.[key] ?? {})
             .filter(([field, value]) => field in DEFAULT_TEMPLATES[key] && typeof value === 'string')));
         });

         settings.save();

         bindWarns();
         bindCommentTemplates();
         applySettings();

         showModernToast("Einstellungen wurden erfolgreich importiert.");
    })
    .catch(err => showModernToast(escapeTemplateHtml(err.message || 'Einstellungen konnten nicht importiert werden.')))
    .finally(() => URL.revokeObjectURL(uri));
}

export function importWarns(uri, doAlert = true)
{
   fetch(uri)
   .then(res => res.json())
   .then(out => {
         baseVariables.settings.warnTextCollection = new WarnTextCollection(out);
         baseVariables.settings.warnTextCollection.save();

         bindWarns();
         if(doAlert)
          showModernToast("Verwarntexte wurden erfolgreich importiert.");
    })
    .catch(err => showModernToast(escapeTemplateHtml(err.message || 'Vorlagen konnten nicht importiert werden.')))
    .finally(() => URL.revokeObjectURL(uri));
}
