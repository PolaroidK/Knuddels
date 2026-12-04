// Makrobefehle mit zugehörigen Maßnahmen und Kommentaren.
import { baseVariables } from './case-context.mjs';
import { copyToClipboard } from './clipboard.mjs';
import { focusFirstPlaceholder, setComment } from './comment-placeholders.mjs';

// Befehl kopieren, Maßnahmen setzen und Kommentar übernehmen.
export function copyMacroCommand(id, additional = '', additional2 = '')
{
   resetCommandInputs();
   let command = "";

   switch(id)
   {
       case "srelCommand":
          command = '/macro srel:' + baseVariables.reportedUser + '|' + baseVariables.reportID;
          $('select[name="judgement"] option[value="1"]').prop("selected", true);
          $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
          $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
          $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
          $('#sanction_permanentlock').prop("checked", true);
          $('#sanction_ban').prop("checked", true);
          $('#sanction_profilecontentdelete').prop("checked", true);
          $('#criminal').prop("checked", true);

          setComment('srelCommand');
          break;
       case "botCommand":
           command = '/macro bot:' + baseVariables.reportedUser + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);
           $('#filterrelevant').prop("checked", true);

           setComment('botCommand');
           break;
       case "scammerCommand":
           command = '/macro scammer:' + baseVariables.reportedUser + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);
           $('#filterrelevant').prop("checked", true);

           setComment('scammerCommand');
           break;
       case "ftCommand":
           command = '/macro ft:' + baseVariables.reportedUser + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_photodelete').prop("checked", true);
           $('#sanction_photoblocktemp').prop("checked", true);
           $('#severephoto').prop("checked", true);

           setComment('ftCommand');
           break;
       case "scamCommand":
           command = '/macro scam:' + baseVariables.reportedUser + '|' + baseVariables.reportID;

           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_photohide').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);

           setComment('scamCommand');
           break;
       case "tyCommand":
           command = '/macro ty:' + baseVariables.reportedUser + '|' + baseVariables.reportID;

           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);

           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);
           $('input[name="underage"]').prop("checked", true);

           setComment('tyCommand');
           break;
       case "vslCommand":
           command = '/macro verifylock:' + baseVariables.reportedUser + '|Berechtigte Zweifel an den Angaben - NW erforderlich|' + baseVariables.reportID;

           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);

           $('#sanction_permanentlock').prop("checked", true);

           setComment('vslCommand');
           break;
       case "nagbCommand":
           command = '/macro nagb:' + baseVariables.reportedUser + '|' + baseVariables.reportID;

           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);

           $('#sanction_permanentlock').prop("checked", true);
           $('#filterrelevant').prop("checked", true);

           setComment('nagbCommand', { reason: additional });
           break;
        case "fakeCommand":
           var macroComment = '';
           switch(additional)
           {
             case 'age':
               setComment('fakeAgeCommand');
               macroComment = baseVariables.settings.textTemplates.fakeAgeCommand.macroText;
               break;
             case 'gender':
               setComment('fakeGenderCommand');
               macroComment = baseVariables.settings.textTemplates.fakeGenderCommand.macroText;
               break;
           }

           command = '/macro fake:' + baseVariables.reportedUser + '|' + macroComment + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);


          break;
        case "vknCommand":
           command = '/macro vkn:' + baseVariables.reportedUser + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);

           setComment('vknCommand');
          break;
     case "paarCommand":
           command = '/macro paar:' + baseVariables.reportedUser + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);

           setComment('paarCommand');
       break;
     case "provoCommand":
           command = '/macro provo:' + baseVariables.reportedUser + '|'+ additional + '|' + baseVariables.reportID;
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_permanentlock').prop("checked", true);
           $('#sanction_ban').prop("checked", true);
           $('#sanction_profilecontentdelete').prop("checked", true);

           setComment('provoCommand', { provouser: additional }); //'Mittels _/macro provo_ permanent gesperrt. Handelt sich hier um den bekannten Provo-User ' + additional + ' der auf der Provoliste steht.');
       break;
     case "recognizableCommand":
     case "selfCommand":
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);

           $('#sanction_photomove').prop("checked", true);

           var uls = "";
           if(Number(additional) > 3 && Number(additional) < 6)
           {
             $('#sanction_photoblocktemp').prop("checked", true);
             uls = additional2 + ' ULS';
           }
           else if(Number(additional) == 6)
           {
             $('#sanction_photoblockpermanent').prop("checked", true);
             uls = additional2 + ' ULS';

              command = "/comment " + baseVariables.reportedUser + ":PROFILE~PROFILE Perma ULS wg. " + additional + ". Verstoß nicht erkennbar / selbst " + baseVariables.reportID;
           }

           setComment(id, { count: additional, uls: uls });
       break;
     case "kiCommand":

           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);

          switch(additional)
          {
            case "agb":
              $('#sanction_photodelete').prop("checked", true);
              $('#sanction_photoblocktemp').prop("checked", true);

              setComment('kiAGBCommand');
              break;
            case "fake":
              $('#sanction_photohide').prop("checked", true);
              setComment('kiFakeCommand');
              break;
          }
       break;

     case "agbCommand":
           $('select[name="judgement"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick0"] option[value="1"]').prop("selected", true);
           $('select[name="judgeaccusernick1"] option[value="1"]').prop("selected", true);
           $('select[name="judgeculpritnick0"] option[value="1"]').prop("selected", true);
           $('#sanction_photodelete').prop("checked", true);
           $('#sanction_photoblocktemp').prop("checked", true);

           setComment('agbCommand');
       break;

   }

    if(command)
     copyToClipboard(command, 'Kommando wurde in die Zwischenablage kopiert.');

    focusFirstPlaceholder();
}

// Eingaben eines vorherigen Makros zurücksetzen.
function resetCommandInputs()
{
    $('#content textarea[name="comment"]').removeData('warningCase').removeData('caseAnalysisFields');
    $('.warning-case-fields').remove();
    $('input[name="underage"], #criminal, #filterrelevant, #severephoto').prop("checked", false);
    $('input[type="checkbox"]').each(function (){
        if($(this).attr('id') && $(this).attr('id').startsWith('sanction'))
           $(this).prop('checked', false);
    });
}
