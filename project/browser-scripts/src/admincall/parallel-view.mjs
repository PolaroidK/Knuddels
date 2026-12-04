// Parallelmeldungen anzeigen.
import { baseVariables } from './case-context.mjs';
import { isPlausibleCaseStart } from './case-dates.mjs';
import { escapeTemplateHtml } from './dialogs.mjs';
import { PARALLEL_REFRESH_INTERVAL, PARALLEL_WINDOW_MINUTES, buildParallelSearchUri, parallelState } from './parallel-state.mjs';

// scrollfestes Hinweisfeld aufbauen bzw. an den aktuellen Stand angleichen
export function renderParallelCases(cases)
{
    var $box = $('#parallelCases');

    if(!cases.length)
    {
        $box.remove();
        return;
    }

    var open = cases.filter(function(entry) { return entry.open; }).length;
    var fresh = cases.filter(function(entry) { return entry.mark === 'new'; }).length;
    var marked = cases.filter(function(entry) { return entry.mark; }).length;

    // Neuzugänge nie hinter einem eingeklappten Feld verstecken
    if(fresh)
        parallelState.collapsed = false;

    var items = cases.map(function(entry) {
        var uri = baseVariables.BaseUri + '/ac/ac_viewcase.pl?domain=knuddels.de&id=' + entry.id;

        var time = isPlausibleCaseStart(entry.started)
            ? entry.started.toLocaleString('de-DE', { day: '2-digit', month: '2-digit',
                                                      hour: '2-digit', minute: '2-digit' })
            : 'Startzeit unbekannt';

        var detail = entry.open
            ? (entry.handler && !/niemandem/i.test(entry.handler) ? 'bei ' + entry.handler : entry.state)
            : (entry.judgement || entry.state);

        if(entry.mergedInto)
            detail = (detail ? detail + ' · ' : '') + 'zsgf. in ' + entry.mergedInto;

        var mark = '';
        var markClass = '';

        if(entry.mark === 'new')
        {
            mark = ' <span class="parallelMark parallelMarkNew">NEU</span>';
            markClass = ' parallelEntryNew';
        }
        else if(entry.mark === 'changed')
        {
            mark = ' <span class="parallelMark parallelMarkChanged">GEÄNDERT</span>';
            markClass = ' parallelEntryChanged';
        }

        return '<li data-id="' + entry.id + '" class="'
             + (entry.open ? 'parallelOpen' : 'parallelClosed') + markClass + '">'
             + '<a href="' + uri + '" target="_blank">' + escapeTemplateHtml(entry.label) + '</a>' + mark
             + '<span class="parallelMeta">' + time
             + (entry.type ? ' · ' + escapeTemplateHtml(entry.type) : '')
             + (detail ? ' · ' + escapeTemplateHtml(detail) : '') + '</span></li>';
    }).join('');

    if(!$box.length)
    {
        $('body').append('<div id="parallelCases" class="parallelCases">'
                       + '  <div class="parallelHead"></div>'
                       + '  <ul class="parallelList"></ul>'
                       + '  <div class="parallelHint"></div>'
                       + '</div>');

        $box = $('#parallelCases');
    }

    var $list = $box.find('.parallelList');
    var scroll = $list.scrollTop();

    $box.toggleClass('collapsed', parallelState.collapsed);

    $box.find('.parallelHead').html(
        '<b>⚠️ ' + cases.length + ' weitere Meldung' + (cases.length === 1 ? '' : 'en') + '</b>'
      + ' gegen ' + escapeTemplateHtml(baseVariables.reportedUser)
      + (open ? ' <span class="parallelBadge">' + open + ' offen</span>' : '')
      + (fresh ? ' <span class="parallelBadge parallelBadgeNew">' + fresh + ' neu</span>' : '')
      + '<a href="#" class="parallelToggle" title="Ein-/Ausklappen">'
      + (parallelState.collapsed ? '+' : '–') + '</a>');

    $list.html(items);
    $list.scrollTop(scroll);

    $box.find('.parallelHint').html(
        'ab ' + PARALLEL_WINDOW_MINUTES + ' min vor dieser Meldung · '
      + '<a href="' + buildParallelSearchUri() + '" target="_blank">alle Meldungen</a><br>'
      + 'zuletzt geprüft ' + (parallelState.lastCheck?.toLocaleTimeString('de-DE') ?? '–')
      + ' · alle ' + (PARALLEL_REFRESH_INTERVAL / 1000) + ' s'
      + (marked ? ' · <a href="#" class="parallelAck">Markierungen löschen</a>' : ''));

    // erste Markierung in den sichtbaren Bereich holen
    var $first = $list.find('.parallelEntryNew, .parallelEntryChanged').first();

    if(fresh && $first.length)
        $list.scrollTop($list.scrollTop() + ($first.offset().top - $list.offset().top));
}

// Markierung einer einzelnen Meldung entfernen
export function clearParallelMark(id)
{
    if(!id || !parallelState.marks[id])
        return;

    delete parallelState.marks[id];

    parallelState.lastCases.forEach(function(entry) {
        if(entry.id === id)
            entry.mark = null;
    });

    // verzögert, damit das target="_blank" des angeklickten Links noch greift
    setTimeout(function() { renderParallelCases(parallelState.lastCases); }, 50);
}
