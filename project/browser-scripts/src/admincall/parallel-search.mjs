// Suchtreffer und Details der Parallelmeldungen lesen.
import { baseVariables } from './case-context.mjs';
import { extractCaseStart, isPlausibleCaseStart, parseAcDateTime } from './case-dates.mjs';
import { PARALLEL_DETAIL_LIMIT, PARALLEL_RESOLVE_TTL, parallelState } from './parallel-state.mjs';

// Trefferzeilen der Meldungsrecherche einsammeln
// Spalten: 0 Meldenummer/Priorität/Status-Code | 1 Typ | 2 letzter Bearbeiter + Bewertung | 3 Start + Status
export function collectParallelCases(html, ownIDs, from)
{
    var cases = [];
    var seen = {};

    $($.parseHTML(html)).find('tr').each(function() {
        var $cells = $(this).find('td');
        var $link = $cells.eq(0).find('a[href*="ac_viewcase.pl"]').first();

        if($cells.length < 4 || !$link.length)
            return;

        var idMatch = $link.attr('href').match(/id=(\d+)/);

        if(!idMatch || ownIDs[idMatch[1]] || seen[idMatch[1]])
            return;

        var started = parseAcDateTime($cells.eq(3).text());
        var stateCode = ($cells.eq(0).find('div[title]').attr('title') ?? '').trim().toUpperCase();
        var open = stateCode !== 'CLOSED';

        // 01.01.70 heißt: noch nicht begonnen ODER in eine andere Meldung
        // zusammengefasst - beides klärt erst die Meldung selbst
        var unknownStart = !isPlausibleCaseStart(started);

        if(!unknownStart && started < from)
            return;

        seen[idMatch[1]] = true;

        var handlerText = $cells.eq(2).text().replace(/\s+/g, ' ').trim().split('Bewert.:');
        var type = $cells.eq(1).text().replace(/\s+/g, ' ').trim();

        cases.push({
            id: idMatch[1],
            label: $link.text().trim() || idMatch[1],
            started: started,
            needsDetail: unknownStart,
            type: (type === '-' || type === '–') ? '' : type,
            open: open,
            state: $cells.eq(3).find('span').last().text().replace(/\s+/g, ' ').trim(),
            handler: (handlerText[0] ?? '').trim(),
            judgement: (handlerText[1] ?? '').trim()
        });
    });

    return cases;
}

// Eine Anmeldeseite mit Status 200 ist kein leeres Suchergebnis.
export function isLoginResponse(res)
{
    return /\/(?:ac_)?login\b/i.test(res.finalUrl || '') || /type=["']?password|action=["'][^"']*login/i.test(res.responseText || '');
}

function resolveParallelCase(entry, ready)
{
    var finished = false;
    var done = function() { if(!finished) { finished = true; ready(); } };
    GM_xmlhttpRequest({
        method: 'GET',
        url: baseVariables.BaseUri + '/ac/ac_viewcase.pl?domain=knuddels.de&id=' + entry.id,
        timeout: 15000,
        ontimeout: function() { done(); },
        onabort: function() { done(); },
        onload: function(res) {
            if(res.status !== 200 || isLoginResponse(res))
            {
                done();
                return;
            }

            try
            {
                var doc = $($.parseHTML(res.responseText));
                var head = doc.find('h1').first().text();

                // zusammengefasste Meldungen erben Nummer und Status der Sammelmeldung
                if(/\(geschlossen/i.test(head))
                    entry.open = false;

                var parent = head.match(/Meldung\s+(\*?[\d.]+)/);

                if(parent && parent[1].replace(/\D/g, '') !== entry.id)
                    entry.mergedInto = parent[1];

                var started = extractCaseStart(doc, entry.id);

                if(isPlausibleCaseStart(started))
                    entry.started = started;
            }
            catch(error)
            {
                console.log('Extended Admincall - Parallelmeldung ' + entry.id + ':', error);
            }

            // Ergebnis merken, damit der Nachlauf nicht alle 10 s dieselben Fälle nachlädt
            parallelState.resolved[entry.id] = {
                started: entry.started,
                mergedInto: entry.mergedInto,
                closed: !entry.open,
                fetched: Date.now()
            };

            done();
        },
        onerror: function() { done(); }
    });
}

// bereits nachgeladene Fälle aus dem Cache bedienen
export function applyResolvedCache(cases)
{
    cases.forEach(function(entry) {
        if(!entry.needsDetail)
            return;

        var cached = parallelState.resolved[entry.id];

        if(!cached)
            return;

        // ohne verwertbare Startzeit nur kurz cachen - der Fall kann noch beginnen
        if(!isPlausibleCaseStart(cached.started) && (Date.now() - cached.fetched) > PARALLEL_RESOLVE_TTL)
        {
            delete parallelState.resolved[entry.id];
            return;
        }

        entry.started = cached.started;
        entry.mergedInto = cached.mergedInto;
        entry.needsDetail = false;

        if(cached.closed)
            entry.open = false;
    });
}

// alle offenen Fälle ohne verwertbare Startzeit nachschlagen
export function resolveParallelCases(cases, from, ready)
{
    var pending = cases.filter(function(entry) { return entry.needsDetail; })
                       .sort(function(a, b) { return Number(b.id) - Number(a.id); })
                       .slice(0, PARALLEL_DETAIL_LIMIT);

    var finish = function() {
        // geschlossene bleiben drin - raus fliegt nur, was sich nicht
        // datieren ließ oder außerhalb des Zeitfensters liegt
        ready(cases.filter(function(entry) {
            return isPlausibleCaseStart(entry.started) && entry.started >= from;
        }));
    };

    var open = pending.length;

    if(!open)
    {
        finish();
        return;
    }

    pending.forEach(function(entry) {
        resolveParallelCase(entry, function() {
            if(--open === 0)
                finish();
        });
    });
}
