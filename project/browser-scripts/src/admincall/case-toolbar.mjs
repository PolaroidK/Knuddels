// Makroleiste aufbauen, einblenden und mit den Befehlen verbinden.
import { baseVariables } from './case-context.mjs';
import { focusNextPlaceholder } from './comment-placeholders.mjs';
import { copyMacroCommand } from './macro-commands.mjs';
import { initReminderCalendar } from './reminder-calendar.mjs';
import { appendWarningCommands } from './warning-menu.mjs';

var macroBlockInitialized = false;

var buttonHandlersBound = false;

// alles, was genau einmal pro Seite passieren darf
// (modifyLayout läuft mehrfach: bootStrap, Auto-Refresh, Meldungs-Overlay)
function initMacroBlock()
{
    if(!$('#commonCommands').length || $('#setReminder').data('macroInitialized')) return;
    $('#setReminder').data('macroInitialized', true);

    initReminderCalendar();

    hideCommandsByReportType();
    if(macroBlockInitialized) return;
    macroBlockInitialized = true;

    $(document).on('mouseleave', '.dropdown-content', function() {
        $('.dropdown-content').fadeOut(1000);
    });

    $(document).on('click', '#setReminder', function() {
        $(this).datepicker('show');
    });

    // Alt+P: nächster Platzhalter im Kommentarfeld
    $(document).on('keydown', 'textarea[id="comment"]', function(event) {
        if(event.altKey && (event.key === 'p' || event.key === 'P'))
        {
            focusNextPlaceholder();
            event.preventDefault();
        }
    });

    hideCommandsByReportType();
    appendClickEventsToButtonCommands();
}

// Schaltflächen passend zum Meldungstyp anzeigen.
function hideCommandsByReportType()
{
  if(!baseVariables.reportType.trim().startsWith("Alter"))
  {
    $('#verifyCommands').hide();
    $('#verifyContents').hide();
  }
  else
  {
    $('#commonCommands').hide();
    $('#commonTexts').hide();
  }

  if(!baseVariables.reportType.trim().startsWith("Profilbilder"))
    $('.profileCommands').hide();


  if(baseVariables.reportType.trim().startsWith("Profil"))
    $('#commonTexts').hide();
  else
  {
    $('#profileContents').hide();
    $('#profilePictures').hide();

  }

  if(baseVariables.reportType.trim().startsWith("Profilbilder"))
    $('#profileContents').hide();


  if(baseVariables.reportType.trim().startsWith("Profilinhalt"))
    $('#profilePictures').hide();

  if(baseVariables.reportType.trim().startsWith("Alter"))
  {
    $('#profileContents').hide();
    $('#profilePictures').hide();
  }

}

