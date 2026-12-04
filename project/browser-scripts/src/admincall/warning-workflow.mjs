// Verwarnungsthema anwenden und fertiges Makro übernehmen.
import { macroLimits, buildWarningMacro } from '../warning-format.mjs';
import { buildAetCommentTemplate, getAetCommentSection, getAetSanctionText, getCommentBody, isAetCommentTemplate, replaceAetCommentSanction, replaceAetCommentSection } from './aet-comment.mjs';
import { applyWildcards, baseVariables, getCurrentReportLink } from './case-context.mjs';
import { getWarningArea, isForwardingForm } from './case-form.mjs';
import { getCaseLookupContext, getReportedAEHistory, loadReportedEmsControl, registerAutomaticCaseFields } from './case-lookup.mjs';
import { copyToClipboard } from './clipboard.mjs';
import { focusFirstPlaceholder } from './comment-placeholders.mjs';
import { askForConfirm, showModernToast } from './dialogs.mjs';
import { getSelectedSanctionInputs, getSelectedSanctionLabels, isOtherReportSanctionSelected } from './sanctions.mjs';
import { fixUrlUnderscores, getJudgementProblems } from './submit-validation.mjs';

export function openWarningMenu($trigger, $menu)
{
    $('.dropdown-content').not($menu).hide();
    $trigger.attr({ role: 'button', tabindex: 0, 'aria-expanded': 'true', 'aria-haspopup': 'true' });
    $menu.show().css({ position: 'fixed', left: 0, top: 0 });
    var rect = $trigger[0].getBoundingClientRect();
    var width = Math.min(340, window.innerWidth - 24);
    var top = Math.min(Math.max(12, rect.bottom + 3), Math.max(12, window.innerHeight - 180));
    $menu.css({ width, maxWidth: width, left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)), top,
        maxHeight: Math.min(520, window.innerHeight - top - 12) });
}

