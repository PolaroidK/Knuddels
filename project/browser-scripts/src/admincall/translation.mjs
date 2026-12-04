// Optionale Übersetzung über den eigenen DeepL-Schlüssel.
import { baseVariables } from './case-context.mjs';
import { showModernToast } from './dialogs.mjs';
import { refreshAllMarkMaps } from './log-marks.mjs';
import { rememberReportLine } from './report-line.mjs';

// function to add translate buttons for messages by default
// if the settings is active
export function addTranslateButtonsDefault()
{
  if(baseVariables.settings.enableDeeplTranslationRow == "ja")
  {
    var index = 0;
    $('.log').each(function() {
      addTranslateButtons(index);
      index++;
    });

    $(".addTranslateButtons,.addTranslateLabel").hide();
  }
}

// function to add translate buttons
export function addTranslateButtons(logIndex)
{
  if(baseVariables.settings.enableDeeplTranslation == "ja")
  {
    $('#log' + logIndex + ' .content-type-section p > span:last-child').before("<span class='translate'> 🔁</span>" );

    $('.translate').off('click.translate').on('click.translate', function() {
      translateMessage($(this));
    });
  }

  refreshAllMarkMaps();
}

// remove translate buttons from log with given index
export function removeTranslateButtons(logIndex)
{
  $('#log' + logIndex + ' .translate').remove();
  refreshAllMarkMaps();
}

function translateMessage(messageContainer)
{
  if(baseVariables.settings.deeplAPIKey)
  {
    if(!messageContainer.hasClass("translateActive"))
    {
      messageContainer.addClass("translateActive");
      rememberReportLine(messageContainer.closest('p')[0]);

      var text = messageContainer.parent().clone();
      text.find('span:first, span:last, style').remove();
      text.find('.translate').remove();

      var parent = messageContainer.parent()[0];
      var finished = false;
      var isCurrent = function() {
        return messageContainer[0]?.isConnected && messageContainer.parent()[0] === parent;
      };
      var fail = function(message) {
        if(finished) return;
        finished = true;
        messageContainer.removeClass('translateActive');
        if(isCurrent()) showModernToast(message);
      };

      try {
      GM_xmlhttpRequest({
        method: 'POST',
        url: 'https://api-free.deepl.com/v2/translate',
        timeout: 15000,
        headers: {
          'Authorization': 'DeepL-Auth-Key ' + baseVariables.settings.deeplAPIKey,
          'Content-Type': 'application/json'
        },
        data: JSON.stringify({
          text: [text.text()],
          target_lang: 'DE'
        }),
        onload: function(res) {
          if(finished || !isCurrent()) return;
          if(res.status == 403)
            return fail('Keine Berechtigung zur Übersetzung. Bitte den API-Schlüssel in den Einstellungen prüfen.');
          if(res.status < 200 || res.status >= 300)
            return fail('Der Übersetzungsdienst ist nicht verfügbar. Bitte erneut versuchen.');

          var result;
          try { result = JSON.parse(res.responseText)?.translations?.[0]; }
          catch { return fail('Die Antwort des Übersetzungsdienstes ist ungültig. Bitte erneut versuchen.'); }

          if(typeof result?.text !== 'string' || !result.text.trim() ||
             typeof result.detected_source_language !== 'string' || !result.detected_source_language.trim())
            return fail('Die Antwort enthält keine gültige Übersetzung. Bitte erneut versuchen.');

          finished = true;
          if(result.detected_source_language !== 'DE')
          {
            // Diensttexte ausschließlich als Text einfügen; das ursprüngliche Chatmarkup erhalten.
            messageContainer.parent().find('span:first').after(document.createTextNode(result.text + ' ['));
            messageContainer.parent().children().last().before(document.createTextNode(' (' + result.detected_source_language + ')]'));
          }
          refreshAllMarkMaps(200);
        },
        onerror: function() { fail('Der Übersetzungsdienst ist nicht erreichbar. Bitte erneut versuchen.'); },
        ontimeout: function() { fail('Die Übersetzung hat zu lange gedauert. Bitte erneut versuchen.'); },
        onabort: function() { fail('Die Übersetzung wurde abgebrochen. Du kannst sie erneut starten.'); }
      });
      } catch { fail('Die Übersetzung konnte nicht gestartet werden. Bitte erneut versuchen.'); }
    }
  }
  else
    showModernToast('Bitte zuerst einen API-Schlüssel für die DeepL-Übersetzung in den Einstellungen eintragen.');
}

// function to translate a full log by given log id
export function translateLog(id)
{
  // iterate through each message and translate them
  $("#log" + id + " .translate").each(function() {
    translateMessage($(this));
  });
}
