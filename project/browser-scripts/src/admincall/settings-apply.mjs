// Gespeicherte Einstellungen auf die Oberfläche anwenden.
import { baseVariables } from './case-context.mjs';
import { expandReportContents, filterGuilty } from './report-log.mjs';
import { showReportLink } from './report-request.mjs';
import { filterActions } from './sanction-filter.mjs';
import { setCurrentStyle } from './theme.mjs';
import { addTranslateButtonsDefault } from './translation.mjs';

export function applySettings()
{
    $('#overlaySelect').val(baseVariables.settings.enableReportOverlay);
    $('#colorSelectReporter').val(baseVariables.settings.colorSelectReporter);
    $('#colorSelectReported').val(baseVariables.settings.colorSelectReported);
    $('#enableAutoRefresh').val(baseVariables.settings.enableAutoRefresh);
    $('#enableActionFilter').val(baseVariables.settings.enableActionFilter);
    $('#enableDeeplTranslation').val(baseVariables.settings.enableDeeplTranslation);
    $('#enableDeeplTranslationRow').val(baseVariables.settings.enableDeeplTranslationRow);
    $('#deeplAPIKey').val(baseVariables.settings.deeplAPIKey);
    $('#styleSelect').val(baseVariables.settings.currentStyle);
    $('#reportLinkSelect').val(baseVariables.settings.enableReportRequestlink);
    $('#expandReportContent').val(baseVariables.settings.expandReportContents);
    $('#enableGuiltyFilter').val(baseVariables.settings.enableGuiltyFilter);
    $('#refreshInterval').val(baseVariables.settings.overViewRefreshInterval / 1000);
    $('#showDetailsInOverview').val(baseVariables.settings.showDetailsInOverview);

    // filter guilty reports of the reported user by setting
    filterGuilty();
    // activate / deactivate link "Meldung beantragen" in main menu by setting
    showReportLink();
    // expand report contents by setting
    expandReportContents();
    // filter actions of report by reporttype if is set in settings
    filterActions();
    // add translate buttons by settings
    addTranslateButtonsDefault();

    // set current style (by user settings)
    setCurrentStyle();
}