export function selectWarningTopic(warning, $area, forwarding, category)
{
    var old = $area.data('warningCase'), context = getCaseLookupContext().key;
    if(old?.id === warning.id && old.forwarding === forwarding && old.context === context) return;
    var original = $area.val() || '';
    var apply = function() {
        if($area.val() !== original || getCaseLookupContext().key !== context) {
            showModernToast('Die Eingaben haben sich geändert. Bitte das Thema erneut auswählen.'); return;
        }
        var comment = warning.kind === 'ae' ? buildAetCommentTemplate(getReportedAEHistory()) : applyWildcards(warning.comment);
        var generated = comment;
        if(warning.kind === 'ae') {
            comment = replaceAetCommentSection(comment, 'Zusammenfassung / Benennung', 'Sanktion', applyWildcards(warning.summary));
            comment = replaceAetCommentSanction(comment, forwarding ? '' : applyWildcards(warning.comment));
            generated = comment;
            // Innerhalb der AE-Struktur nur unveränderte automatische Abschnitte ersetzen.
            if(isAetCommentTemplate(original)) {
                comment = original;
                if(old && getAetCommentSection(original, 'Zusammenfassung / Benennung', 'Sanktion') === getAetCommentSection(old.generated, 'Zusammenfassung / Benennung', 'Sanktion'))
                    comment = replaceAetCommentSection(comment, 'Zusammenfassung / Benennung', 'Sanktion', applyWildcards(warning.summary));
                if(old && getAetSanctionText(original) === getAetSanctionText(old.generated))
                    comment = replaceAetCommentSanction(comment, forwarding ? '' : applyWildcards(warning.comment));
            }
        }
        var state = { id: warning.id, warning, forwarding, category, context, generated, shortOverride: null, autoSanctions: [] };
        $area.data('warningCase', state).removeData('caseAnalysisFields').val(comment).trigger('input');
        renderWarningFields($area, state);
        if(!forwarding) {
            var $form = $area.closest('form');
            (old?.autoSanctions || []).forEach(function(entry) {
                if(!entry.touched && entry.input.isConnected && entry.input.checked) entry.input.checked = false;
            });
            $form.find('select[name="judgement"], select[name^="judgeaccusernick"], select[name^="judgeculpritnick"]').val('1');
            $form.find('#sanction_reprimand, [name="sanction_reprimand"]').prop('checked', true);
            var extraSanction = category === 'profileContentWarns' ? '#sanction_profilecontentdelete' : category === 'profilePictureWarns' ? '#sanction_photomove' : null;
            if(extraSanction) $form.find(extraSanction).each(function() {
                if(!this.checked) { state.autoSanctions.push({ input: this, touched: false }); this.checked = true; }
            });
            if(!$area.data('warningSanctionsBound')) {
                $area.data('warningSanctionsBound', true);
                $form.on('change.warningSanctions', 'input[type="checkbox"]', function() {
                    var changed = this;
                    $area.data('warningCase')?.autoSanctions.forEach(function(entry) { if(entry.input === changed) entry.touched = true; });
                });
            }
        }
        if(warning.kind === 'ae') { registerAutomaticCaseFields(); loadReportedEmsControl(); }
        bindWarningSubmission();
        focusFirstPlaceholder();
    };
    var compatible = warning.kind === 'ae' && isAetCommentTemplate(original);
    var $previousFields = $area.prev('.warning-case-fields');
    var changedFields = old && !old.forwarding && ($previousFields.find('.warning-message').val() !== applyWildcards(old.warning.text)
        || (old.warning.kind !== 'ae' && $previousFields.find('.warning-summary').val() !== applyWildcards(old.warning.summary)));
    if(changedFields || (getCommentBody(original).trim() && !compatible && original !== old?.generated)) {
        askForConfirm({ title: 'Bearbeitete Themenfelder ersetzen?',
            items: ['Die Auswahl „' + warning.title + '“ ersetzt die bearbeiteten Themenfelder. Eigene AE-Kommentarabschnitte bleiben erhalten; ein unvereinbarer Kommentar wird ersetzt. Mit Abbrechen bleibt alles erhalten.'],
            confirmLabel: 'Kommentar ersetzen', onConfirm: apply });
    } else apply();
}

function renderWarningFields($area, state)
{
    $area.prev('.warning-case-fields').remove();
    var $fields = $('<div class="warning-case-fields">').insertBefore($area);
    if(state.forwarding) return;
    if(state.warning.kind !== 'ae')
        $('<label>').text('Benennung ').append($('<input type="text" class="warning-summary">').val(applyWildcards(state.warning.summary))).appendTo($fields);
    var $details = $('<details>').append($('<summary>').text('Verwarnungsnachricht bearbeiten')).appendTo($fields);
    $('<label>').text('Nachricht ').append($('<textarea class="warning-message">').attr('aria-label', 'Verwarnungsnachricht für diesen Fall')
        .val(applyWildcards(state.warning.text))).appendTo($details);
}

