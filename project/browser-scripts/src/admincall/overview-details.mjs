// Gemeldete, Melder und Channel in der Übersicht ergänzen.
import { baseVariables } from './case-context.mjs';
import { escapeTemplateHtml } from './dialogs.mjs';
import { showRemindReports } from './reminders.mjs';
import { setReportingColor } from './theme.mjs';

function ensureReportInfoHeader()
{
    var $head = $('#content table tr').first();

    if(!$head.length || $head.find('.reportInfoHeader').length)
        return;

    $head.find('th, td').eq(2).after('<th class="reportInfoHeader">Accountnamen<br>Channel</td>');
}

// function to add reporter, reported user and channel to overview
export function addReportNames()
{
  var state = new URL(window.location).searchParams.get('state');

  // only do if page is overview
   if (/ac_overview.pl/.test(window.location.href)) {

     if(baseVariables.settings.showDetailsInOverview == "ja")
     {
       ensureReportInfoHeader();
        if(state != "3")
        {
          $('table tbody tr').each(function() {
              const row = $(this);
              const reportLink = row.find('a.blind').attr('href');
              if (reportLink)
              {
                  const infoCell = $('<td class="Q infoRow">').appendTo(row);

                  var caseID = (reportLink.match(/id=(\d+)/) ?? [])[1];
                  var fingerprint = getRowFingerprint(row);
                  var cached = reportDetailCache[caseID];

                  if(cached && cached.fingerprint === fingerprint
                     && (Date.now() - cached.fetched) < REPORT_DETAIL_TTL)
                  {
                      renderReportInfo(infoCell, cached.data);
                      return;
                  }

                  GM_xmlhttpRequest({
                      method: 'GET',
                      url: reportLink,
                      onload: function(res) {
                        // Verspätete Antworten gehören nur zur eigenen, noch sichtbaren Zeile.
                        if(!infoCell[0].isConnected) return;
                        if(res.status !== 200 || /type=["']?password/i.test(res.responseText || '')) {
                            infoCell.text('Abruf fehlgeschlagen');
                            return;
                        }
                        const headerRow = $('table tr').first();
                          if (headerRow.length && !headerRow.find('th:contains("Accountnamen")').length) {
                              headerRow.append('<th class="Q reportInfo">Accountnamen<br>Channel</th>');
                          }

                          var remoteObject = $($.parseHTML(res.responseText));
                          var reported = remoteObject.find('div[style*="width:140px"]:contains("Gemeldete(r)"):first()').next().text();
                          reported = reported.substring(0, reported.indexOf('('));
                          var reporter = remoteObject.find('div[style*="width:140px"]:contains("Meldende(r)"):first()').next().text();
                          reporter = reporter.substring(0, reporter.indexOf('('));
                          var reportedChannel = getChannelHistory(remoteObject, 'Gemeldete(r):');


                          // Fallback-Methode: Alternative HTML-Struktur
                          if (!reported || reported.trim() === '') {
                              var reportedDiv = remoteObject.find('b:contains("Gemeldete(r):"):first()').parent().next('div');
                              if (reportedDiv.length) {
                                  reported = reportedDiv.text().trim();
                              }
                          }

                          if (!reporter || reporter.trim() === '') {
                              var reporterDiv = remoteObject.find('b:contains("Meldende(r):"):first()').parent().next('div');
                              if (reporterDiv.length) {
                                  reporter = reporterDiv.text().trim();
                              }
                          }

                          var data = { reporter: reporter, reported: reported, channel: reportedChannel };

                          if(caseID)
                              reportDetailCache[caseID] = {
                                  fingerprint: fingerprint,
                                  fetched: Date.now(),
                                  data: data
                              };

                          renderReportInfo(infoCell, data);
                      }
                  });
              }
          });
        }
     }
     else
     {
        $('.reportInfo, .infoRow').remove();
     }

     $('a:contains("offene Meldungen (noch nicht zugewiesen)")').after(`
            | <a href="ac_overview.pl?domain=knuddels.de&state=3" class="blind" onclick="document.forms['filterform'].elements['state'].value = '3';document.forms['filterform'].submit();return false"><span>Wiedervorlage</span>`);

     if(state == "3")
     {
        showRemindReports();
     }
  }
}

function renderReportInfo(cell, data)
{
    cell.html(
        '<span class="userReporting"><b>' + escapeTemplateHtml(data.reporter || 'Unbekannt') + '</b></span><br>'
      + '<span class="userReported"><b>' + escapeTemplateHtml(data.reported || 'Unbekannt') + '</b></span><br>'
      + '<b>Channel-Historie: </b>' + data.channel);

    setReportingColor();
}

function getChannelHistory(remoteObject, sectionName) {
  const headers = remoteObject.find('h3');
  let section = null;
  headers.each(function() {
    if ($(this).text().includes(sectionName)) {
      section = $(this);
    }
  });
  if (!section) return '';
  let current = section.next();
  while (current.length) {
    if (current.text().includes('Channel-History:')) {
      const contentDiv = current.next();
      const html = contentDiv.html() || '';
      const lines = html.split('<br>');
      const entries = [];
      lines.forEach(line => {
        const text = line.replace(/<[^>]+>/g, '').trim();
        if (text.match(/^\d{2}\.\d{2}\.\d{4}/)) {
          const channelMatch = text.match(/\| Channel:\s*(.+)/);
          if (channelMatch && channelMatch[1].trim()) {
            const channelName = channelMatch[1].trim()
              .replace('[E]', '<span style="color:#BB1111;font-weight:bold">[E]</span>');
            // Nur hinzufügen, wenn es nicht der letzte Channel ist
            if (entries.length === 0 || entries[entries.length - 1] !== channelName) {
              entries.push(channelName);
            }
          }
        }
      });
      if (entries.length <= 3) {
        return entries.join(', ');
      } else {
        const visible = entries.slice(0, 3).join(', ');
        const remaining = entries.length - 3;
        return `${visible} <span style="color: #666; font-size: 0.9em;">(+${remaining} weitere)</span>`;
      }
    }
    current = current.next();
  }
  return '';
}

// Detailabrufe der Übersicht zwischenspeichern
var reportDetailCache = {};

var REPORT_DETAIL_TTL = 90000;

// alles aus der Zeile, was auf eine echte Änderung hindeutet –
// ohne die Wartezeit, die sich bei jedem Refresh ändert
function getRowFingerprint($row)
{
    return $row.find('td').slice(0, 3).text()
               .replace(/\s+/g, ' ')
               .replace(/\d+(min|s|h)\b/g, '')
               .trim();
}
