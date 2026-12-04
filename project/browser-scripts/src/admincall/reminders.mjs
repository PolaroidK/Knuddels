// Wiedervorlagen anzeigen und bearbeiten.
import { baseVariables } from './case-context.mjs';
import { showModernToast } from './dialogs.mjs';

export function showRemindReports()
{
        $('#content').find('form[name="filterform"]').remove();
       $('h3:contains("offene Meldungen")').text("Meldungen zur Wiedervorlage");

       $('table:first').empty();

       if ($("table thead").length === 0) {
            $("table").prepend("<thead><tr></tr></thead>");
       }

       if ($("table tbody").length === 0) {
            $("table").prepend("<tbody><tr></tr></tbody>");
        }

       // append columns
       $("table thead tr").append("<th style='width: 20%;'>Meldenummer</th>");
       $("table thead tr").append("<th style='min-width: 160px;'>Gemeldete(r)</th>");
       $("table thead tr").append("<th style='width: 15%;'>Wiedervorlage</th>");
       $("table thead tr").append("<th style='min-width: 200px;'>Notiz</th>");
       $("table thead tr").append("<th>Aktion</th>");

       var remindReports = baseVariables.settings.remindReports?.sort((a, b) => new Date(a.remindDate) - new Date(b.remindDate));

       remindReports?.forEach((remindReport) => {
         var dateObj = new Date(remindReport.remindDate);
         var caseID = remindReport.reportID.replace('*', '').replaceAll('.', '');
         var link = '<a class="blind" target="_blank" href="' + baseVariables.BaseUri + '/ac/ac_viewcase.pl?domain=knuddels.de&id=' + caseID + '">' + remindReport.reportID + '</a>';

         var $row = $("<tr>").attr('data-report', remindReport.reportID);

         $row.append("<td><center>" + link + "</center></td>");
         $row.append($("<td>").text(remindReport.reportedUser));
         $row.append("<td style='text-align: center'>" + dateObj.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + "</td>");
         $row.append($("<td>").append($("<input type='text' class='remindNote' style='width: 98%'>").val(remindReport.note ?? '')));
         $row.append("<td><center><input type='button' class='modern-button removeRemind' value='Entfernen' /></center></td>");

         $("table tbody").append($row);
       });
}

export function bindReminderHandlers() {
  $(document).on("change", ".remindNote", function() {
    var reportID = $(this).closest('tr').attr('data-report');
    var report = baseVariables.settings.remindReports?.find(entry => entry.reportID === reportID);

    if(!report)
      return;

    report.note = $(this).val().trim();
    baseVariables.settings.save();

    showModernToast("Notiz gespeichert.", 3000);
  });
  $(document).on("click", ".removeRemind", function() {
    var $row = $(this).closest('tr');
    var reportID = $row.attr('data-report');
    var report = baseVariables.settings.remindReports?.find(entry => entry.reportID === reportID);

    if(!report)
      return;

    baseVariables.settings.remindReports.splice(baseVariables.settings.remindReports.indexOf(report), 1);
    baseVariables.settings.save();

    $row.remove();

    showModernToast("Meldung " + reportID + " wurde aus der Wiedervorlage entfernt.");
  });
}
