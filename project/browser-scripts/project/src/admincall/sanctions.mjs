// Ausgewählte Maßnahmen lesen und benennen.

export function getSelectedSanctionInputs($form)
{
    return $form.find('input[type="checkbox"]:checked').filter(function() {
        return /^sanction_/.test($(this).attr('id') || '')
            || /^sanction_/.test($(this).attr('name') || '');
    });
}

function isPreservationOfEvidenceSanction($input)
{
    return $input.attr('id') === 'sanction_preservationofevidence'
        || $input.attr('name') === 'sanction_preservationofevidence';
}

export function getSelectedSanctionLabels($form)
{
    var adminCommentLabels = {
        sanction_channellock: 'Channellock',
        sanction_fmute: '/fmute',
        sanction_cmute: '/cmute',
        sanction_mute: '/mute',
        sanction_reprimand: 'VW & Aufklärung',
        sanction_profilecontentdelete: 'Entfernung Profilinhalt'
    };

    return getSelectedSanctionInputs($form).filter(function() {
        // BWS ermöglicht einen AE-Comment, gehört aber nicht in dessen Text.
        return !isPreservationOfEvidenceSanction($(this));
    }).map(function() {
        var id = $(this).attr('id');
        var key = adminCommentLabels[id] ? id : $(this).attr('name');
        if(adminCommentLabels[key])
            return adminCommentLabels[key];
        return $('label[for="' + id + '"]').text().replace(/\s*\(.*?\)\s*$/, '').trim();
    }).get().filter(Boolean);
}

export function isOtherReportSanctionSelected($form)
{
    return $form.find('input[type="checkbox"]:checked').filter(function() {
        var id = $(this).attr('id');
        var label = $('label[for="' + id + '"]').text();
        return id === 'sanction_alreadydone' || /Maßnahmen?\s+durch\s+andere\s+Meldung/i.test(label);
    }).length > 0;
}
