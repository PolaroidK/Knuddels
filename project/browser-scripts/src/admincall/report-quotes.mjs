// Protokollzeilen per Doppelklick in den Fallkommentar übernehmen und markieren.
import { findViolationSection, isAetCommentTemplate, violationHeading } from './aet-comment.mjs';
import { showModernToast } from './dialogs.mjs';
import { escapeTemplateHtml } from './dialogs.mjs';
import { claimQuotes, formatQuote, hasFormatCharacters, remainingQuotes, toggleQuote } from './quote-text.mjs';
import { getReportLine } from './report-line.mjs';

// Übernommene Zeilen je Kommentarfeld, nur für die geöffnete Seite.
const knownQuotes = new WeakMap();
const ignoredTargets = 'a, button, input, select, textarea, label, summary, [contenteditable], [onclick], .translate';
const lineHint = 'Doppelklick übernimmt die Zeile in den Kommentar';
let bound = false, updateTimer = null, lastHint = null, lastArea = null;

// Nur den jeweils letzten Hinweis zeigen, damit er keine Zeilen verdeckt.
function showHint(text, duration)
{
    lastHint?.remove();
    lastHint = showModernToast(text, duration);
}

function reportLines()
{
    return Array.from(document.querySelectorAll('.log .content-type-section p')).filter(line =>
        !line.closest('.modal, .reportContent, .profileSection') && !line.querySelector('p'));
}

function visibleAreas()
{
    return $('#content textarea[name="comment"]').filter(function() { return !$(this).closest('.modal').length && $(this).is(':visible'); });
}

// Bewertung oder Weiterleitung: Sind beide offen, zählt das zuletzt benutzte Formular.
function commentArea()
{
    var $areas = visibleAreas();
    if($areas.length > 1 && $areas.is(lastArea)) return lastArea;
    if($areas.length > 1 && $areas.filter('#hideifclosed *').length === 1) $areas = $areas.filter('#hideifclosed *');
    return $areas.length === 1 ? $areas[0] : null;
}

function rememberArea(event)
{
    var form = event.target?.closest?.('#content form');
    var areas = form && !form.closest('.modal') ? form.querySelectorAll('textarea[name="comment"]') : [];
    if(areas.length === 1) lastArea = areas[0];
}

function quoteOf(line)
{
    var data = getReportLine(line);
    return Object.assign({ key: line, block: data.statement ? formatQuote(data, data.highlighted) : '' }, data);
}

function contentRange(text)
{
    var section = findViolationSection(text);
    return section ? Object.assign({ section: true, content: text.slice(section.start, section.end).replace(/^\n/, '').replace(/\s+$/, '') }, section)
        : { section: false, content: text };
}

// Jede Zeile gehört unter „Verstoß dieser Meldung“. Fehlt der Abschnitt, entsteht er am Ende;
// außerhalb der AE-Vorlage verschwindet er mit seiner letzten Zeile.
function writeContent(text, range, result, block)
{
    if(!range.section) {
        if(result.action === 'removed') return result.content;
        var own = /^#?$/.test(text.trim()) ? '' : text.replace(/\s+$/, '') + '\n\n';
        return own + violationHeading + '\n' + block;
    }
    var after = text.slice(range.end);
    if(!result.content.trim() && !isAetCommentTemplate(text))
        return [text.slice(0, range.heading).replace(/\s+$/, ''), after.replace(/^\s+/, '')].filter(Boolean).join('\n\n');
    return text.slice(0, range.start) + '\n' + result.content + (after ? '\n\n' + after.replace(/^\n/, '') : '');
}

function updateMarks()
{
    updateTimer = null;
    var area = commentArea(), lines = reportLines(), claims = new Map();
    if(area && area.value.trim()) {
        var quotes = lines.map(quoteOf), known = knownQuotes.get(area) || new Set();
        var content = contentRange(area.value).content;
        claims = claimQuotes(content, quotes, known).claims;
        knownQuotes.set(area, remainingQuotes(content, quotes, known));
    } else if(area) knownQuotes.delete(area);
    lines.forEach(line => {
        line.classList.toggle('case-quote-taken', claims.has(line));
        // Zeigt zugleich, dass die Übernahme auf dieser Seite bereit ist.
        if(!line.title) line.title = lineHint;
    });
    return claims.size;
}

function scheduleMarks()
{
    if(updateTimer === null) updateTimer = setTimeout(updateMarks, 80);
}

