// Gruppierte Auswahl der Verwarnungsthemen.
import { baseVariables } from './case-context.mjs';
import { getWarningArea, isForwardingForm } from './case-form.mjs';
import { getWarningMenuTitle } from './warning-collection.mjs';
import { openWarningMenu, selectWarningTopic } from './warning-workflow.mjs';

function appendWarningDropdowns(warnings, dropdown, type)
{
    var previousGroup = null;
    (warnings ?? []).map(function(warning, index) { return { warning, index }; })
      .sort(function(a, b) { return a.warning.order - b.warning.order; })
      .forEach(function(entry) {
        var warning = entry.warning;
        if(warning.group !== previousGroup) appendWarningMenuHeading(dropdown, warning.group);
        previousGroup = warning.group;
        $('<a>').attr({ href: '#', 'data-warn-index': entry.index, 'data-warn-type': type,
          title: warning.description || warning.title }).addClass('copyWarn')
          .text(getWarningMenuTitle(warning)).appendTo(dropdown);
      });
}

function appendWarningMenuHeading(dropdown, label)
{
    $('<div class="warning-menu-heading">').text(label).appendTo(dropdown);
}

// AET-Fälle sind Verwarnungen: Sie stehen deshalb im selben Menü wie die
// übrigen Verwarntexte. Die originale Position wird beibehalten, damit
// der Klick den konfigurierten Eintrag zuverlässig wiederfindet.
function appendAetWarningChoices(dropdown, type)
{
    appendWarningDropdowns(baseVariables.settings.warnTextCollection.aetWarns, dropdown, type || 'AET');
}

export function appendWarningCommands()
{
    var categories = { commonTexts: ['commonWarns', 'Allgemein'], profileContents: ['profileContentWarns', 'Profilinhalt'],
        profilePictures: ['profilePictureWarns', 'Profilbilder'], verifyContents: ['verifyWarns', 'Verify'] };
    $(document).on('click', '#commonTexts, #profileContents, #profilePictures, #verifyContents', function(event) {
        if($(event.target).closest('.copyWarn').length) return;
        var $dropdown = $(this).find('.dropdown-content').empty();
        var entry = categories[this.id];
        // In jedem Verwarnungsmenü sind alle normalen und AE-Themen erreichbar.
        [entry, ...Object.values(categories).filter(item => item !== entry)].forEach(function(item) {
            appendWarningDropdowns(baseVariables.settings.warnTextCollection[item[0]], $dropdown, item[1]);
        });
        appendWarningMenuHeading($dropdown, 'AE-Themen');
        appendAetWarningChoices($dropdown, 'AET');
        openWarningMenu($(this), $dropdown);
    });
    $(document).on('click', '.copyWarn', function(event) {
        event.preventDefault(); event.stopPropagation();
        var type = $(this).attr('data-warn-type');
        var category = { Allgemein: 'commonWarns', Profilinhalt: 'profileContentWarns', Profilbilder: 'profilePictureWarns', Verify: 'verifyWarns', AET: 'aetWarns' }[type];
        var warning = baseVariables.settings.warnTextCollection[category]?.[$(this).attr('data-warn-index')];
        $(this).closest('.dropdown-content').hide();
        $(this).closest('.dropdown-master').attr('aria-expanded', 'false');
        var $area = getWarningArea($(this).closest('form'));
        if(warning && $area.length) selectWarningTopic(warning, $area, isForwardingForm($area.closest('form')), category);
    });
    $(document).on('keydown', '.warningTexts.dropdown-master', function(event) {
        if($(event.target).is('a')) return;
        if(['Enter', ' ', 'ArrowDown'].includes(event.key)) {
            event.preventDefault(); $(this).trigger('click');
            $(this).find('.copyWarn').first().trigger('focus');
        }
    });
    $(document).on('keydown', '.dropdown-content:has(.copyWarn)', function(event) {
        var $items = $(this).find('.copyWarn'), index = $items.index(document.activeElement);
        if(event.key === 'Escape') {
            event.preventDefault(); $(this).hide().closest('.dropdown-master').attr('aria-expanded', 'false').trigger('focus');
        } else if(event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); $items.eq((index + (event.key === 'ArrowDown' ? 1 : -1) + $items.length) % $items.length).trigger('focus');
        }
    });
}