function getWarningSubmission($area)
{
    var state = $area.data('warningCase'), $form = $area.closest('form');
    if(!state || state.forwarding || isForwardingForm($form)) return null;
    if(state.context !== getCaseLookupContext().key) throw new Error('Die Meldung hat gewechselt. Bitte das Thema für den aktuellen Fall auswählen.');
    if(isOtherReportSanctionSelected($form)) throw new Error('Die Maßnahme erfolgt durch eine andere Meldung. Bitte die Verwarnungsauswahl prüfen.');
    if(!$form.find('#sanction_reprimand:checked, [name="sanction_reprimand"]:checked').length)
        throw new Error('Für das Verwarnungsmakro muss die Maßnahme „Verwarnung“ ausgewählt sein.');
    var ae = state.warning.kind === 'ae', $fields = $area.prev('.warning-case-fields');
    var reason = ae ? getAetCommentSection($area.val(), 'Zusammenfassung / Benennung', 'Sanktion') : $fields.find('.warning-summary').val();
    if(!reason?.trim()) throw new Error('Bitte die Benennung ergänzen.');
    var prefix = '';
    if(ae) {
        var annual = getAetCommentSection($area.val(), 'AE-Verstoßnummer', 'EMS-Kontrolle').split(/\r?\n/)[0].trim().match(/^(\d+)\.\s*in\s+(\d{4})$/);
        if(!annual || Number(annual[1]) < 1) throw new Error('Bitte die Jahresnummer im Abschnitt „AE-Verstoßnummer“ prüfen, zum Beispiel 4. in 2026.');
        prefix = annual[1] + '. AE-Verstoß in ' + annual[2] + ' - ';
    }
    var actions = getSelectedSanctionLabels($form).filter(label => label !== 'VW & Aufklärung' && label !== 'Entfernung Profilinhalt');
    var contentSelected = $form.find('#sanction_profilecontentdelete:checked, [name="sanction_profilecontentdelete"]:checked').length;
    var action = state.warning.shortAction;
    if(state.category === 'profileContentWarns' && !contentSelected) action = 'VW';
    if(contentSelected && state.category !== 'profileContentWarns') actions.push('Entfernung Profilinhalt');
    var comment = prefix + reason.trim().replace(/\r?\n/g, ' ') + ' - ' + [action, ...actions].filter(Boolean).join(' - ')
        + ' - MS: ' + getCurrentReportLink(baseVariables.reportID);
    if(!getCurrentReportLink(baseVariables.reportID)) throw new Error('Die Meldenummer fehlt.');
    // Eine Korrektur gilt nur, solange der vorgeschlagene Comment gleich bleibt.
    if(state.shortOverride !== null && state.overrideFor !== undefined && state.overrideFor !== comment) state.shortOverride = null;
    state.generatedComment = comment;
    if(state.shortOverride !== null) comment = state.shortOverride;
    state.lastComment = comment;
    var message = $fields.find('.warning-message').val();
    return { command: buildWarningMacro({ nick: baseVariables.reportedUser, comment, message }), comment, reason,
        fingerprint: JSON.stringify([$area.val(), reason, message, comment, state.id, state.context, getSelectedSanctionInputs($form).map(function() { return this.id || this.name; }).get()]) };
}

function showWarningCorrection($area, error)
{
    var state = $area.data('warningCase'), $fields = $area.prev('.warning-case-fields');
    var $box = $fields.find('.warning-correction');
    if(!$box.length) {
        $box = $('<div class="warning-correction" role="alert">').appendTo($fields);
        $('<p>').appendTo($box);
        $('<label>').text('Kurzcomment korrigieren ').append($('<input type="text" class="warning-short-comment">')).appendTo($box);
        $('<small class="warning-character-count">').appendTo($box);
        $box.find('input').on('input', function() {
            state.shortOverride = $(this).val();
            state.overrideFor = state.generatedComment;
            $box.find('small').text(Array.from(state.shortOverride).length + ' / ' + macroLimits.maxComment + ' Zeichen; mindestens ' + macroLimits.minComment + '.');
        });
    }
    $box.find('p').text(error.message + ' Danach erneut „Eingaben übernehmen“ wählen.');
    // Nur ein tatsächlich ungültiger Kurzcomment bekommt ein Korrekturfeld.
    var isCommentError = /Kurzcomment|einer Zeile/.test(error.message);
    $box.find('label, small').toggle(isCommentError);
    if(isCommentError) {
        // Der vorgeschlagene Wert wird ohne Kürzung sichtbar gemacht, aber
        // erst durch eine eigene Eingabe zur festen Korrektur.
        var proposal = state.shortOverride ?? state.lastComment ?? '';
        $box.find('input').val(proposal).trigger('focus');
        $box.find('small').text(Array.from(proposal).length + ' / ' + macroLimits.maxComment + ' Zeichen; mindestens ' + macroLimits.minComment + '.');
    } else if(/Nachricht/.test(error.message)) {
        $fields.find('details').prop('open', true);
        $fields.find('.warning-message').trigger('focus');
    } else $area.trigger('focus');
}

