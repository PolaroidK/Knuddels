// Originalen Wortlaut einer Protokollzeile lesen und vor der Aufbereitung festhalten.

// Verfasser und Aussage stehen vor der nativen Angabe „TT.MM.JJJJ, HH:MM:SS Uhr, …“.
const timePattern = /^\s*(\d{1,2}\.\d{1,2}\.\d{2,4}),?\s+(\d{1,2}:\d{2})(?::\d{2})?(?:\s*Uhr)?(?![\d:])/;
const leadingTime = /^\s*(?:\d{1,2}\.\d{1,2}\.\d{2,4},?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*Uhr)?\s*$/;
const originals = new WeakMap();

function plainText(node)
{
    if(node.nodeType === 3) return node.textContent.replace(/[\t\r\n]+/g, ' ');
    if(node.nodeType !== 1 || node.matches('.translate, .quotedMessage, script, style, .case-quote-ui')) return '';
    if(node.tagName === 'BR') return '\n';
    return Array.from(node.childNodes, plainText).join('');
}

function readLine(element)
{
    var copy = element.cloneNode(true);
    copy.querySelectorAll('.translate, .quotedMessage, script, style').forEach(node => node.remove());
    var all = Array.from(copy.querySelectorAll('*'));

    // Die letzte eigenständige Zeitangabe beendet die Aussage.
    var timestamp = '', meta = all.filter(node => timePattern.test(node.textContent) && !node.querySelector('b, strong')?.textContent.includes(':')).at(-1);
    if(meta && !meta.contains(copy.querySelector('b, strong'))) {
        var date = meta.textContent.match(timePattern), preceding = copy.ownerDocument.createRange();
        preceding.setStart(copy, 0); preceding.setEndBefore(meta);
        // Eine Zeit vor dem Verfasser ist keine abschließende Angabe.
        if(preceding.toString().trim()) {
            timestamp = date[1] + ', ' + date[2] + ' Uhr';
            preceding.setStartBefore(meta); preceding.setEnd(copy, copy.childNodes.length);
            preceding.deleteContents();
        }
    }
    if(!timestamp) {
        var rows = plainText(copy).split('\n'), last = rows.at(-1).match(timePattern);
        if(rows.length > 1 && last) {
            timestamp = last[1] + ', ' + last[2] + ' Uhr';
            var lastBreak = Array.from(copy.querySelectorAll('br')).at(-1), tail = copy.ownerDocument.createRange();
            tail.setStartBefore(lastBreak); tail.setEnd(copy, copy.childNodes.length); tail.deleteContents();
        }
    }

    var author = '', bold = copy.querySelector('b, strong');
    if(bold) {
        var before = copy.ownerDocument.createRange();
        before.setStart(copy, 0); before.setEndBefore(bold);
        var prefix = before.toString(), name = bold.textContent.replace(/\s+/g, ' ').trim();
        var rest = plainText(copy).slice(plainText(copy).indexOf(bold.textContent) + bold.textContent.length);
        if((!prefix.trim() || leadingTime.test(prefix)) && (/:$/.test(name) || /^\s*:/.test(rest))) {
            author = name.replace(/\s*:$/, '').trim();
            before.setStart(copy, 0); before.setEndAfter(bold); before.deleteContents();
        }
    }
    var statement = plainText(copy).replace(/^\s*:?[  ]*/, author ? '' : '$&').split('\n').map(row => row.trimEnd()).join('\n').trim();
    // Das native Trennzeichen vor einem ausgeblendeten Zitat gehört nicht zur Aussage.
    if(element.querySelector('.quotedMessage') || /\[Zitierte Nachricht/.test(statement)) statement = statement.replace(/\s*\/\s*\[Zitierte Nachricht[\s\S]*$/, '').trim();
    // Nur die native Hervorhebung zählt, unabhängig von Verfasser und späteren Klassen.
    return { author: author, statement: statement, timestamp: timestamp, highlighted: element.classList.contains('hilite') };
}

// Vor Klassenänderungen, Übersetzung und Zitataufbereitung aufrufen; spätere Änderungen zählen nicht.
export function rememberReportLine(element)
{
    if(element && !originals.has(element)) originals.set(element, readLine(element));
}

export function getReportLine(element)
{
    rememberReportLine(element);
    return originals.get(element);
}
