// Zeitpunkte einer Meldung lesen.

// "13.08.2026, 17:08" / "13.08.26, 17:08" -> Date
export function parseAcDateTime(text)
{
    var match = (text ?? '').match(/(\d{2})\.(\d{2})\.(\d{2,4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);

    if(!match)
        return null;

    var year = parseInt(match[3], 10);

    // zweistellig: 70-99 sind 19xx. Sonst wird aus dem Unix-Nullpunkt
    // (01.01.70) das Jahr 2070 und die Meldung rutscht durch jede Zeitgrenze
    if(match[3].length === 2)
        year += (year < 70) ? 2000 : 1900;

    return new Date(year, parseInt(match[2], 10) - 1, parseInt(match[1], 10),
                    parseInt(match[4], 10), parseInt(match[5], 10), parseInt(match[6] ?? '0', 10));
}

export function extractCaseStart(doc, caseID)
{
    var current = null;
    var fallback = null;
    var start = null;

    doc.find('div').each(function() {
        var $div = $(this);
        var text = $div.text().trim();

        // "Meldung 2/2: (1423726211)" leitet den nächsten Teilblock ein
        var head = text.match(/^Meldung\s+\d+\s*\/\s*\d+\s*:\s*\((\d+)\)$/);

        if(head)
        {
            current = head[1];
            return;
        }

        if(!/^Wann(\s*\/\s*Wo)?:$/.test(text))
            return;

        var value = parseAcDateTime($div.next().text());

        if(!value)
            return;

        if(!fallback)
            fallback = value;

        if(current === caseID)
        {
            start = value;
            return false;
        }
    });

    return start ?? fallback;
}

export function isPlausibleCaseStart(date)
{
    return date instanceof Date && !isNaN(date.getTime())
        && date.getFullYear() >= 2000
        && date.getTime() <= Date.now() + 86400000;
}

// Startzeitpunkt der Meldung aus dem Kopfbereich ("Wann:" bzw. "Wann/Wo:")
export function getReportStart()
{
    var start = null;

    $('#content div').each(function() {
        if(!/^Wann(\s*\/\s*Wo)?:$/.test($(this).text().trim()))
            return;

        start = parseAcDateTime($(this).next().text());

        return start ? false : undefined;
    });

    return start;
}