export function appendCaseToolbar()
{
    // append macros
    // Im Overlay der Übersicht gibt es keinen zugeordneten Gemeldeten.
    if($('#judgementInputsDiv').length && !$('#judgementInputsDiv').first().closest('.modal').length && !$('#commonCommands').length)
    {
      $('#judgementInputsDiv').first().before(`<br>
               <div style="width:170px; float:left;"><b>Makros:</b></div>
               <div style="width:430px; float:left;">
                   <div id="commonCommands">
                    <span id="botCommand" class="modern-button copyMacro">Bot</span>
                    <span id="scammerCommand" class="modern-button copyMacro">Scammer</span>
                    <span id="nagbCommand" class="modern-button copyMacro dropdown-master" style="display: inline-block;">NAGB ▼
                      <div id="nagbDropDown" class="dropdown-content" style="min-width: fit-content;">
                        <a href="#" id="beleidigend" class="nagbCommand">beleidigender Nickname</a>
                        <a href="#" id="anstößig" class="nagbCommand">anstößiger Nickname</a>
                        <a href="#" id="doppeldeutig sexuell" class="nagbCommand">doppeldeutiger Nickname</a>
                        <a href="#" id="gewaltverherrlichend" class="nagbCommand">gewaltverherrlichender Nickname</a>
                        <a href="#" id="politisch extrem" class="nagbCommand">politisch extremer Nickname</a>
                      </div>
                    </span>
                    <span id="vknCommand" class="modern-button copyMacro">VKN</span>
                    <span id="paarCommand" class="modern-button copyMacro">Paar</span>
                    <span id="provoCommand" class="modern-button copyMacro dropdown-master" style="display: inline-block;">Provo ▼
                      <div id="provoDropDown" class="dropdown-content">
                        <a href="#" id="Stas" class="provoCommand">Stas</a>
                        <a href="#" id="Eule" class="provoCommand">Eule</a>
                        <a href="#" id="Jochen" class="provoCommand">Jochen</a>
                        <a href="#" id="Alex" class="provoCommand">Alex</a>
                        <a href="#" id="Cafone" class="provoCommand">Cafone</a>
                        <a href="#" id="Psy" class="provoCommand">Psy</a>
                        <a href="#" id="Fabi" class="provoCommand">Fabi</a>
                        <a href="#" id="Ulti" class="provoCommand">Ulti</a>
                        <a href="#" id="Kutti" class="provoCommand">Kutti</a>
                        <a href="#" id="Marci" class="provoCommand">Marci</a>
                      </div>
                    </span>
                     <span id="srelCommand" class="modern-button copyMacro">SREL</span>
                     <br><br>
                   </div>
                   <div class="profileCommands">
                    <span id="ftCommand" class="modern-button copyMacro">FT</span>
                    <span id="scamCommand" class="modern-button copyMacro">Scam</span><br><br>
                   </div>
                   <div id="verifyCommands">
                      <span id="tyCommand" class="modern-button copyMacro">TY</span>
                      <span id="vslCommand" class="modern-button copyMacro">VSL</span>
                      <span id="fakeCommand" class="modern-button copyMacro dropdown-master" style="display: inline-block;">FAKE ▼
                         <div id="fakeDropDown" class="dropdown-content">
                          <a href="#" id="age" class="fakeCommand">Alter</a>
                          <a href="#" id="gender" class="fakeCommand">Geschlecht</a>
                        </div>
                      </span><br><br>
                   </div>
                    <div id="warningTexts">
                      <span id="profileContents" class="modern-button warningTexts dropdown-master" style="display: inline-block;">Verwarnung ▼
                        <div id="warnDropDownProfileContents" class="dropdown-content" style="min-width: fit-content;">

                        </div>
                      </span>
                      <span id="verifyContents" class="modern-button warningTexts dropdown-master" style="display: inline-block;">Verwarnung ▼
                        <div id="warnDropDownVerify" class="dropdown-content" style="min-width: fit-content;">

                        </div>
                      </span>
                      <span id="profilePictures" class="modern-button warningTexts dropdown-master" style="display: inline-block;">Verwarnung ▼
                        <div id="warnDropDownProfilePictures" class="dropdown-content" style="min-width: fit-content;">

                        </div>
                      </span>
                      <span id="commonTexts" class="modern-button warningTexts dropdown-master" style="display: inline-block;">Verwarnung ▼
                        <div id="warnDropDownCommon" class="dropdown-content" style="min-width: fit-content;">

                        </div>
                      </span>
                       <input type="button" class="modern-button" value="Wiedervorlage" id="setReminder" style="background-color:DarkSalmon !important" /><br><br>
                   </div>
               </div>

               <div style="clear:both;float:none;font-size:6px;height:6px">&nbsp;</div>
               <div class="profileCOmmands" style="width:170px; float:left;"><b>Foto Administration:</b></div>
               <div class="profileCommands">
                    <span id="recognizable" class="modern-button copyMacro dropdown-master" style="display: inline-block;">n. erkennbar ▼
                      <div id="recognizableDropDown" class="dropdown-content">
                         <a href="#" id="1" uls="" class="recognizable">1. Verstoß</a>
                         <a href="#" id="2" uls="" class="recognizable">2. Verstoß</a>
                         <a href="#" id="4" uls="24 Stunden" class="recognizable">4. Verstoß</a>
                         <a href="#" id="5" uls="7 Tage" class="recognizable">5. Verstoß</a>
                         <a href="#" id="6" uls="permanente" class="recognizable">6. Verstoß</a>
                      </div>
                    </span>
                    <span id="self" class="modern-button copyMacro dropdown-master" style="display: inline-block;">n. selbst ▼
                       <div id="selfDropDown" class="dropdown-content">
                         <a href="#" id="1" uls="" class="self">1. Verstoß</a>
                         <a href="#" id="2" uls="" class="self">2. Verstoß</a>
                         <a href="#" id="4" uls="24 Stunden" class="self">4. Verstoß</a>
                         <a href="#" id="5" uls="7 Tage" class="self">5. Verstoß</a>
                         <a href="#" id="6" uls="permanente" class="self">6. Verstoß</a>
                      </div>
                    </span>
                    <span id="agbCommand" class="modern-button copyMacro">AGB</span>
                    <span id="ki" class="modern-button copyMar   dropdown-master" style="display: inline-block;">KI ▼
                      <div id="kiDropDown" class="dropdown-content">
                        <a href="#" id="agb" uls="" class="ki">AGB Verstoß</a>
                        <a href="#" id="fake" uls="" class="ki">Fakeversuch</a>
                      </div>
                    </span>
                 <br><br>
               </div>
               <div style="clear:both;float:none;font-size:6px;height:6px">&nbsp;</div>
          `);
    }
    initMacroBlock();

}

