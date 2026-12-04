// Wiedervorlage-Kalender an der Makroleiste.
import { baseVariables } from './case-context.mjs';
import { askForInput, showModernToast } from './dialogs.mjs';
import { ReminderReport } from './settings.mjs';

export function initReminderCalendar()
{
    $.datepicker.regional['de'] = {
        closeText: 'Schließen',
        prevText: '&#x3C;Zurück',
        nextText: 'Vor&#x3E;',
        currentText: 'Heute',
        monthNames: ['Januar','Februar','März','April','Mai','Juni',
          'Juli','August','September','Oktober','November','Dezember'],
        monthNamesShort: ['Jan','Feb','Mär','Apr','Mai','Jun',
          'Jul','Aug','Sep','Okt','Nov','Dez'],
        dayNames: ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'],
        dayNamesShort: ['So','Mo','Di','Mi','Do','Fr','Sa'],
        dayNamesMin: ['So','Mo','Di','Mi','Do','Fr','Sa'],
        weekHeader: 'KW',
        dateFormat: 'dd.mm.yy',
        firstDay: 1,
        isRTL: false,
        showMonthAfterYear: false,
        yearSuffix: ''
    };

    $.datepicker.setDefaults($.datepicker.regional['de']);

    var reportDat = baseVariables.settings.remindReports?.find(function(report) {
        return report.reportID === baseVariables.reportID;
    });

    if(reportDat !== undefined)
        $('#setReminder').css('display', 'none');

    var reminderSelectionPending = false;
    $('#setReminder').datepicker({
        minDate: 1,
        theme: 'dark',
        onSelect: function(dateText) {
            // Enter kann den jQuery-UI-Callback zweimal auslösen. Das
            // Datum aus dem Callback lesen, bevor der Buttontext zurückkehrt.
            if(reminderSelectionPending) return;
            var date = $.datepicker.parseDate('dd.mm.yy', dateText);
            $('#setReminder').val('Wiedervorlage');

            if(!baseVariables.settings.remindReports)
                baseVariables.settings.remindReports = new Array();

            var reportReminder = baseVariables.settings.remindReports.find(function(x) {
                return x.reportID === baseVariables.reportID;
            });

            if(reportReminder !== undefined)
                return;

            reminderSelectionPending = true;
            var addReminder = function(note) {
                baseVariables.settings.remindReports.push(
                    new ReminderReport(baseVariables.reportID, baseVariables.reportedUser,
                                       baseVariables.ReportDate, date, note ?? ''));

                baseVariables.settings.save();
                reminderSelectionPending = false;

                showModernToast('Meldung ' + baseVariables.reportID + ' wurde zur Wiedervorlage hinzugefügt.', 5000);
            };

            askForInput({
                title: 'Notiz zur Wiedervorlage (optional)',
                placeholder: 'z. B. Rückmeldung des Melders abwarten',
                onConfirm: addReminder,
                onCancel: function() { reminderSelectionPending = false; }
            });
        }
    }).datepicker('widget').wrap('<div class="datepicker-container"></div>');
}
