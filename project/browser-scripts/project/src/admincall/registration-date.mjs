// Registrierungsdatum lesen und hervorheben.
import { baseVariables } from './case-context.mjs';

export function highLightRegDate()
{
  if(baseVariables.reportType.trim() != "Alter / Geschlecht melden")
    return;

  // Finde alle divs mit width 460px die "Reg.:" enthalten
  var count = 0;
  $('div[style*="width:460px"]').each(function() {
      var text = $(this).text();
      if (text.includes('Reg.:')) {
          count++;

          // Nur das zweite highlighten
          if (count % 2 === 0) {
              var html = $(this).html();
              var newHtml = html.replace(
                  /(Reg\.: \d{2}\.\d{2}\.\d{2}, \d{2}:\d{2})/g,
                  '<span style="background-color: #FFD39B; padding: 2px 4px; border-radius: 3px; font-weight: bold; color: black">$1</span>'
              );
              $(this).html(newHtml);
              return false; // Stoppe
          }
      }
  });
}

export function parseGermanDate(dateStr) {
  const [day, month, year] = dateStr.split(".");
  const fullYear = parseInt(year) < 100 ? 2000 + parseInt(year) : parseInt(year);
  return new Date(fullYear, parseInt(month) - 1, parseInt(day));
}

// Paar-Makro nur bei passendem Registrierungsdatum anbieten.
export function checkPaarCommandVisible()
{
   if(/ac_viewcase.pl/.test(window.location.href) || /ac_editcase.pl/.test(window.location.href))
   {
     try
     {
      var userInfo = $('div:contains("Info:"):last()').next().clone();
      userInfo.children().each(function() {
       $(this).remove();
      });
      userInfo = userInfo.text().trim().split(',');
      var reg = userInfo[2].trim().substring(userInfo[2].trim().indexOf(': ') + 2, 50);
      var regDate = reg;
      reg = reg.split('.');
      if(reg[2] < 24)
        $('#paarCommand').remove();

      regDate = parseGermanDate(regDate);

      if(regDate >= parseGermanDate("08.10.25"))
        highLightRegDate();
     }
     catch{}
  }
}