export function bindWarningSubmission()
{
    if($(document).data('warningSubmissionBound')) return;
    $(document).data('warningSubmissionBound', true);
    var replaying = false;
    var handle = function(event) {
        if(!event.target.closest('#content') || event.target.closest('.modal')) return;
        var button = event.type === 'click' ? event.target.closest('input, button') : event.submitter;
        if(event.type === 'click' && (!button || !/eingaben\s+übernehmen/i.test(button.value || button.textContent || ''))) return;
        if(event.type === 'submit' && button && !/eingaben\s+übernehmen/i.test(button.value || button.textContent || '')) return;
        var form = event.type === 'submit' ? event.target : button.form || button.closest('form');
        var $area = getWarningArea($(form));
        var state = $area.data('warningCase');
        if(!state || state.forwarding || isForwardingForm($area.closest('form')) || replaying) return;
        if($('#typechange').length && $('#typechange')[0].selectedIndex !== 0) return;
        event.preventDefault(); event.stopImmediatePropagation();
        if(state.pending || state.confirming) return;
        if(form?.checkValidity && !form.checkValidity()) { form.reportValidity(); return; }
        var run = async function() {
            state.confirming = false;
            if(state.pending || $area.data('warningCase') !== state) return;
            var submission;
            try { submission = getWarningSubmission($area); }
            catch(error) { showWarningCorrection($area, error); return; }
            if(state.completedFingerprint === submission.fingerprint) return;
            state.pending = true;
            var copied = await copyToClipboard(submission.command, 'Macro Warn ' + submission.reason + ' übernommen', { compact: true, restoreAfterNavigation: true });
            state.pending = false;
            if(!copied) return;
            if(!$area[0].isConnected || (form && !form.isConnected) || (button && !button.isConnected)) return;
            try {
                if($area.data('warningCase') !== state || getWarningSubmission($area).fingerprint !== submission.fingerprint) {
                    showModernToast('Die Eingaben wurden während des Kopierens geändert. Bitte erneut „Eingaben übernehmen“ wählen.'); return;
                }
            } catch(error) { showWarningCorrection($area, error); return; }
            var rejected = false;
            var observeSubmit = function(submitEvent) { rejected = submitEvent.defaultPrevented; };
            window.addEventListener('submit', observeSubmit);
            replaying = true;
            state.completedFingerprint = submission.fingerprint;
            var $validationForm = $('#hideifclosed form').first();
            $validationForm.data('validationPassed', true);
            try {
                if(button) button.click();
                else if(form?.requestSubmit) form.requestSubmit();
            } finally {
                replaying = false; $validationForm.removeData('validationPassed');
                window.removeEventListener('submit', observeSubmit);
                // Weist die Seite das Absenden ab, darf es nach kurzer
                // Doppelklicksperre erneut versucht werden.
                if(rejected) setTimeout(function() {
                    if(state.completedFingerprint === submission.fingerprint) state.completedFingerprint = null;
                }, 1500);
            }
        };
        state.confirming = true;
        validateWarningBeforeCopy(run, function() { state.confirming = false; });
    };
    document.addEventListener('click', handle, true);
    document.addEventListener('submit', handle, true);
}

function validateWarningBeforeCopy(ready, cancelled)
{
    fixUrlUnderscores($('#hideifclosed textarea[name="comment"]'));
    var problems = getJudgementProblems();
    if(problems.length) askForConfirm({ title: 'Vor dem Absenden bitte prüfen', items: problems, confirmLabel: 'Trotzdem übernehmen', onConfirm: ready, onCancel: cancelled });
    else ready();
}
