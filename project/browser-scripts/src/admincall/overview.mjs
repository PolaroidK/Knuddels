// Meldungsvorschau und automatische Auffrischung der Übersicht.
import { baseVariables } from './case-context.mjs';
import { closeModal } from './dialogs.mjs';
import { modifyLayout } from './layout.mjs';
import { addReportNames } from './overview-details.mjs';
import { modifyLog } from './report-log.mjs';
import { setCurrentStyle } from './theme.mjs';

// function to add overlay for report preview
export function addOverlay(refreshExtensions)
{
    // append modal div
    $('#content').parent().parent().append(`
        <div class="modal" id="modal">
					<div class="modal-content">
            <b class="reportIDFlied">&nbsp;</b>
						<div class="reportContent" id="#content"></div><br>

						<div align="right"><a class="close" href="javascript:void(0)">Schließen</a></div>
					</div>
				</div>`);

    if(!/ac_judgestatistic.pl/.test(window.location.href))
    {
      // make full rows clickable in tables
      $(document).on("click", 'td:not(:first-child)', function() {
         if(baseVariables.settings.enableReportOverlay == "ja")
         {
           var href = $('b a', $(this).parent()).attr('href');
           var reportID = $('b a', $(this).parent()).text();
           if(href)
           {
               $('.reportContent').load(href + ' #content', function() {
                   var $root = $(this);
                   $root.find('[id="content"]').removeAttr('id');

                   $root.find('#showInputsLink').hide();
                   $('.modal-content').css("height", "700px");
                   $('.reportcontent').css("height", "650px");
                   $('.reportIDFlied').html("<u>Meldung:</u> " + reportID);
                   $('.modal').show();
                   $('.reportContent').scrollTop(0);
                   $('.reportcontent .memberWrapper:last').hide();

                   modifyLayout();
                   setCurrentStyle();
                   modifyLog($root, true);
                   refreshExtensions($root, true);
               });
           }
         }
      });
    }

   window.onclick = function(event) {
        if (event.target.className == 'modal') {
            $('.modal').hide();
        }
    }

    $('.close').on("click", function() {
			    closeModal();
    });
}

// function to autorefresh the overview
export function autoRefresh()
{
  var state = new URL(window.location).searchParams.get('state');
  // only do if page is overview
  if(/ac_overview.pl/.test(window.location.href) && state != "3")
  {
         // set timer for refresh with configured interval
         setTimeout(async function (){
           // if autorefresh is enabled refresh content-Div
           if(baseVariables.settings.enableAutoRefresh == "ja")
           {
             var $fresh = null;
             try
             {
                var page = $('<div>').append($.parseHTML(await $.ajax({ url: window.location.href, dataType: 'html', timeout: 15000 })));
                // Eine Login- oder Fehlerseite ersetzt die sichtbare Übersicht nicht.
                if(page.find('#content').length && !page.find('input[type="password"]').length)
                  $fresh = page.find('#content').first();
             }
             catch { /* Der bisherige Stand bleibt sichtbar und wird gekennzeichnet. */ }
             $('.refreshError').remove();
             if(!$fresh)
                $('input[value="Aktualisieren"]').first().parent().after($('<div class="refreshError" role="status">').text('Aktualisierung fehlgeschlagen – angezeigt wird der letzte erfolgreiche Stand.'));
             else
             {
                $('#content').first().empty().append($fresh);
                addReportNames();
                modifyLayout();

                $('input[value="Aktualisieren"]').parent().after('<div style="align: right"><b>Letzte Aktualisierung:</b> ' + new Date().toLocaleDateString('de-DE') + ' ' + new Date().toLocaleTimeString('de-DE') + '</div>');
             }
           }
          autoRefresh();
        }, Math.max(500, Number(baseVariables.settings.overViewRefreshInterval) || 5000));
  }
}
