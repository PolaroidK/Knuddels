// Helle und dunkle Darstellung.
import { baseVariables } from './case-context.mjs';

// function to set configured colors for reporter and reported user
export function setReportingColor()
{
  $('.userReporting').css('color', baseVariables.settings.colorSelectReporter + ' !important');
  $('.userReported').css('color', baseVariables.settings.colorSelectReported + ' !important');
}

// function to set style
export function setCurrentStyle()
{
  switch(baseVariables.settings.currentStyle)
  {
    case "Light":
      setStyle("styleLight");
      $('span[style="color:#000000"]').css("color", '#000')
      break;
    case "Dark":
      setStyle("styleDark");
      $('span[style="color:#000000"]').css("color", '#FFF')
      break;
  }

  setReportingColor();
  baseVariables.settings.save();
}

function setStyle(currentStyle)
{
  var style = baseStyle() + (currentStyle == "styleLight" ? styleLight() : styleDark());
  document.documentElement.dataset.polaroidTheme = currentStyle == "styleLight" ? 'light' : 'dark';

  var bgColor = (currentStyle == "styleLight") ? 'white' : 'black';

  // Native Seitenstyles und Styles anderer Scripts bleiben eigenständig erhalten.
  var element = document.getElementById('polaroid-admincall-style');
  if(!element)
  {
    element = document.createElement('style');
    element.id = 'polaroid-admincall-style';
    document.head.appendChild(element);
  }
  var content = GM_getResourceText("jqueryui") + style.replaceAll('{bgColor}', bgColor);
  if(element.textContent !== content) element.textContent = content;
  // Bei erneutem Start folgt das eigene Theme den vorhandenen Seitenstyles.
  if(element !== document.head.lastElementChild) document.head.appendChild(element);
}

const baseStyle = () => /*__BROWSER_SCRIPTS_AC_BASE_CSS__*/ "";

const styleDark = () => /*__BROWSER_SCRIPTS_AC_DARK_CSS__*/ "";

const styleLight = () => /*__BROWSER_SCRIPTS_AC_LIGHT_CSS__*/ "";
