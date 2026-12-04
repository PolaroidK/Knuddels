// Parallelmeldungen regelmäßig prüfen und vergleichen.
import { baseVariables } from './case-context.mjs';
import { getReportStart, isPlausibleCaseStart } from './case-dates.mjs';
import { escapeTemplateHtml, showModernToast } from './dialogs.mjs';
import { applyResolvedCache, collectParallelCases, isLoginResponse, resolveParallelCases } from './parallel-search.mjs';
import { PARALLEL_REFRESH_INTERVAL, PARALLEL_WINDOW_MINUTES, buildParallelSearchUri, parallelState } from './parallel-state.mjs';
import { renderParallelCases } from './parallel-view.mjs';

function getCurrentCaseIDs()
{
   var ids = {};

    var add = function(value) {
        var id = (value ?? '').toString().replace(/\D/g, '');

        if(id)
            ids[id] = true;
    };

    add(new URL(window.location).searchParams.get('id'));
    add(baseVariables.reportID);

    $('input[name="id"]').each(function() {
        add($(this).val());
    });

    // Zwischenüberschriften der Teilmeldungen: "Meldung 2/2: (1425524522)"
    $('#content h3 div').each(function() {
        var match = $(this).text().match(/Meldung\s+\d+\s*\/\s*\d+\s*:\s*\((\d+)\)/);

        if(match)
            add(match[1]);
    });

    // jeder Log-Bereich trägt seine Fall-ID im eingebetteten Script
    var pattern = /var\s+caseId\s*=\s*'(\d+)'/g;
    var content = $('#content').html() ?? '';
    var match = null;

    while((match = pattern.exec(content)) !== null)
        add(match[1]);

    return ids;
}

function sortParallelCases(cases)
{
    // offene zuerst, innerhalb dessen chronologisch
    return cases.sort(function(a, b) {
        return (b.open - a.open) || (a.started - b.started);
    });
}

function isCaseUnjudged()
{
    if(/\(geschlossen/i.test($('#header h1').text() + document.title))
        return false;

    var judged = true;

    $('#content div').each(function() {
        if($(this).text().trim() !== 'Bewertet als:')
            return;

        judged = !/noch nicht bewertet/i.test($(this).next().text());

        return false;
    });

    return !judged;
}

// Kennung des aktuellen Zustands - ändert sie sich, hat sich an der Meldung etwas getan
function getParallelSignature(entry)
{
    return [entry.open ? 'offen' : 'zu',
            entry.state ?? '', entry.handler ?? '', entry.judgement ?? '',
            entry.type ?? '', entry.mergedInto ?? '',
            isPlausibleCaseStart(entry.started) ? entry.started.getTime() : 0].join('|');
}

// vergleicht mit dem vorherigen Durchlauf und setzt die Markierungen
function diffParallelCases(cases, initial)
{
    var fresh = 0;
    var present = {};

    cases.forEach(function(entry) {
        var signature = getParallelSignature(entry);
        var previous = parallelState.known[entry.id];

        present[entry.id] = true;

        if(previous === undefined)
        {
            // beim ersten Durchlauf ist alles Bestand, nichts ist "neu"
            if(!initial)
            {
                parallelState.marks[entry.id] = 'new';
                fresh++;
            }
        }
        // ein "neu" bleibt "neu", auch wenn danach noch eine Änderung kommt
        else if(previous !== signature && parallelState.marks[entry.id] !== 'new')
            parallelState.marks[entry.id] = 'changed';

        parallelState.known[entry.id] = signature;
    });

    // was aus dem Ergebnis verschwindet (z. B. zusammengefasst), auch vergessen
    Object.keys(parallelState.known).forEach(function(id) {
        if(present[id])
            return;

        delete parallelState.known[id];
        delete parallelState.marks[id];
    });

    return fresh;
}

function handleParallelResult(cases)
{
    // Erst der erste erfolgreiche Durchlauf ist der Bestand.
    var fresh = diffParallelCases(cases, !parallelState.baseline);
    parallelState.baseline = true;

    cases.forEach(function(entry) {
        entry.mark = parallelState.marks[entry.id];
    });

    parallelState.lastCheck = new Date();
    parallelState.lastCases = sortParallelCases(cases);

    renderParallelCases(parallelState.lastCases);

    if(fresh)
        showModernToast('<b>' + fresh + ' neue parallele Meldung' + (fresh === 1 ? '' : 'en') + '</b> gegen '
                      + escapeTemplateHtml(baseVariables.reportedUser) + '.', 8000);
}

// ein Durchlauf der Suche
function refreshParallelCases()
{
    if(parallelState.running)
        return;

    parallelState.running = true;

    var finished = false;
    var done = function() { if(!finished) { finished = true; parallelState.running = false; } };

    GM_xmlhttpRequest({
        method: 'GET',
        url: buildParallelSearchUri(),
        timeout: 15000,
        ontimeout: function() { done(); },
        onabort: function() { done(); },
        onload: function(res) {
            if(res.status !== 200 || isLoginResponse(res))
            {
                console.log('Extended Admincall - Parallelmeldungen: HTTP ' + res.status);
                done();
                return;
            }

            try
            {
                var cases = collectParallelCases(res.responseText, parallelState.ownIDs, parallelState.from);

                applyResolvedCache(cases);

                resolveParallelCases(cases, parallelState.from, function(confirmed) {
                    handleParallelResult(confirmed);
                    done();
                });
            }
            catch(error)
            {
                console.log('Extended Admincall - Parallelmeldungen:', error);
                done();
            }
        },
        onerror: function(error) {
            console.log('Extended Admincall - Parallelmeldungen:', error);
            done();
        }
    });
}

function startParallelPolling()
{
    if(parallelState.timer)
        return;

    parallelState.timer = setInterval(function() {
        // im Hintergrundtab keine Requests verbrennen
        if(!document.hidden)
            refreshParallelCases();
    }, PARALLEL_REFRESH_INTERVAL);

    // beim Zurückwechseln sofort auf Stand bringen
    $(document).on('visibilitychange', function() {
        if(!document.hidden)
            refreshParallelCases();
    });
}

// Suche anstoßen und im Nachlauf halten
export function initParallelCases()
{
    if(parallelState.initialized)
        return;

    if(!/ac_viewcase\.pl/.test(window.location.href) && !/ac_editcase\.pl/.test(window.location.href))
        return;

    var nick = (baseVariables.reportedUser ?? '').trim();
    var ownIDs = getCurrentCaseIDs();
    var start = getReportStart();

    if(!nick || !Object.keys(ownIDs).length || !isCaseUnjudged())
        return;

    if(!isPlausibleCaseStart(start))
        return;

    parallelState.initialized = true;
    parallelState.ownIDs = ownIDs;
    parallelState.from = new Date(start.getTime() - PARALLEL_WINDOW_MINUTES * 60000);

    refreshParallelCases();
    startParallelPolling();
}
