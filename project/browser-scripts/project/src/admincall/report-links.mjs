// Meldenummern und Meldungsverweise verlinken.
import { baseVariables } from './case-context.mjs';

// function to link all report ids in report
export function setReportLinks()
{
  if(/ac_viewcase.pl/.test(window.location.href) || /ac_editcase.pl/.test(window.location.href))
  {
    $('b:contains("E-Mail")').each(function() {
       $(this).parent().css('max-width', '500px');
       $(this).parent().children('div').each(function() {
         // Abstand nur einmal setzen, sonst wächst er bei jedem Aufruf
         if(!$(this).data('spacingDone'))
         {
           $(this).append('<br><br>');
           $(this).data('spacingDone', true);
         }

         $(this).css("max-width", "850px");

         linkReportNumbers(this);
       });
    });

    $('.commentOutput, .caseInfo2').each(function() {
      linkReportNumbers(this);
    });

    // Die native Aktionsauswahl auch für Teammitglieder erhalten.
    // Nur die Darstellung ändern; die Seite öffnet das gewählte Formular
    // und behandelt ihre Zurück-Buttons weiterhin selbst.
    $('#showInputsLink').find('a').addClass('modern-button aet-case-action');

    $('#content a[href*="ac_viewcase.pl"]').attr('target', '_blank');
  }

  $('.sanction-option').parent().addClass("sanctionSelect");
}

function linkReportNumbers(root)
{
    var container = root ?? document.getElementById('content');

    if(!container)
        return;

    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
        acceptNode: function(node) {
            // Vorfilter: enthält dieser Textknoten überhaupt eine Meldenummer?
            if(!findReportNumbers(node.nodeValue).length)
                return NodeFilter.FILTER_REJECT;

            if($(node.parentNode).closest('a, script, style, textarea, .reportLink').length)
                return NodeFilter.FILTER_REJECT;

            return NodeFilter.FILTER_ACCEPT;
        }
    });

    var nodes = [];
    var current = null;

    while((current = walker.nextNode()) !== null)
        nodes.push(current);

    nodes.forEach(function(node) {
        var text = node.nodeValue;
        var fragment = document.createDocumentFragment();
        var last = 0;

        findReportNumbers(text).forEach(function(entry) {
            // Text zwischen dem letzten Treffer und diesem unverändert übernehmen
            if(entry.index > last)
                fragment.appendChild(document.createTextNode(text.substring(last, entry.index)));

            var link = document.createElement('a');

            link.className = 'blind reportLink';
            link.target = '_blank';
            link.href = baseVariables.BaseUri + '/ac/ac_viewcase.pl?domain=knuddels.de&id=' + entry.id;
            link.textContent = entry.text;

            fragment.appendChild(link);

            last = entry.index + entry.text.length;
        });

        // Rest hinter dem letzten Treffer
        if(last < text.length)
            fragment.appendChild(document.createTextNode(text.substring(last)));

        node.parentNode.replaceChild(fragment, node);
    });
}

function findReportNumbers(text)
{
    var pattern = /\*?\d[\d.]{8,12}\d/g;
    var found = [];
    var match = null;

    while((match = pattern.exec(text)) !== null)
    {
        var before = text.charAt(match.index - 1);
        var after = text.charAt(match.index + match[0].length);

        // keine Treffer mitten in einer längeren Zahl
        if(/[\d.]/.test(before) || /\d/.test(after))
            continue;

        // keine doppelten Punkte, kein Punkt direkt hinter dem Stern
        if(/\.\./.test(match[0]) || /^\*?\./.test(match[0]))
            continue;

        if(match[0].replace(/\D/g, '').length !== 10)
            continue;

        found.push({ index: match.index, text: match[0], id: match[0].replace(/\D/g, '') });
    }

    return found;
}