function takeLine(line)
{
    var area = commentArea();
    if(!area) {
        showHint(visibleAreas().length ? 'Mehrere Kommentarfelder sind offen. Bitte zuerst in das gewünschte Feld klicken.'
            : 'Bitte zuerst das Kommentarfeld der Meldung öffnen. Es wurde nichts übernommen.');
        return;
    }
    var quotes = reportLines().map(quoteOf), quote = quotes.find(entry => entry.key === line);
    if(!quote?.block) { showHint('Diese Zeile enthält keinen übernehmbaren Text.'); return; }
    var range = contentRange(area.value), known = knownQuotes.get(area) || new Set();
    known = remainingQuotes(range.content, quotes, known);
    var result = toggleQuote(range.content, quotes, line, known);
    if(result.action === 'modified') {
        showHint('Diese Zeile wurde im Kommentar verändert und bleibt deshalb stehen. Bitte dort bearbeiten.'); return;
    }
    var scroll = area.scrollTop, pageX = window.scrollX, pageY = window.scrollY, selectionStart = area.selectionStart, selectionEnd = area.selectionEnd;
    area.value = writeContent(area.value, range, result, quote.block);
    area.setSelectionRange(Math.min(selectionStart, area.value.length), Math.min(selectionEnd, area.value.length));
    area.scrollTop = scroll;
    if(result.action === 'added') known.add(line); else known.delete(line);
    knownQuotes.set(area, known);
    area.dispatchEvent(new Event('input', { bubbles: true }));
    if(window.scrollX !== pageX || window.scrollY !== pageY) window.scrollTo(pageX, pageY);

    clearTimeout(updateTimer);
    var count = updateMarks();
    var hints = [count === 1 ? '1 Zeile übernommen' : count + ' Zeilen übernommen'];
    if(result.action === 'added') {
        if(hasFormatCharacters(quote)) hints.push('Enthält Zeichen wie _ ° # § ", bitte die Formatierung prüfen.');
    }
    showHint(hints.join('<br>'), hints.length > 1 ? 6000 : 2500);
}

function lineAt(target)
{
    var line = target?.closest?.('.log p');
    return line && !line.closest('.modal, .reportContent') ? line : null;
}

function handleDoubleClick(line, target)
{
    var control = target.closest(ignoredTargets);
    if(control && control !== line && line.contains(control)) return;
    if(line.closest('.profileSection')) {
        // Markieren und Kopieren von Hand bleibt hier möglich.
        showHint('Profilinhalte werden nicht übernommen.'); return;
    }
    if(!reportLines().includes(line)) { showHint('Diese Zeile konnte nicht zugeordnet werden.'); return; }
    try { takeLine(line); }
    catch(error) { showHint('Die Zeile konnte nicht übernommen werden: ' + escapeTemplateHtml(error.message)); }
    return true;
}

// Zwei Klicks auf dieselbe Zeile zählen, unabhängig vom Klickzähler des Browsers.
// Ziehen und weitere Klicks der gleichen Folge schalten nicht um.
function watchDoubleClicks(action)
{
    var pressed = null, previous = null, done = null;
    // Läuft das Script mehrfach, handelt nur die zuletzt gestartete Instanz.
    var owner = String(Date.now()) + Math.random();
    document.documentElement.setAttribute('data-polaroid-quotes', owner);
    var isOwner = () => document.documentElement.getAttribute('data-polaroid-quotes') === owner;
    var near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= 6;
    var place = event => ({ x: event.clientX, y: event.clientY });
    var finish = function(line, event) {
        done = { line: line, time: event.timeStamp };
        previous = null;
        if(action(line, event.target)) window.getSelection()?.removeAllRanges();
    };
    // Gehört der Klick noch zur Folge eines bereits ausgeführten Doppelklicks?
    var continues = function(line, event) {
        // Zählt der Browser wieder bei eins, beginnt eine neue Folge.
        if(event.type === 'click' && event.detail === 1) done = null;
        if(!done || done.line !== line || event.timeStamp - done.time > 600) return false;
        done.time = event.timeStamp;
        return true;
    };
    window.addEventListener('mousedown', function(event) { pressed = place(event); }, true);
    window.addEventListener('click', function(event) {
        var line = event.button === 0 ? lineAt(event.target) : null;
        // Per Tastatur oder Script ausgelöste Klicks sind keine Mausklicks.
        if(!line || !isOwner() || !event.isTrusted || (pressed && !near(pressed, place(event)))) { previous = null; return; }
        if(continues(line, event)) return;
        if(previous && previous.line === line && event.timeStamp - previous.time <= 500 && near(previous, place(event))) finish(line, event);
        else previous = Object.assign({ line: line, time: event.timeStamp }, place(event));
    }, true);
    // Langsamer eingestellte Doppelklicks meldet der Browser selbst.
    window.addEventListener('dblclick', function(event) {
        var line = event.button === 0 ? lineAt(event.target) : null;
        if(!line || !isOwner() || (pressed && !near(pressed, place(event))) || continues(line, event)) return;
        finish(line, event);
    }, true);
}

export function initReportQuotes()
{
    scheduleMarks();
    if(bound) return;
    bound = true;
    watchDoubleClicks(handleDoubleClick);
    ['focusin', 'input', 'change', 'click'].forEach(type => document.addEventListener(type, rememberArea, true));
    ['focusin', 'input', 'change', 'click', 'keyup'].forEach(type => document.addEventListener(type, scheduleMarks));
    window.addEventListener('pageshow', scheduleMarks);
    // Nachgeladene oder ersetzte Zeilen erhalten ihre Markierung ebenfalls.
    new MutationObserver(function(records) {
        if(records.some(record => Array.from(record.addedNodes).some(node => node.nodeType === 1 && (node.matches('.log, .log *, textarea') || node.querySelector('.log, textarea'))))) scheduleMarks();
    }).observe(document.querySelector('#main') || document.body, { childList: true, subtree: true });
}
