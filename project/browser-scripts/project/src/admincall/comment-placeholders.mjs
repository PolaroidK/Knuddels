// Platzhalter im Kommentar setzen und anspringen.
import { applyWildcards, baseVariables } from './case-context.mjs';

// schreibt den Kommentar eines Templates ins Kommentarfeld der Meldung
export function setComment(key, extra)
{
    $('#content textarea[name="comment"]').removeData('warningCase').removeData('caseAnalysisFields');
    $('.warning-case-fields').remove();
    var template = baseVariables.settings.textTemplates[key];

    if(!template)
    {
        console.log('Extended Admincall – unbekanntes Template: ' + key);
        return;
    }

    // .val() statt .text(), damit der Wert auch in einem bereits
    // bearbeiteten Textarea sichtbar wird; trigger('input') für den Autosave
    $('textarea[id="comment"]').val(applyWildcards(template.text, extra)).trigger('input');
}

// [E] ist die Kanalmarkierung für einen Erotikchannel, kein Platzhalter.
// Die Prüfung und die Platzhalter-Navigation müssen dieselben Ausnahmen
// verwenden, damit sie nicht unterschiedliche Felder anzeigen.
export function findCommentPlaceholders(text)
{
    var pattern = /\[[^\]\n]{1,40}\]/g;
    var placeholders = [];
    var match = null;

    while((match = pattern.exec(text ?? '')) !== null)
    {
        if(!/^\[E\]$/i.test(match[0]))
            placeholders.push(match);
    }

    return placeholders;
}

// Fokus ins Kommentarfeld, erster Platzhalter markiert
export function focusFirstPlaceholder()
{
    var area = $('textarea[id="comment"]')[0];

    if(!area || !area.value)
        return;

    var match = findCommentPlaceholders(area.value)[0];

    // Auswahl vor focus() setzen, damit der Browser dorthin scrollt
    if(match)
        area.setSelectionRange(match.index, match.index + match[0].length);
    else
        area.setSelectionRange(area.value.length, area.value.length);

    area.focus();
}

// springt zum nächsten Platzhalter hinter der Cursorposition
export function focusNextPlaceholder()
{
    var area = $('textarea[id="comment"]')[0];

    if(!area || !area.value)
        return;

    var from = area.selectionEnd;
    var placeholders = findCommentPlaceholders(area.value);
    var first = placeholders[0];
    var match = placeholders.find(function(placeholder) {
        return placeholder.index >= from;
    });

    // hinter dem letzten Platzhalter wieder von vorn beginnen
    match = match ?? first;

    if(!match)
        return;

    area.setSelectionRange(match.index, match.index + match[0].length);
    area.focus();
}