function appendMacroCommands()
{
    // #self und #ki sind ebenfalls Dropdown-Öffner und dürfen nicht
    // direkt in copyMacroCommand laufen (setzte bisher stillschweigend
    // alle Maßnahmen-Checkboxen zurück)
    $(document).on('click', '.copyMacro:not(#provoCommand):not(#fakeCommand):not(#nagbCommand):not(#recognizable):not(#self):not(#ki)', function() {
        copyMacroCommand($(this).attr('id'));
    });

    $(document).on('click', '#nagbCommand',  function() { $('#nagbDropDown').show(); });
    $(document).on('click', '#fakeCommand',  function() { $('#fakeDropDown').show(); });
    $(document).on('click', '#provoCommand', function() { $('#provoDropDown').show(); });

    $(document).on('click', '.provoCommand', function() {
        copyMacroCommand('provoCommand', $(this).attr('id'));
        $('#provoDropDown').hide();

        return false;
    });

    $(document).on('click', '.nagbCommand', function() {
        copyMacroCommand('nagbCommand', $(this).attr('id'));
        $('#nagbDropDown').hide();

        return false;
    });

    $(document).on('click', '.fakeCommand', function() {
        copyMacroCommand('fakeCommand', $(this).attr('id'));
        $('#fakeDropDown').hide();

        return false;
    });
}

function appendProfileAdministrationCommands()
{
    $(document).on('click', '#self',         function() { $('#selfDropDown').show(); });
    $(document).on('click', '#ki',           function() { $('#kiDropDown').show(); });
    $(document).on('click', '#recognizable', function() { $('#recognizableDropDown').show(); });

    $(document).on('click', '.self', function() {
        copyMacroCommand('selfCommand', $(this).attr('id'), $(this).attr('uls'));
        $('#selfDropDown').hide();

        return false;
    });

    $(document).on('click', '.ki', function() {
        copyMacroCommand('kiCommand', $(this).attr('id'), '');
        $('#kiDropDown').hide();

        return false;
    });

    $(document).on('click', '.recognizable', function() {
        copyMacroCommand('recognizableCommand', $(this).attr('id'), $(this).attr('uls'));
        $('#recognizableDropDown').hide();

        return false;
    });
}

function appendClickEventsToButtonCommands()
{
    if(buttonHandlersBound)
        return;

    buttonHandlersBound = true;

    appendMacroCommands();
    appendWarningCommands();
    appendProfileAdministrationCommands();
}
