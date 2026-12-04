// Gemeldete Inhalte aufbereiten und filtern.
import { baseVariables } from './case-context.mjs';
import { addMarkNavigation, refreshMarkMap } from './log-marks.mjs';
import { highlightText } from './log-search.mjs';
import { rememberReportLine } from './report-line.mjs';
import { addTranslateButtons, removeTranslateButtons, translateLog } from './translation.mjs';

// filters history reports for guilty reports
export function filterGuilty()
{
  if(/ac_viewcase.pl/.test(window.location.href) || /ac_editcase.pl/.test(window.location.href))
  {
    if((!$('input[onclick="toggleVisibilityOfUnguiltyCases(this)"]').is(':checked') && baseVariables.settings.enableGuiltyFilter =="ja")
      || $('input[onclick="toggleVisibilityOfUnguiltyCases(this)"]').is(':checked'))
      $('input[onclick="toggleVisibilityOfUnguiltyCases(this)"]')?.click();


    var elevateHint = $('p:contains("Aufgeführt als"), p:contains("HINWEIS: Der Kommentar")');

    elevateHint.each(function() {
      $(this).parent().prev('br').remove();
      $(this).parent().prev('br').remove();

      $(this).remove();
    });

    $('input[type="submit"]').parent().after('<br>');
  }
}

// function to modify logging area
export function modifyLog($root)
{
    $root = $root ?? $('#main');

    var $reportingUsers = $root.find('.userReporting');

    // split report contents into text messages and profile contents
    splitReportContents($root);

    // iterate over all report logs to set highlighting for the reporter and the reported user
    $root.find('.log').each(function (index){
        var $logDiv = $(this);

        // Originalen Wortlaut und hilite vor der Aufbereitung festhalten.
        if(!$logDiv.closest('.modal, .reportContent').length)
            $('.content-type-section p', $logDiv).each(function() { rememberReportLine(this); });

        // get name of the reporting user from report content
        var reportingUser = $($reportingUsers.get(index)).text();

        // do some magic to add class for reporting user
        // so messages of reporting user can be highlighted
        $('div.content-type-section:first > p', $logDiv).each(function (){
              if($(this).hasClass('hilite') && !$(this).hasClass('profileSection')) {
                  return;
              }
              else if($(this).hasClass('profileSection'))
              {
                $(this).removeClass('hilite');
              }
              else if(isNamedAuthor($('b:first', $(this)).text(), reportingUser)) {
                    $(this).addClass('bsf');
              }
        });

        // zitierten Text hervorheben
        $('div.content-type-section:first > p', $logDiv).each(function() {
            var $p = $(this);
            var html = $p.html();
            if (html && html.includes('[Zitierte Nachricht')) {
                $p.html(html.replace(
                    /\s*\/\s*(\[Zitierte Nachricht([^\]]*)\])([^<]*)/g,
                    '<br><br><span class="quotedMessage">$1 $3</span><br><br>'
                ));
            }
        });

        try
        {
          expandReportContents();
        }
        catch{}
    });

  // add features like deepl translation and AI entry filtering to user details
  $root.find("h3:contains('Gemeldete Inhalte')").each(function(i){
    var $heading = $(this);
    var $logDiv = $heading.nextAll('.log').first();
    if(!$logDiv.length) return;

    // Finde den "Bereich voll anzeigen" Link und entferne ihn aus der h3
    var $expandLink = $heading.find('a[onclick*="borderize"]');
    var expandLinkHTML = '';

    if($expandLink.length > 0) {
      expandLinkHTML = $expandLink.prop('outerHTML');
      $expandLink.parent().remove(); // Entfernt das div mit float:right
    }

    $heading.addClass('reported-content-heading');

    var filterHTML =
      '<div class="filter-controls"><div class="filter-toolbar">' +
        '<div class="filter-inputs">' +
          '<label class="filter-option"><span>Text hervorheben:</span>' +
            '<input id="' + i + '" type="text" class="highlightLog"></label>' +
          '<label class="filter-option"><input class="dataFilterJames" id="' + i + '" type="checkbox">' +
            '<span>James Filtern</span></label>' +
          '<label class="filter-option"><input class="dataFilter" id="' + i + '" type="checkbox">' +
            '<span>Unbeteiligte Filtern</span></label>' +
        '</div>';
    if(baseVariables.settings.enableDeeplTranslation == 'ja') {
      filterHTML += '<div class="filter-translation">' +
        '<label class="filter-option"><input type="checkbox" class="addTranslateButtons" name="' + i + '" id="addTranslateButtons' + i + '">' +
          '<span class="addTranslateLabel">Button Übersetzung anzeigen</span></label>' +
        '<a href="#" onclick="return false;" class="translateAll" id="' + i + '">Alles Übersetzen</a></div>';
    }
    filterHTML += '<div class="filter-expand">' + expandLinkHTML + '</div></div></div>';
    $logDiv.before(filterHTML);

        $logDiv.css('clear', 'both');
  });
   // function on click of "Beteiligte einschränken"
   $('.dataFilter').on("click", function() {
      // filter log for reporter and reported user
      filterLog($(this).attr('id'));
   });

  /// function on click "James Filtern"
  $('.dataFilterJames').on("click", function() {
      // filter log remove all messages from James
      filterLogJames($(this).attr('id'));
  });

  // function on click of "Alles übersetzen"
  $('.translateAll').on("click", function() {
    // translate the log with the given id
    translateLog($(this).attr('id'));
  });

  // function on check of "Button Übersetzung anzeigen"
  $('.addTranslateButtons').change(function() {
    // if checkbox is set add translate button to all messages in log
    if($(this).is(':checked'))
      addTranslateButtons($(this).attr("name"));
    // if setting is unchecked remove all translate buttons from log
    else
      removeTranslateButtons($(this).attr("name"));
  });

  let highlightTimeout;
  $('.highlightLog').on('input', function() {

    var logID = $(this).attr('id');
    var text = $(this).val();

    clearTimeout(highlightTimeout);

    if (text.length === 0 || text.length < 2) {
        highlightText('', logID);
        return;
    }

    if (text.length < 2) {
        return;
    }

    highlightTimeout = setTimeout(function() {

        highlightText(text.trim(), logID);
    }, 50);
  });

  if(!$root.is('.reportContent'))
    addMarkNavigation();
}

