// AE-Thema und Teampflicht bei Weiterleitungen.
import { baseVariables, isAetReportType } from './case-context.mjs';
import { isForwardingForm } from './case-form.mjs';
import { selectWarningTopic } from './warning-workflow.mjs';

export function addForwardingTopicSelect()
{
    $('#content textarea[name="comment"]').each(function() {
        var $area = $(this), $form = $area.closest('form');
        if(!isForwardingForm($form) || $area.closest('.modal').length || $form.find('.ae-topic-select').length) return;
        var $label = $('<label class="ae-forward-topic">').text('AE-Thema ');
        var $select = $('<select class="ae-topic-select" aria-label="AE-Thema">').append($('<option value="">').text('Bitte auswählen')).appendTo($label);
        var group;
        baseVariables.settings.warnTextCollection.aetWarns.slice().sort((a, b) => a.order - b.order).forEach(function(warning) {
            if(!group || group.attr('label') !== warning.group) group = $('<optgroup>').attr('label', warning.group).appendTo($select);
            $('<option>').val(warning.id).text(warning.title).attr('title', warning.description).appendTo(group);
        });
        $label.insertBefore($area);
        $select.on('change', function() {
            var warning = baseVariables.settings.warnTextCollection.aetWarns.find(entry => entry.id === this.value);
            if(warning) selectWarningTopic(warning, $area, true, 'aetWarns');
        });
        updateAetForwardingTeamRequirement($form);
    });
}

export function updateAetForwardingTeamRequirement($form)
{
    if(!isAetReportType(baseVariables.reportType))
        return;

    var $forwardButton = $form.find('input[type="submit"], button').filter(function() {
        return /weiterleit/i.test($(this).is('input') ? $(this).val() : $(this).text());
    });
    if(!$forwardButton.length)
        return;

    var $teamSelect = $form.find('select').filter(function() {
        var name = $(this).attr('name') || '';
        var nearbyText = $(this).closest('tr, div, p').text() || '';
        return /team/i.test(name) || /Weiterleiten an Teams/i.test(nearbyText);
    }).first();
    if(!$teamSelect.length)
        return;

    var selected = $teamSelect.find('option:selected');
    var hasTeam = !!selected.val() && selected.val() !== '0'
               && !/keine\s+weiterleitung/i.test(selected.text());
    $forwardButton.prop('disabled', !hasTeam)
        .attr('title', hasTeam ? '' : 'Bitte zuerst ein Team für die Weiterleitung auswählen.')
        .toggleClass('aet-forwarding-team-required', !hasTeam);
}
