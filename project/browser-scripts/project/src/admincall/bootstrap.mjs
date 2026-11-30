// Seitenstart und Zusammenspiel der Funktionsbereiche.
import { baseVariables, getDraftReportID } from './case-context.mjs';
import { addNickQuickLinks, addSafeCaseReloadButton, highlightContactFilter } from './case-header.mjs';
import { copyToClipboard, restoreClipboardToast } from './clipboard.mjs';
import { showModernToast } from './dialogs.mjs';
import { addCommentAutosave } from './drafts.mjs';
import { addForwardingTopicSelect } from './forwarding.mjs';
import { modifyLayout, modifyNavigation } from './layout.mjs';
import { jumpToMarkedLine, refreshAllMarkMaps, showMarkedLine } from './log-marks.mjs';
import { appendCaseToolbar } from './case-toolbar.mjs';
import { addOverlay, autoRefresh } from './overview.mjs';
import { addReportNames } from './overview-details.mjs';
import { initParallelCases } from './parallel-cases.mjs';
import { parallelState } from './parallel-state.mjs';
import { clearParallelMark, renderParallelCases } from './parallel-view.mjs';
import { modifyLog } from './report-log.mjs';
import { initReportQuotes } from './report-quotes.mjs';
import { initSanctionTools } from './sanction-filter.mjs';
import { applySettings } from './settings-apply.mjs';
import { addConfigshow } from './settings-view.mjs';
import { setReportQuota } from './statistics.mjs';
import { addSubmitValidation } from './submit-validation.mjs';
import { initWarningWorkflow } from './warning-events.mjs';

// bootstrap reporting system changes
export function bootStrap()
{
  $.ajaxSetup ({
       // Disable caching of AJAX responses
       cache: false
   });

  // append script name and script version to copyright footer
   $('#footer').html($('#footer').html() + " - <a href='#' id='changelog'>" + GM_info.script.name + ' ' + GM_info.script.version + '</a>');

   // add report details to overview (reporter, reported user and Channels)
   addReportNames();

   // activate autorefresh ov overview
   autoRefresh();
   // add report overlay for overviews
   addOverlay(initExtensions);
   // add config view
   addConfigshow();
   // modify navigation
   modifyNavigation();
   // modify main page layout
   modifyLayout();



   // modify log (report content)
   modifyLog();

                 // set settings to settings dialog
   applySettings();


   // set report quota to report statistics
   setReportQuota();

  initExtensions();
  restoreClipboardToast();


   // check if there are remind reports for today or for previous days
   var openReminders = baseVariables.settings.remindReports?.filter(remindReport => {
     const today = new Date();
     today.setHours(0, 0, 0, 0);

     return new Date(remindReport.remindDate) <= today;
   });

   if(openReminders?.length == 1)
     showModernToast("<br>Es liegt eine Meldung zur Wiedervorlage vor!<br><br><center><a href='" + baseVariables.BaseUri + "/ac/ac_overview.pl?domain=knuddels.de&state=3'>Zu den Wiedervorlagen</a></center>", 5000);
   else if(openReminders?.length > 1)
     showModernToast("<br>Es liegen " + openReminders.length + " Meldungen zur Wiedervorlage vor!<br><br><center><a href='" + baseVariables.BaseUri + "/ac/ac_overview.pl?domain=knuddels.de&state=3'>Zu den Wiedervorlagen</a></center>", 5000);
}

// verhindert doppelte Registrierung der delegierten Handler
var documentHandlersBound = false;

// readOnly = true  ->  nur Anzeige-Features (für das Meldungs-Overlay)
function initExtensions($root, readOnly)
{
    $root = $root ?? $('#main');
    var features = [highlightContactFilter, addNickQuickLinks];

    if(!readOnly)
        features = features.concat([appendCaseToolbar, initSanctionTools, addCommentAutosave, initWarningWorkflow, addForwardingTopicSelect,
                                    addSubmitValidation, addSafeCaseReloadButton, initParallelCases, initReportQuotes]);

    features.forEach(function(feature) {
        try { feature($root, initExtensions); }
        catch(error) { console.log('Extended Admincall – ' + feature.name + ':', error); }
    });

    bindDocumentHandlers();
}

// einmalig registrierte Handler
function bindDocumentHandlers()
{
    if(documentHandlersBound)
        return;

    documentHandlersBound = true;

    // Entwurf verwerfen
    $(document).on('click', '.draftDiscard', function() {
        var $hint = $(this).closest('.draftHint');
        var $area = $hint.prev('textarea');

        clearTimeout($area.data('commentDraftTimer'));
        $area.removeData('commentDraftTimer');
        $area.val('');
        localStorage.removeItem('acDraft_' + getDraftReportID() + '_' + ($area.attr('id') || 'comment'));
        if($area.data('commentDraftKey')) localStorage.removeItem($area.data('commentDraftKey'));
        // Danach lässt sich dasselbe Thema wieder neu auswählen.
        $area.removeData('warningCase').removeData('caseAnalysisFields');
        $area.prev('.warning-case-fields').remove();
        $hint.remove();

        return false;
    });

    // Nick kopieren
    $(document).on('click', '.copyNick', function() {
        copyToClipboard($(this).attr('data-nick'), 'Nick wurde in die Zwischenablage kopiert.');

        return false;
    });

    // Hinweisfeld ein-/ausklappen
    $(document).on('click', '.parallelToggle', function() {
        parallelState.collapsed = $('#parallelCases').toggleClass('collapsed').hasClass('collapsed');

        $(this).text(parallelState.collapsed ? '+' : '–');

        return false;
    });

    // angesehene Meldung verliert ihre Markierung
    $(document).on('click', '#parallelCases .parallelList a', function() {
        clearParallelMark($(this).closest('li').attr('data-id'));
    });

    $(document).on('click', '.parallelAck', function() {
        parallelState.marks = {};

        parallelState.lastCases.forEach(function(entry) { entry.mark = null; });

        renderParallelCases(parallelState.lastCases);

        return false;
    });

  $(document).on('click', '.markPrev', function() {
        jumpToMarkedLine($(this).closest('.markNav').attr('data-log'), -1);
        return false;
    });

    $(document).on('click', '.markNext', function() {
        jumpToMarkedLine($(this).closest('.markNav').attr('data-log'), 1);
        return false;
    });

  $(document).on('click', '.markMapEntry', function() {
        showMarkedLine($(this).attr('data-log'), Number($(this).attr('data-index')));
    });

  $(document).on('click', 'a[onclick*="borderize"]', function() {
        refreshAllMarkMaps(100);
    });

}