// function to expand report contents
export function expandReportContents()
{
  // if setting "Meldeinhalte ausklappen" is set to yes and its not allready expanded
  // expand the report contents
  if(baseVariables.settings.expandReportContents == "ja" && $('a[onclick*="borderize(this,0)"], a[onclick*="borderize(this,1)"]').text() != "Bereich eingrenzen")
    $('a[onclick*="borderize(this,0)"], a[onclick*="borderize(this,1)"]').click();
  // if setting "Meldeinhalte ausklappen" is set to no and its not allready collapsed
  // collapse the report contents
  else if(baseVariables.settings.expandReportContents == "nein" && $('a[onclick*="borderize(this,0)"], a[onclick*="borderize(this,1)"]').text() == "Bereich eingrenzen")
    $('a[onclick*="borderize(this,0)"], a[onclick*="borderize(this,1)"]').click();
}

// Erweiterte filterLog Funktion
function filterLog(index) {
    var $logDiv = $('#log' + index);
    // Checkbox über Position finden (n-te Checkbox)
    var $checkbox = $('.dataFilter').eq(index);

    if ($checkbox.is(':checked')) {
        // Filter aktiviert: alle <p>-Tags ausblenden
        $('div.content-type-section:first > p', $logDiv).hide();
        // spezielle Klassen wieder anzeigen
        $('div.content-type-section:first > p.hilite', $logDiv).show();
        $('div.content-type-section:first > p.bsf', $logDiv).show();
    } else {
        // Filter deaktiviert: alle <p>-Tags anzeigen
        $('div.content-type-section:first > p', $logDiv).show();
    }

    // James-Filter erneut anwenden falls aktiv
    applyJamesFilter(index);
}

// James-Filter Funktion
function filterLogJames(index) {
    applyJamesFilter(index);
}

// Hilfsfunktion um James-Filter anzuwenden
function applyJamesFilter(index) {
    var $logDiv = $('#log' + index);
    // Checkboxen über Position finden (n-te Checkbox)
    var $jamesCheckbox = $('.dataFilterJames').eq(index);
    var $logCheckbox = $('.dataFilter').eq(index);

    var $jamesEntries = $('div.content-type-section:first > p', $logDiv).filter(function() {
        return $(this).find('b').first().text().replace(/\s+/g, '').trim() === 'James:';
    });

    if ($jamesCheckbox.is(':checked')) {
        // James-Filter aktiviert: James-Einträge ausblenden
        $jamesEntries.hide();
    } else {
        // James-Filter deaktiviert: James-Einträge anzeigen (wenn erlaubt)
        if ($logCheckbox.is(':checked')) {
            // Log ist gefiltert: nur James-Einträge mit hilite/bsf Klassen anzeigen
            $jamesEntries.filter('.hilite, .bsf').show();
        } else {
            // Log nicht gefiltert: alle James-Einträge anzeigen
            $jamesEntries.show();
        }
    }

  refreshMarkMap(index);
}

// function to split report contents
// to report messages and profile contents
function splitReportContents($root)
{
    $root = $root ?? $('#main');

    $root.find('.content-type-section').each(function() {
      var item = $(this);

      $(this).children('p:contains("Profil-"):not(p:contains("Profil-Foto")):not(p:contains("Profil-Team"))').each(function() {

        $(this).children('span:contains("Profil-")').each(function() {
          if(!$(this).parent().hasClass(".profileSection"))
            $(this).parent().addClass("profileSection");
            $(this).html($(this).html().replaceAll('Profil-', ''));
        });
      });

      item.children('.profileSection').wrapAll('<div class="profileSection"></div>');
      item.children('.profileSection').html('<br><h4>Profilinhalte</h4>' + item.children('.profileSection').html() + '<br>');
    });


    $root.find('.content-type-section h4').css('max-width', '98%');
}

// löscht alle Entwürfe und verhindert verspätetes erneutes Speichern
// Nur ganze Nicks vergleichen: „Max“ ist nicht „Maximilian“.
function isNamedAuthor(text, nick)
{
    var name = (nick ?? '').trim();
    if(!name) return false;
    return new RegExp('(?<![\\p{L}\\p{N}])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'u').test(text);
}
