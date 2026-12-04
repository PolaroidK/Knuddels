// Bewertung vor dem Absenden prüfen.
import { getCommentBody } from './aet-comment.mjs';
import { findCommentPlaceholders } from './comment-placeholders.mjs';
import { askForConfirm, escapeTemplateHtml, showModernToast } from './dialogs.mjs';
import { clearCommentDrafts } from './drafts.mjs';

// URLs im Kommentar. Klammern/Satzzeichen am Ende gehören nicht mehr dazu,
// deshalb wird der Treffer nachträglich beschnitten
function urlPattern()
{
    return /\bhttps?:\/\/[^\s<>"'`\[\]]+/gi;
}

function trimUrlTail(url)
{
    return url.replace(/[.,;:!?)\]}>"']+$/, '');
}

// alle URLs mit noch unmaskiertem Unterstrich
function findUrlsWithUnderscores(text)
{
    var pattern = urlPattern();
    var found = [];
    var match = null;

    while((match = pattern.exec(text ?? '')) !== null)
    {
        var url = trimUrlTail(match[0]);

        // ein bereits maskiertes \_ zählt nicht als Treffer
        if(/(^|[^\\])_/.test(url))
            found.push(url);
    }

    return found;
}

// maskiert nur innerhalb der URL – \\?_ verhindert doppelte Backslashes
function escapeUrlUnderscores(text)
{
    return (text ?? '').replace(urlPattern(), function(match) {
        var url = trimUrlTail(match);

        return url.replace(/\\?_/g, '\\_') + match.substring(url.length);
    });
}

// wendet die Maskierung auf ein Textarea an und liefert die geänderten URLs
export function fixUrlUnderscores($area)
{
    var text = $area.val() ?? '';
    var affected = findUrlsWithUnderscores(text);

    if(!affected.length)
        return [];

    // trigger('input') stößt das Autosave mit an
    $area.val(escapeUrlUnderscores(text)).trigger('input');

    return affected;
}

// sammelt Auffälligkeiten der aktuellen Eingaben
export function getJudgementProblems()
{
    var problems = [];
    var $judgement = $('#hideifclosed select[name="judgement"]');
    var judgement = $judgement.val();
    var comment = $('#hideifclosed textarea[name="comment"]').val() ?? '';
    var sanctions = $('#hideifclosed input[type="checkbox"][name^="sanction_"]:checked').length;
    var placeholders = findCommentPlaceholders(comment).map(function(placeholder) {
        return placeholder[0];
    });

    if($judgement.length && judgement === '0')
        problems.push('Es ist keine Bewertung ausgewählt.');

    if(!getCommentBody(comment).trim())
        problems.push('Der Kommentar ist leer.');

    if(placeholders.length)
        problems.push('Im Kommentar stehen noch Platzhalter: ' + Array.from(new Set(placeholders)).join(', '));

    if(judgement === '1' && sanctions === 0)
        problems.push('Bewertung "Berechtigt", aber keine Maßnahme angehakt.');

    if(judgement === '2' && sanctions > 0)
        problems.push('Bewertung "Unberechtigt", aber es sind Maßnahmen angehakt.');

    $('#hideifclosed select[name^="judgeaccusernick"], #hideifclosed select[name^="judgeculpritnick"]').each(function() {
        if($(this).val() === '0')
            problems.push('Bewertung der/des Beteiligten fehlt (' + $(this).attr('name') + ').');
    });

    return problems;
}

// prüft die Eingaben vor dem Absenden
export function addSubmitValidation()
{
    var $form = $('#hideifclosed form');

    if(!$form.length || $form.data('validationBound'))
        return;

    $form.data('validationBound', true);

    $form.on('submit', function(event) {
        // bei reiner Typänderung nicht prüfen
        if($('#typechange').length && $('#typechange')[0].selectedIndex !== 0)
            return true;

        // Unterstriche in URLs maskieren, bevor irgendetwas geprüft wird
        var fixedUrls = fixUrlUnderscores($('#hideifclosed textarea[name="comment"]'));

        if(fixedUrls.length)
            showModernToast('Unterstriche in ' + fixedUrls.length + ' URL' + (fixedUrls.length === 1 ? '' : 's')
                          + ' maskiert:<br><br><span class="clipboardPreview">'
                          + escapeTemplateHtml(fixedUrls.join('\n')) + '</span>', 8000);

        // nach bestätigter Rückfrage nativ absenden
        if($form.data('validationPassed'))
            return true;

        var problems = getJudgementProblems();

        if(!problems.length)
        {
            clearCommentDrafts();
            return true;
        }

        event.preventDefault();

        var form = this, submitter = event.originalEvent?.submitter;

        askForConfirm({
            title: 'Vor dem Absenden bitte prüfen',
            items: problems,
            confirmLabel: 'Trotzdem absenden',
            onConfirm: function() {
                // Mit der ursprünglichen Schaltfläche und nativen Prüfungen absenden.
                $form.data('validationPassed', true);
                try { form.requestSubmit(submitter?.form === form && submitter.isConnected ? submitter : undefined); }
                finally { $form.removeData('validationPassed'); }
            }
        });

        return false;
    });
}
