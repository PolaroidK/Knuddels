// Protokollzeilen als Textblöcke im Fallkommentar: formatieren, wiederfinden, einfügen.

// Einzige Stelle für die Farbe hervorgehobener Zeilen (°R° = Rot, °r° beendet die Farbe).
export const quoteColor = Object.freeze({ start: '°R°', end: '°r°' });

// Unausgefüllte Platzhalter älterer AE-Vorlagen gelten als leerer Abschnitt.
const emptySection = /^(?:#|\[CHATTEXT\])?$/;

export function formatQuote({ author, statement, timestamp }, highlighted)
{
    var head = author ? author + ': ' + statement : statement;
    return [highlighted ? quoteColor.start + head + quoteColor.end : head, timestamp].filter(Boolean).join('\n');
}

export function hasFormatCharacters({ author, statement })
{
    return /[_°#§"]/.test(author + statement);
}

// Ordnet die Blöcke im Text den Protokollzeilen zu. Gleichlautende Zeilen werden
// getrennt gezählt; bereits bekannte Zeilen haben Vorrang, sonst gilt die Protokollfolge.
export function claimQuotes(content, quotes, known)
{
    var lines = content.split('\n'), used = new Set(), claims = new Map(), groups = new Map();
    quotes.forEach(function(quote, order) {
        if(!quote.block) return;
        if(!groups.has(quote.block)) groups.set(quote.block, []);
        groups.get(quote.block).push({ quote: quote, order: order });
    });
    var starts = new Map();
    lines.forEach(function(line, index) {
        if(!starts.has(line)) starts.set(line, []);
        starts.get(line).push(index);
    });
    // Längere Blöcke zuerst, damit eine Zeile ohne Zeitangabe keinen Teil davon belegt.
    Array.from(groups).sort((a, b) => b[0].split('\n').length - a[0].split('\n').length).forEach(function([block, members]) {
        var parts = block.split('\n'), found = [];
        (starts.get(parts[0]) || []).forEach(function(index) {
            if(found.length < members.length && parts.every((part, offset) => lines[index + offset] === part && !used.has(index + offset))) {
                parts.forEach((part, offset) => used.add(index + offset));
                found.push(index);
            }
        });
        if(!found.length) return;
        members.slice().sort((a, b) => known.has(b.quote.key) - known.has(a.quote.key) || a.order - b.order)
            .slice(0, found.length).sort((a, b) => a.order - b.order)
            .forEach((member, index) => claims.set(member.quote.key, { start: found[index], length: parts.length, order: member.order }));
    });
    return { lines: lines, used: used, claims: claims };
}

// Eine übernommene Zeile ist verändert, wenn noch ein erkennbarer Rest davon steht.
// Ein bloßes „Nick:“ in eigenem Text genügt dafür nicht.
function isModified(quote, quotes, state, wasKnown)
{
    var bare = text => (text || '').replaceAll(quoteColor.start, '').replaceAll(quoteColor.end, '').trim();
    var prefix = quote.author ? quote.author + ': ' : '', head = bare(quote.block.split('\n')[0]);
    var free = index => index >= 0 && index < state.lines.length && !state.used.has(index);
    var byAuthor = index => free(index) && !!prefix && bare(state.lines[index]).startsWith(prefix.trim());
    // Nach einem Neuladen gilt eine Zeitangabe nur, wenn keine andere freie Zeile zu ihr passt.
    var onlyCandidate = quotes.filter(entry => !state.claims.has(entry.key) && entry.author === quote.author && entry.timestamp === quote.timestamp).length === 1;
    return state.lines.some(function(line, index) {
        if(!free(index)) return false;
        var text = bare(line);
        if(text && text === head) return true;
        if(quote.timestamp && line.trim() === quote.timestamp && free(index - 1) && state.lines[index - 1].trim()
            && (wasKnown ? true : byAuthor(index - 1) && onlyCandidate)) return true;
        if(!wasKnown || !text.startsWith(prefix)) return false;
        // Ohne Zeitangabe zählt ein gemeinsamer Anfang der Aussage.
        var own = text.slice(prefix.length), original = head.slice(prefix.length), common = 0;
        while(common < own.length && common < original.length && own[common] === original[common]) common++;
        return common >= Math.max(4, Math.ceil(original.length / 2));
    });
}

// Bekannte Zeilen, die unverändert oder verändert noch im Text stehen.
export function remainingQuotes(content, quotes, known)
{
    var state = claimQuotes(content, quotes, known);
    return new Set(quotes.filter(quote => state.claims.has(quote.key)
        || (known.has(quote.key) && isModified(quote, quotes, state, true))).map(quote => quote.key));
}

export function toggleQuote(content, quotes, key, known)
{
    var state = claimQuotes(content, quotes, known);
    var quote = quotes.find(entry => entry.key === key), claim = state.claims.get(key), lines = state.lines.slice();
    if(claim) {
        lines.splice(claim.start, claim.length);
        // Die zum Block gehörende Leerzeile mitnehmen, eigener Text bleibt stehen.
        if((claim.start === 0 || lines[claim.start - 1].trim() === '') && claim.start < lines.length && lines[claim.start].trim() === '') lines.splice(claim.start, 1);
        else if(claim.start === lines.length && claim.start > 0 && lines[claim.start - 1].trim() === '') lines.splice(claim.start - 1, 1);
        return { action: 'removed', content: lines.join('\n') };
    }
    if(isModified(quote, quotes, state, known.has(key))) return { action: 'modified', content: content };
    if(emptySection.test(content.trim())) return { action: 'added', content: quote.block };

    var order = quotes.indexOf(quote);
    var claims = Array.from(state.claims.values()).sort((a, b) => a.start - b.start);
    var ordered = claims.every((entry, index) => !index || claims[index - 1].order < entry.order);
    var next = ordered && claims.find(entry => entry.order > order);
    if(next) {
        lines.splice(next.start, 0, ...quote.block.split('\n'), '');
        return { action: 'added', content: lines.join('\n') };
    }
    return { action: 'added', content: content.replace(/\s+$/, '') + '\n\n' + quote.block };
}
