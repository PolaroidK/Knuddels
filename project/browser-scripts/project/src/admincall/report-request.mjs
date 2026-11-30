// Menüeintrag zum Beantragen von Meldungen.
import { baseVariables } from './case-context.mjs';

// function to set "Meldung beantragen" link to main menu
export function showReportLink()
{
  if(baseVariables.settings.enableReportRequestlink == "an")
    $('#reportRequest').css("display", "inline-block");
  else
    $('#reportRequest').css("display", "none");
}
