// Aufbau und Abschnitte des AE-Fallkommentars.
import { baseVariables } from './case-context.mjs';

// Führenden Abstand für Leerprüfung und Vorlagenvergleich ausblenden.
export function getCommentBody(text)
{
    return (text || '').replace(/^[\s\u200B#]*/, '');
}

// Leere AET-Grundgerüste sind kein sinnvoller Entwurf. Erst nachdem ein
// Platzhalter durch eine eigene Eingabe ersetzt wurde, soll gespeichert
// und später wiederhergestellt werden.
export function isAetTemplateSkeleton(text)
{
    // Neue Vorlagen heben Überschriften mit einem dezenten KCode hervor. Die KCode-Tags
    // gehören nicht zum Inhalt und dürfen das leere Grundgerüst nicht
    // wie eine Bearbeitung aussehen lassen.
    var comment = getCommentBody(text).replace(/°(?:B|BB|E|O|OO|\[\d{1,3},\d{1,3},\d{1,3}\])°|°r°/gi, '').trim();
    return /(?:AE-Verstoßnummer|AE-Relevanter Versto(?:ß|ss))/i.test(comment)
        && /_\*Verstoß dieser Meldung\*_\s*(?:#|\[CHATTEXT\])?\s*_\*Zusammenfassung \/ Benennung\*_\s*(?:#|\[ZUSAMMENFASSUNG DES VERSTOßES\])?\s*_\*Sanktion\*_\s*(?:#|\[WELCHE FOLGE\])?(?:\s*#){0,2}\s*$/i.test(comment);
}

export function isAetCommentTemplate(text)
{
    var comment = getCommentBody(text);
    return comment.includes('_*Verstoß dieser Meldung*_')
        && comment.includes('_*Zusammenfassung / Benennung*_')
        && comment.includes('_*Sanktion*_');
}

export function buildAetCommentTemplate(aeHistory)
{
    var history = aeHistory.history;
    var historyGap = /^Aus den angezeigten Admin\s?comments:/i.test(history) ? '\n\n' : '\n';
    // Ist die Historie nicht eindeutig, bleibt nur eine kurze Lücke vor
    // dem Punkt. Die Nummer kann dort direkt eingetippt werden, ohne einen
    // Platzhalter markieren oder löschen zu müssen.
    var numberLine = aeHistory.numberLine || (aeHistory.nextNumber === '[ZAHL]' ? '  .' : aeHistory.nextNumber + '.');
    var values = { number: numberLine, ems: aeHistory.emsText || 'EMS wird automatisch geprüft …', historyGap, history,
      quote: '', summary: '', sanction: '' };
    return baseVariables.settings.warnTextCollection.caseTemplate.replace(/\{(number|ems|historyGap|history|quote|summary|sanction)\}/g,
      function(match, key) { return values[key]; });
}

export function replaceAetCommentSection(comment, heading, nextHeading, content)
{
    var escapeRegExp = function(value) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    };
    var headingColorPattern = '(?:°(?:B|BB|E|O|OO|\\[\\d{1,3},\\d{1,3},\\d{1,3}\\])°)?';
    var startPattern = new RegExp(headingColorPattern + '_\\*' + escapeRegExp(heading) + '\\*_(?:°r°)?', 'i');
    var endPattern = new RegExp(headingColorPattern + '_\\*' + escapeRegExp(nextHeading) + '\\*_(?:°r°)?', 'i');
    var startMatch = (comment || '').match(startPattern);
    var endMatch = startMatch && comment.slice(startMatch.index + startMatch[0].length).match(endPattern);
    if(!startMatch || !endMatch)
        return null;
    var end = startMatch.index + startMatch[0].length + endMatch.index;

    // Der Inhalt belegt eine vorhandene Leerzeile der Vorlage.
    // Zwei Umbrüche danach genügen; ein dritter würde den Abschnitt verlängern.
    return comment.slice(0, startMatch.index + startMatch[0].length)
         + '\n' + content.trim() + '\n\n'
         + comment.slice(end);
}

// Die Sanktion ist der letzte Abschnitt des AET-Kommentars. Deshalb kann
// sie gezielt ersetzt werden, ohne die Fallbeschreibung zu verändern.
export function replaceAetCommentSanction(comment, content)
{
    var marker = (comment || '').match(/(?:°(?:B|BB|E|O|OO|\[\d{1,3},\d{1,3},\d{1,3}\])°)?_\*Sanktion\*_(?:°r°)?/i);
    if(!marker)
        return null;

    return comment.slice(0, marker.index + marker[0].length) + '\n' + content.trim() + '\n\n';
}

export function getAetCommentSection(comment, heading, nextHeading)
{
    var escapeRegExp = function(value) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    };
    var headingColorPattern = '(?:°(?:B|BB|E|O|OO|\\[\\d{1,3},\\d{1,3},\\d{1,3}\\])°)?';
    var startPattern = new RegExp(headingColorPattern + '_\\*' + escapeRegExp(heading) + '\\*_(?:°r°)?', 'i');
    var endPattern = new RegExp(headingColorPattern + '_\\*' + escapeRegExp(nextHeading) + '\\*_(?:°r°)?', 'i');
    var startMatch = (comment || '').match(startPattern);
    var endMatch = startMatch && comment.slice(startMatch.index + startMatch[0].length).match(endPattern);
    if(!startMatch || !endMatch)
        return '';
    var start = startMatch.index + startMatch[0].length;
    var end = start + endMatch.index;

    // Eine einzelne # steht in KCode für einen Zeilenumbruch. In einem
    // Admincomment ist sie kein Bestandteil der Zusammenfassung.
    return comment.slice(start, end).split(/\r?\n/).filter(function(line) {
        return line.trim() !== '#';
    }).join('\n').trim();
}

// Textbereich zwischen den Überschriften; beide Schreibweisen werden erkannt.
export function findViolationSection(comment)
{
    var heading = name => new RegExp('(?:°(?:B|BB|E|O|OO|\\[\\d{1,3},\\d{1,3},\\d{1,3}\\])°)?_\\*' + name + '\\*_(?:°r°)?', 'i');
    var startMatch = (comment || '').match(heading('Verstoß dieser Meldung'));
    if(!startMatch) return null;
    var start = startMatch.index + startMatch[0].length;
    var rest = comment.slice(start), endMatch = rest.match(heading('Zusammenfassung / Benennung'));
    // Außerhalb der AE-Vorlage endet der Abschnitt an der nächsten Überschrift oder am Textende.
    var next = endMatch ? endMatch.index : rest.search(/\n(?:°[^°\n]{1,15}°)?_\*[^\n]+\*_/);
    return { start: start, end: next < 0 ? comment.length : start + next, heading: startMatch.index };
}

export const violationHeading = '_*Verstoß dieser Meldung*_';

export function getAetAdminCommentStorageKey()
{
    var reportID = (baseVariables.reportID || '').replace(/\D/g, '');
    if(!reportID)
    {
        try { reportID = new URL(window.location.href).searchParams.get('id') || ''; }
        catch(error) { reportID = ''; }
        reportID = reportID.replace(/\D/g, '');
    }
    return reportID ? 'aetAdminComment_' + reportID : null;
}

export function getAetSanctionText(comment)
{
    return (comment || '').split(/_\*Sanktion\*_(?:°r°)?\s*/i).slice(1).join('').trim();
}
