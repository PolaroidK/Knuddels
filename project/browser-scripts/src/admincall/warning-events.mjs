// Nachgeladene Bearbeitungsformulare anbinden.
import { registerAutomaticCaseFields } from './case-lookup.mjs';
import { addForwardingTopicSelect, updateAetForwardingTeamRequirement } from './forwarding.mjs';
import { bindWarningSubmission } from './warning-workflow.mjs';

// Native Formulare ergänzen; Kommentare entstehen ausschließlich nach Themenwahl.
export function initWarningWorkflow($root, refreshExtensions)
{
    if(!/ac_(view|edit)case\.pl/.test(window.location.pathname)) return;
    bindWarningSubmission();
    $('#content .warningTexts.dropdown-master').attr({ role: 'button', tabindex: 0, 'aria-expanded': 'false', 'aria-haspopup': 'true' });
    addForwardingTopicSelect();
    registerAutomaticCaseFields();
    if(!$(document).data('aeTemplateEventsBound')) {
        $(document).data('aeTemplateEventsBound', true);
        $(document).on('change', 'select', function() { updateAetForwardingTeamRequirement($(this).closest('form')); });
        $(document).on('click', '#showInputsLink a', function() {
            setTimeout(function() { refreshExtensions(); }, 0);
        });
        var root = document.querySelector('#content');
        if(root) {
            var refreshTimer;
            var observer = new MutationObserver(function(records) {
                if(!records.some(record => Array.from(record.addedNodes).some(node => node.nodeType === 1
                    && (node.matches('textarea[name="comment"], #judgementInputsDiv') || node.querySelector('textarea[name="comment"], #judgementInputsDiv'))))) return;
                clearTimeout(refreshTimer);
                refreshTimer = setTimeout(function() { refreshExtensions(); }, 0);
            });
            observer.observe(root, { childList: true, subtree: true });
            window.addEventListener('pagehide', function() { observer.disconnect(); clearTimeout(refreshTimer); });
            window.addEventListener('pageshow', function(event) { if(event.persisted) observer.observe(root, { childList: true, subtree: true }); });
        }
    }
}
