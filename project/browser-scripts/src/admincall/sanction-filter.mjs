// Maßnahmen nach Meldungstyp filtern und durchsuchen.
import { baseVariables } from './case-context.mjs';

//  function to filter available actions
export function filterActions()
{
  // if setting "Maßnahmen filtern" is active
  // filter actions by report type
  if(baseVariables.settings.enableActionFilter == "ja")
  {
     removeSanction('sanction_contactfilterchange');

     if(baseVariables.reportType.trim() != "Spielverhalten melden")
       removeSanction('sanction_gamelock');

     if(baseVariables.reportType.trim() != "Fotokommentar melden")
       removeSanction('sanction_commentdelete');

     if(baseVariables.reportType.trim() != "Suizid-/Amokankündigung melden")
       removeSanction('sanction_emergency');

     if(baseVariables.reportType.trim() != "Alter / Geschlecht melden")
       removeSanction('sanction_profilecontentchange');

     if(baseVariables.reportType.trim() != "MyChannel / Globale App melden")
       removeSanction('sanction_contactchannelcreator');

     switch(baseVariables.reportType.trim())
     {
         case "Jugendgefährdende Aussage melden":
         case "Sexuelle Belästigung melden":
         case "Extremistische Aussage melden":
         case "Aussage melden":
             removeSanctionGroup("MYCHANNEL");
             removeSanctionGroup("SPIELE");
             removeSanction('sanction_commentdelete');

             removeMyChannelActions();
             removeFotoActions();
             break;
         case "Alter / Geschlecht melden":
             removeSanctionGroup("MYCHANNEL");
             removeSanctionGroup("SPIELE");

             removeSanction('sanction_mute');
             removeSanction('sanction_kick');
             removeSanction('sanction_commentdelete');

             removeCMActions();
             removeFotoActions();
             removeMyChannelActions();
             break;
         case "Suizid-/Amokankündigung melden":
             removeSanctionGroup("MYCHANNEL");
             removeSanctionGroup("SPIELE");
             removeSanctionGroup("ALLGEMEINES");

             removeSanction('sanction_reprimand');
             removeSanction('sanction_ban');
             removeSanction('sanction_kick');
             removeSanction('sanction_commentdelete');

             removeCMActions();
             removeFotoActions();
             removeMyChannelActions();
             break;
         case "Spielverhalten melden":
             removeSanctionGroup("ADMIN");
             removeSanctionGroup("PROFIL");
             removeSanctionGroup("MYCHANNEL");

             removeSanction('sanction_mute');
             removeSanction('sanction_temporarylock');
             removeSanction('sanction_permanentlock');
             removeSanction('sanction_ban');
             removeSanction('sanction_kick');
             removeSanction('sanction_commentdelete');

             removeCMActions();
             removeFotoActions();
             removeMyChannelActions();
             break;
         case "Profilbilder melden (Fotomeet)":
         case "Profilbilder melden":
             removeSanctionGroup("MYCHANNEL");
             removeSanctionGroup("SPIELE");

              removeSanction('sanction_kick');
              removeSanction('sanction_mute');
              removeSanction('sanction_commentdelete');

              removeCMActions();
              removeMyChannelActions();
             break;
         case "Profilinhalt oder Nickname melden":
              removeSanctionGroup("MYCHANNEL");
              removeSanctionGroup("SPIELE");

              removeSanction('sanction_kick');
              removeSanction('sanction_mute');
              removeSanction('sanction_commentdelete');

              removeCMActions();
              removeFotoActions();
              removeMyChannelActions();
             break;
         case "Fotokommentar melden":
              removeSanctionGroup("MYCHANNEL");
              removeSanctionGroup("SPIELE");

              removeSanction('sanction_mute');
              removeSanction('sanction_ban');
              removeSanction('sanction_kick');
              removeSanction('sanction_profilecontentdelete');
              removeSanction('sanction_gamelock');

              removeCMActions();
              removeFotoActions();
              removeMyChannelActions();
             break;
         case "MyChannel / Globale App melden":
             break;
     }

     var $preservence = $('#sanction_preservationofevidence').parent();
     $('.sanction-option:last').after($preservence);

     var $honoraryMember = $('#sanction_adminsanctioned').parent();
     $('.sanction-option:last').after($honoraryMember);

     // move sanction_alreadydone to last sanction
     var $allreadyDone = $('#sanction_alreadydone').parent();
     $('.sanction-option:last').after($allreadyDone);

     $('#sanction_preservationofevidence').before('<span style="color: slateblue">--- SONDERFÄLLE ---</span><br>');
  }
}

