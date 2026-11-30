// Eingebettete Versionsübersicht anzeigen.
import { baseVariables } from './case-context.mjs';

// function to show changelog of the script
export function showChangeLog()
{
   $('.reportContent').empty().append($('<div class="changelog" tabindex="0" role="region" aria-label="Versionsübersicht"></div>').html(baseVariables.changeLogHtml));

   $('.modal-content').css('height', '455px');
   $('.reportcontent').css('height', '370px');

   // show changelog
   $('.modal').show();
}
