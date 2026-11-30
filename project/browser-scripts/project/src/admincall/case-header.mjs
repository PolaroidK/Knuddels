// Nick-Verweise, Kontaktfilter und sicheres Neuladen.
import { baseVariables, getCurrentReportKCode, getCurrentReportLink, getNickSearchValue } from './case-context.mjs';
import { copyToClipboard } from './clipboard.mjs';
import { escapeTemplateHtml } from './dialogs.mjs';

// ergänzt Suche und Kopierfunktion neben den Nicks in den Überschriften
export function addNickQuickLinks($root)
{
    ($root ?? $('#main')).find('h3 .userReporting, h3 .userReported').each(function() {
        var $nick = $(this);
        var nick = $nick.text().trim();

        if(!nick || $nick.siblings('.nickTools').length)
            return;

        var searchUri = baseVariables.BaseUri + '/ac/ac_search.pl?domain=knuddels.de&mode=search&involvednick='
                      + getNickSearchValue(nick) + '&involvementtype=3';

        $nick.after(
            '<span class="nickTools">'
          + '<a href="' + searchUri + '" target="_blank" title="Alle Meldungen mit Beteiligung dieses Nicks">🔍 Meldungen</a>'
          + '<a href="#" class="copyNick" data-nick="' + nick.replace(/"/g, '&quot;') + '" title="Nick in die Zwischenablage kopieren">📋 Nick</a>'
          + '</span>'
        );
    });
}

// hebt AN/AUS des Kontaktfilters farblich hervor
export function highlightContactFilter($root)
{
    ($root ?? $('#main')).find('div').filter(function() {
        return $(this).text().trim() === 'Kontaktfilter:';
    }).each(function() {
        var $value = $(this).next();

        if(!$value.length || $value.hasClass('contactFilterValue'))
            return;

        var text = $value.text().trim();
        var isOff = /-\s*AUS\b/i.test(text);

        $value.addClass('contactFilterValue').html(
            escapeTemplateHtml(text).replace(/\b(AUS|AN)\b/,
                '<span class="contactFilterState ' + (isOff ? 'contactFilterOff' : 'contactFilterOn') + '">'
              + (isOff ? '⚠️ ' : '') + '$1</span><br>')
        );
    });
}

// Eine neue GET-Navigation statt Wiederholung des letzten Formular-POSTs.
function getSafeCaseReloadURL(href, reportID)
{
    var url = new URL(href);
    if(!/\/ac_(view|edit)case\.pl$/.test(url.pathname))
        return null;
    var id = url.searchParams.get('id') || (reportID || '').replace(/\D/g, '');
    if(!/^\d+$/.test(id))
        return null;
    var domain = url.searchParams.get('domain') || 'knuddels.de';
    url.pathname = url.pathname.replace(/ac_(view|edit)case\.pl$/, 'ac_viewcase.pl');
    url.search = '';
    url.hash = '';
    url.searchParams.set('domain', domain);
    url.searchParams.set('id', id);
    return url.href;
}

function reloadCaseSafely()
{
    var url = getSafeCaseReloadURL(window.location.href, baseVariables.reportID);
    if(!url)
        return;
    // Noch nicht gespeicherte Eingaben vor der Navigation sichern.
    $('#content textarea[name="comment"]').each(function() {
        var saveDraft = $(this).data('saveCommentDraft');
        if(saveDraft) saveDraft();
    });
    window.location.replace(url);
}

export function addSafeCaseReloadButton()
{
    var reloadURL = getSafeCaseReloadURL(window.location.href, baseVariables.reportID);
    var reportKCode = getCurrentReportKCode(baseVariables.reportID);
    var reportLink = getCurrentReportLink(baseVariables.reportID);
    if((!reloadURL && !reportKCode && !reportLink) || $('#aetSafeCaseReload, #aetCopyReportKCode, #aetCopyReportLink').length)
        return;
    var $bar = $('<div class="aet-safe-reload"></div>');
    if(reportKCode)
        $('<button type="button" id="aetCopyReportKCode" class="modern-button">Meldung verlinken</button>')
            .attr('title', 'Kopiert einen KCode-Link zur aktuellen Meldung in die Zwischenablage.')
            .on('click', function(event) {
                event.preventDefault();
                copyToClipboard(reportKCode, 'Meldung wurde als KCode verlinkt.');
            }).appendTo($bar);
    if(reportLink)
        $('<button type="button" id="aetCopyReportLink" class="modern-button">Meldenummer</button>')
            .attr('title', 'Kopiert die aktuelle Meldenummer im Linkformat in die Zwischenablage.')
            .on('click', function(event) {
                event.preventDefault();
                copyToClipboard(reportLink, 'Meldenummer wurde in die Zwischenablage kopiert.');
            }).appendTo($bar);
    if(reloadURL)
        $('<button type="button" id="aetSafeCaseReload" class="modern-button">Meldung sicher neu laden</button>')
            .attr('title', 'Meldungsansicht aktualisieren, ohne den Kommentar erneut zu senden.')
            .on('click', function(event) {
                event.preventDefault();
                reloadCaseSafely();
            }).appendTo($bar);
    $('#content').first().prepend($bar);
}