// function to remove all cm actions
function removeCMActions()
{
  removeSanction('sanction_cmute');
  removeSanction('sanction_fmute');
  removeSanction('sanction_channellock');
}

// function to remove all foto actions
function removeFotoActions()
{
  removeSanction('sanction_photomove');
  removeSanction('sanction_photodelete');
  removeSanction('sanction_photoblocktemp');
  removeSanction('sanction_photoblockpermanent');
  removeSanction('sanction_photohide');
}

// function to remove all mychannel actions
function removeMyChannelActions()
{
  removeSanction('sanction_channelremovebg');
  removeSanction('sanction_channellocktemporary');
  removeSanction('sanction_channellockandremove');
  removeSanction('sanction_channelremove');
  removeSanction('sanction_channelinvisible');
  removeSanction('sanction_channelpubliclock');
  removeSanction('sanction_channelcreationlock');
  removeSanction('sanction_contactappauthor');
}

// function to remove a sanction
function removeSanction(sanction)
{
   $('#' +sanction + ',label[for="' + sanction +'"]').hide();
   $('#' +sanction).prev('br').hide();
}

// function to remove a sanction group
function removeSanctionGroup(sanctionGroup)
{
  // Nur Gruppentitel der Maßnahmen, niemals gemeldete Inhalte ausblenden.
  var $titles = $('input[id^="sanction_"]').closest('form').find('span').filter(function() {
    return $(this).text().includes(sanctionGroup) && $(this).text().trim().length < 60
      && !$(this).find('input').length && !$(this).closest('.log, .content-type-section, .commentOutput, .sanction-option').length;
  });
  $titles.hide();
  $titles.prev('br').hide();
}

// baut Suchfeld und Chip-Leiste rund um die Maßnahmenbox
export function initSanctionTools()
{
    var $box = $('.sanction-option').first().parent();

    if(!$box.length || $box.data('sanctionToolsBound'))
        return;

    $box.data('sanctionToolsBound', true);

    // Momentaufnahme dessen, was der Maßnahmen-Filter übrig gelassen hat
    $box.find('.sanction-option').each(function() {
        if($(this).find('input[type="checkbox"]').css('display') !== 'none')
          $(this).addClass('sanctionAvailable');
    });

    $box.find('span[style*="slateblue"]').each(function() {
        if($(this).is(':visible'))
            $(this).addClass('sanctionGroupAvailable');
    });

    $box.prepend('<div class="sanctionSearchWrapper">'
               + '<input type="text" id="sanctionSearch" placeholder="Maßnahme suchen…" autocomplete="off" style="width: 415px;" />'
               + '</div>');

    // Enter darf die Bewertung nicht unbeabsichtigt absenden.
    $('#sanctionSearch').on('keydown', function(event) {
        if(event.key === 'Enter') event.preventDefault();
    });
    $('#sanctionSearch').on('input', function() {
        filterSanctions($(this).val());
    });
}

// blendet Maßnahmen anhand des Suchbegriffs ein und aus
function filterSanctions(term)
{
    term = (term || '').trim().toLowerCase();

    $('.sanctionAvailable').each(function() {
        var text = $(this).find('label').text().toLowerCase();
        $(this).toggle(!term || text.includes(term));
    });

    // Gruppenüberschrift nur zeigen, wenn darunter noch etwas sichtbar ist
    $('.sanctionGroupAvailable').each(function() {
        var $group = $(this);
        var visible = $group.nextUntil('span[style*="slateblue"]', '.sanction-option:visible').length > 0;

        $group.toggle(visible);
        $group.next('br').toggle(visible);
    });
}
