// Verwarnungsvorlagen in den Einstellungen bearbeiten.
import { warningCategories, warningFields } from '../warning-format.mjs';
import { baseVariables } from './case-context.mjs';
import { showModernToast } from './dialogs.mjs';
import { pendingWarnings } from './warning-collection.mjs';

// set a given warning editable
export function setEditable(warning)
{
  var $row = $('#warningSettings tr').filter(function() { return $(this).data('warn')?.id === warning.id; }).first();
  $row.empty();
  var $fields = $('<td class="warning-editor">').appendTo($row);
  warningFields.forEach(function(field) {
    $('<label>').text(warningFieldLabels[field]).append($('<textarea>').attr('aria-label', warningFieldLabels[field]).val(warning[field])).appendTo($fields);
  });
  $('<td>').append($('<button type="button">').text('Übernehmen').on('click', function() {
    var updated = Object.assign({}, warning);
    $row.find('textarea').each(function(index) { updated[warningFields[index]] = $(this).val(); });
    Object.assign(warning, updated);
    pendingWarnings.delete(warning);
    baseVariables.settings.warnTextCollection.save();
    bindWarns();
    showModernToast('Vorlage gespeichert.');
  })).appendTo($row);
  $('<td>').append($('<button type="button">').text('Abbrechen').on('click', function() {
    if(pendingWarnings.has(warning)) warningCategories.forEach(key => {
      var list = baseVariables.settings.warnTextCollection[key], index = list.indexOf(warning);
      if(index >= 0) list.splice(index, 1);
    });
    bindWarns();
  })).appendTo($row);
}

const warningFieldLabels = { title: 'Anzeigename', group: 'Gruppe', description: 'Kurze Erklärung', summary: 'Benennung', text: 'Verwarnungsnachricht', comment: 'Meldekommentar / Sanktion', shortAction: 'Kurze Maßnahme' };

function bindWarnsToView(parentDiv, warnTexts)
{
  var $table = $('#' + parentDiv);
  var $header = $('<tr><th>Vorlage</th></tr>');
  $header.append('<th></th><th></th>');
  var $add = $table.find('tr:first a').detach();
  $header.children().last().append($add);
  $table.empty().append($header);
  warnTexts.forEach(function(warning) {
    var $row = $('<tr>').data('warn', warning).appendTo($table);
    var $cell = $('<td>').appendTo($row);
    $('<b>').text(warning.title).appendTo($cell);
    $('<p>').text(warning.group + ' · ' + warning.description).appendTo($cell);
    var $details = $('<details><summary>Texte anzeigen</summary></details>').appendTo($cell);
    ['summary', 'text', 'comment', 'shortAction'].forEach(function(field) {
      $('<b>').text(warningFieldLabels[field]).appendTo($details);
      $('<p>').css('white-space', 'pre-wrap').text(warning[field]).appendTo($details);
    });
    $('<td>').append($('<button type="button" title="Bearbeiten">').text('✏️').on('click', function() { setEditable(warning); })).appendTo($row);
    $('<td>').append($('<button type="button" title="Löschen">').text('❌').on('click', function() { removeWarning(warnTexts, warning); })).appendTo($row);
  });
}

// function to bind common warnings to settings view
export function bindCommonWarns()
{
  bindWarnsToView('commonWarnDiv', baseVariables.settings.warnTextCollection.commonWarns);
}

// function to bind profile content warnings to settings view
export function bindProfileContentWarns()
{
  bindWarnsToView('profileContentWarnDiv', baseVariables.settings.warnTextCollection.profileContentWarns);
}

// function to bind profile picture warnings to settings view
export function bindProfilePictureWarns()
{
  bindWarnsToView('profilePictureWarnDiv', baseVariables.settings.warnTextCollection.profilePictureWarns);
}

export function bindVerifyWarns()
{
  bindWarnsToView('verifyWarnDiv', baseVariables.settings.warnTextCollection.verifyWarns);
}

export function bindAetWarns()
{
  bindWarnsToView('aetWarnDiv', baseVariables.settings.warnTextCollection.aetWarns);
}

// function to bind warns
export function bindWarns()
{
  $('#aeCaseTemplate').val(baseVariables.settings.warnTextCollection.caseTemplate);
  bindCommonWarns();
  bindProfilePictureWarns();
  bindProfileContentWarns();
  bindVerifyWarns();
  bindAetWarns();
}

// function to remove a given warning from a given collection
function removeWarning(collection, warning)
{
  // remove the warning from the collection
  collection.splice(collection.indexOf(warning), 1);
  // refresh view table
  bindWarns();

  // save changed settings
  baseVariables.settings.warnTextCollection.save();
}
