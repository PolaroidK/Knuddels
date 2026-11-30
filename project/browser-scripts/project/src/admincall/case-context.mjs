// Angaben zur geöffneten Meldung und gemeinsamer Laufzeitzustand.
import { createCaseAnalysis } from '../case-analysis.mjs';
import { Settings } from './settings.mjs';

// class for holding base variables
class BaseVariables
{
  // constructor
  constructor(caseAnalysis)
  {
    // initialize and load settings
    this.settings = new Settings();
    this.settings.load();

    // get report id from report details
    this.reportID = $('h1:contains("Knuddels.de - Meldesystem")').text().replace('Knuddels.de - Meldesystem - Meldung ', '').split(' ')[0];
    // Dieselbe strikte Rollenlogik wie beim Detailabruf verwenden. Eine bereits
    // angewandte eigene Nickfarbe darf die Person nicht unauffindbar machen.
    this.reportedUser = caseAnalysis.selectReported(caseAnalysis.readProfiles(document, location.href))?.nick || '';
    // Der Build bettet die private Versionsübersicht aus project/src/changelog.html ein.
    this.changeLogHtml = /*__BROWSER_SCRIPTS_CHANGELOG__*/ "";
    // get report type from report details
    var $reportType = $("h3:contains('Typ:')").last();
    var reportTypeText = $reportType.text().replace(/\u00a0/g, ' ').trim();
    this.reportType = (reportTypeText.match(/\bTyp\s*:\s*(.+)$/i) || [])[1]?.trim()
                   || $reportType.children().last().text().trim();

    // get the current logged in user
    this.currentUser = $('div:contains("Du bist eingeloggt als:") > b').text().trim();
    // get the user that has processed the report at last
    this.processedUser = $('div:contains("Aktuell zugewiesen")').last().next().text().trim();

    this.BaseUri = 'https://' + window.location.host + ':' + window.location.port;


    var textElement = $("div:contains('Wann/Wo:')").last().next();
    var fullText = textElement.text();
    var dateMatch = fullText.match(/(\d{2}\.\d{2}\.\d{4})/);
    this.ReportDate = dateMatch ? dateMatch[0] : null;
  }
}

export const caseAnalysis = createCaseAnalysis();

// initialize base variables
export var baseVariables = new BaseVariables(caseAnalysis);

export function isSettingsPage()
{
    return new URL(window.location).searchParams.get('settings') === '1';
}

// ersetzt Platzhalter in Template-Texten
export function applyWildcards(text, extra)
{
    var values = Object.assign({
        user: baseVariables.reportedUser,
        reported: baseVariables.reportedUser,
        report: baseVariables.reportID,
        date: new Date().toLocaleDateString('de-DE')
    }, extra ?? {});

    return (text ?? '').replace(/\{(\w+)\}/g, function(match, name) {
        return values[name] ?? match;
    });
}

// Meldenummer als Speicherschlüssel (nur Ziffern)
export function getDraftReportID()
{
    return (baseVariables.reportID || '').replace(/\D/g, '');
}

export function isAetReportType(reportType)
{
    return /extrem|aet|antiextreme/i.test(reportType || '');
}

// Native Suchlinks kodieren Umlaute teils als Windows-1252. Deren Bytes
// unverändert übernehmen; ohne nativen Link gilt UTF-8.
export function getNickSearchValue(nick)
{
    var profile = caseAnalysis.selectReported(caseAnalysis.readProfiles(document, location.href), { nick: nick });
    return profile?.nickSearchUrl?.match(/[?&]involvednick=([^&#]*)/)?.[1] || encodeURIComponent(nick);
}

export function getCurrentReportKCode(reportID)
{
    var digits = (reportID || '').replace(/\D/g, '');
    if(!digits)
        return null;
    var formattedID = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return '°>/meldung ' + formattedID + '<°';
}

export function getCurrentReportLink(reportID)
{
    var digits = (reportID || '').replace(/\D/g, '');
    if(!digits)
        return null;
    return '*' + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
