// Kommentarentwürfe sichern und wiederherstellen.
import { getCommentBody, isAetCommentTemplate, isAetTemplateSkeleton } from './aet-comment.mjs';
import { getDraftReportID } from './case-context.mjs';
import { isForwardingForm } from './case-form.mjs';

// entfernt Entwürfe, die älter als 14 Tage sind
function cleanupCommentDrafts()
{
    var maxAge = 14 * 24 * 60 * 60 * 1000;

    Object.keys(localStorage).forEach(function(key) {
        if(!key.startsWith('acDraft_'))
            return;

        try
        {
            var draft = JSON.parse(localStorage.getItem(key));

            if(!draft || (Date.now() - draft.saved) > maxAge)
                localStorage.removeItem(key);
        }
        catch
        {
            localStorage.removeItem(key);
        }
    });
}

export function clearCommentDrafts()
{
    $('#content textarea[name="comment"]').each(function() {
        clearTimeout($(this).data('commentDraftTimer'));
        $(this).removeData('commentDraftTimer');
    });
    var reportID = getDraftReportID();

    if(!reportID)
        return;

    Object.keys(localStorage).forEach(function(key) {
        if(key.startsWith('acDraft_' + reportID + '_'))
            localStorage.removeItem(key);
    });
}

// sichert Kommentareingaben laufend und stellt sie wieder her
export function addCommentAutosave()
{
    var reportID = getDraftReportID();

    if(!reportID)
        return;

    cleanupCommentDrafts();

    $('#content textarea[name="comment"]').each(function() {
        var $area = $(this);

        if($area.data('autosaveBound'))
            return;

        $area.data('autosaveBound', true);

        var key = 'acDraft_' + reportID + '_' + ($area.attr('id') || 'comment');
        var draft = null;
        var forwarding = isForwardingForm($area.closest('form'));

        // Weiterleitungen haben einen eigenen Entwurf; ältere gemeinsame
        // Entwürfe werden dort nur als AET-Vorlage wiederhergestellt.
        var legacyKey = key;
        if(forwarding) key += '_weiterleitung';
        var ownForwardDraft = forwarding && localStorage.getItem(key) !== null;
        try { draft = JSON.parse(localStorage.getItem(ownForwardDraft ? key : legacyKey)); } catch { draft = null; }
        // Eine frühere Version konnte die reine AET-Platzhaltervorlage
        // als Entwurf ablegen. Solche Altlasten niemals wieder anzeigen.
        if(draft?.text && isAetTemplateSkeleton(draft.text))
        {
            localStorage.removeItem(ownForwardDraft ? key : legacyKey);
            draft = null;
        }

        if(draft?.text && !$area.val().trim()
           && (ownForwardDraft || (!forwarding || isAetCommentTemplate(draft.text))))
        {
            $area.val(draft.text);
            $area.after('<div class="draftHint">💾 Entwurf von '
                      + new Date(draft.saved).toLocaleString('de-DE')
                      + ' wiederhergestellt – <a href="#" class="draftDiscard">verwerfen</a></div>');
        }

        var saveDraft = function() {
            clearTimeout($area.data('commentDraftTimer'));
            $area.removeData('commentDraftTimer');
            var text = $area.val();
            if(getCommentBody(text).trim() && !isAetTemplateSkeleton(text))
                localStorage.setItem(key, JSON.stringify({ text: text, saved: Date.now() }));
            else
                localStorage.removeItem(key);
        };
        $area.data('saveCommentDraft', saveDraft).data('commentDraftKey', key);
        $area.on('input', function() {
            clearTimeout($area.data('commentDraftTimer'));
            $area.data('commentDraftTimer', setTimeout(saveDraft, 500));
        });

        // Eine Weiterleitung kann serverseitig noch an einer fehlenden
        // Team- oder Nickauswahl scheitern. Den ausgefüllten AET-Entwurf
        // dann erhalten, damit er beim erneuten Öffnen wieder erscheint.
        $area.closest('form').on('submit', function(event) {
            var label = isForwardingForm($(this));
            if(label)
                saveDraft();
            // Auch eine reine Typänderung behält den Entwurf.
            else if($('#typechange').length && $('#typechange')[0].selectedIndex !== 0)
                saveDraft();
            if(label || ($('#typechange').length && $('#typechange')[0].selectedIndex !== 0))
                return;
            saveDraft();
            // Spätere Prüfungen und Rückfragen können das Absenden noch verhindern.
            setTimeout(function() {
                if(!event.isDefaultPrevented() && !event.originalEvent?.defaultPrevented)
                    clearCommentDrafts();
            }, 0);
        });
    });
}
