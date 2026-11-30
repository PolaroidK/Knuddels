// Navigation und Seitenaufbau.
import { isSettingsPage } from './case-context.mjs';
import { showChangeLog } from './changelog.mjs';
import { addTextFilter } from './log-search.mjs';
import { appendCaseToolbar } from './case-toolbar.mjs';
import { checkPaarCommandVisible } from './registration-date.mjs';
import { setReportLinks } from './report-links.mjs';
import { highlightVoluntaryMembers } from './statistics.mjs';

// function to modify the navigation
export function modifyNavigation()
{
    if($('#navi').length) {

        $('#navi').html(`
              <a href="ac_start.pl">Meine Meldungen</a> | `
          + `<span id="reportRequest" style="display: none;"><a href="ac_getcase.pl?d=knuddels.de">Meldung beantragen</a> | </span>` +

          `<a href="ac_judgestatistic.pl">Statistik</a> |
              <a href="ac_overview.pl">&Uuml;bersicht</a> |
              <a href="ac_search.pl">Suche</a> |
              <a href="ac_admintoplist.pl?settings=1">Einstellungen</a>
            `);

        $('#navi').css('color', 'white');

        if(/ac_overview.pl/.test(window.location.href))
          $('#navi a[href*="ac_overview.pl"]').addClass('activeNavi');
        else if(/ac_start.pl/.test(window.location.href))
          $('#navi a[href*="ac_start.pl"]').addClass('activeNavi');
        else if(/ac_judgestatistic.pl/.test(window.location.href))
          $('#navi a[href*="ac_judgestatistic.pl"]').addClass('activeNavi');
        else if(/ac_search.pl/.test(window.location.href))
          $('#navi a[href*="ac_search.pl"]').addClass('activeNavi');
        else if(isSettingsPage())
          $('#navi a[href*="settings=1"]').addClass('activeNavi');
    }
}

// function to modify the layout
export function modifyLayout()
{
    $('img[alt="Foto"]').css('width', '300px');

    appendCaseToolbar();

    $("b:contains('Meldungen bisher:')").parent().before('<div style="clear: both;">');
    $("b:contains('Meldungen bisher:')").parent().next().after('</div>');
    $('#main div:contains("Du bist eingeloggt")').addClass('loginDetail');

    var hintParent = $('div:contains("Momentan ist keine"):last').parent();
    hintParent.html(hintParent.html() + $('div:contains("Momentan ist keine"):last').text() + "<br><br>");
    $('div:contains("Momentan ist keine"):last').hide();

    if(!$( ".logoutLink" ).length)
        $('.loginDetail').html($('.loginDetail').html()?.replace('<br><br>', '<br>') + '<a href="ac_logout.pl" class="logoutLink">Logout</a>');

    $('#changelog').off('click.changelog').on('click.changelog', function(){ showChangeLog(); return false; });

    $('button,input[type="submit"]').not('.tablinks').addClass('modern-button');

    $("div:contains('Kontaktfilter:')").last().html('<b>' + $("div:contains('Kontaktfilter:')").last().html() + '</b>');

    $("div:contains('Bereich voll anzeigen')").last().css('width', '100%');

    $('div b:contains("KOMMENTAR:")').parent().addClass('commentOutput');

    var reportInfo = $('h1:contains("Knuddels.de - Meldesystem - Meldung ")')?.text().replace('Knuddels.de - Meldesystem - Meldung ', '');

    if(reportInfo)
         $('#header').html('<br>Knuddels - Meldesystem<div id="reportInfo">Meldung: ' + reportInfo + '</div>');
    else
         $('#header').html('<br>Knuddels - Meldesystem');

    $('hr').each(function () {
       $(this).nextUntil('hr').wrapAll('<div class="memberWrapper"></div>');
    });

    if(/ac_start.pl/.test(window.location.href))
    {
        $('b:contains("Deine letzten Meldungen:")').prev().nextUntil('hr').wrapAll('<div class="memberWrapper"></div>');

        if(!$('b:contains("Du hast momentan keine offene Meldung.")').parent().hasClass('memberWrapper'))
          $('b:contains("Du hast momentan keine offene Meldung.")').nextUntil('.memberWrapper').prev().wrapAll('<div class="memberWrapper"></div>');
    }
    else if(/ac_viewcase.pl/.test(window.location.href) || /ac_editcase.pl/.test(window.location.href) || /ac_overview.pl/.test(window.location.href))
    {
        if(!$('h3').first().parent().hasClass('reportInfo'))
        {
          $('h3').first().nextUntil('.memberWrapper').prev().wrapAll('<div class="memberWrapper reportInfo"></div>');

          $('.reportInfo').before('<br>');
          $('.reportInfo').after('<br>');
        }
        // Die Typzeile besitzt native Spalten innerhalb der h3; die
        // übrigen Fallfelder haben dieselben Spalten direkt im Rahmen.
        $('.memberWrapper').find('> div, > h3 > div').each(function() {
            if(this.style.width === '140px') $(this).addClass('ac-case-label');
            if(this.style.width === '460px') $(this).addClass('ac-case-value');
        });
    }

    $('hr:not(:first)').replaceWith('<br>');
    $('hr:first').replaceWith('');

    if(/ac_login.pl/.test(window.location.href))
    {
        $('input[type="submit"]').parent().css('width', '100%');
    }

    $('h3:contains("Hinweis")').parent().addClass('memberWrapper');
    $('h3:contains("Hinweis")').parent().css('margin-top', '30px');
    $('div:contains("Momentan ist keine Meldung für dich vorhanden.")').last().addClass('infoMessage');

    $('form[action="ac_login.pl"] div:first')?.addClass('loginForm');

    if(/ac_search.pl/.test(window.location.href))
    {
        var $searchForm = $('form[action="ac_search.pl"]');
        if(!$searchForm.parent().hasClass('memberWrapper'))
        {
            $searchForm.wrapAll('<div class="memberWrapper form"></div>');
            $('.form').after('<br>');
        }
        $searchForm.css({ margin: 'auto', width: '' });
        // Native Feldgruppen erhalten; nur ihre festen Pixelmaße ablösen.
        $searchForm.find('#involvednick, #involvedemail, #excludednick, #channels, #state, #types').each(function() {
            var $column = $(this).parent();
            $column.addClass(this.id === 'types' ? 'ac-search-types' : 'ac-search-value').css({ width: '', float: '' });
            $column.prev('div').addClass('ac-search-label').css({ width: '', float: '' });
        });
        $searchForm.find('#involvementtype, #emailtype, #channeltype, #judgement').parent()
            .addClass('ac-search-relation').css({ width: '', float: '' });
    }


    if(/ac_judgestatistic.pl/.test(window.location.href))
    {
        $('form[action="ac_judgestatistic.pl"]').wrapAll('<div class="memberWrapper form"></div>');
        $('form[action="ac_judgestatistic.pl"]').css('margin', 'auto');
        $('form[action="ac_judgestatistic.pl"]').css('width', '600px');
        $('.memberWrapper:first').after('<br>');
    }

    if(!$('h3:first').hasClass('title'))
    {
        $('h3:first')?.addClass('title');

        $('.form')?.prepend($('.title'));
        $('.form')?.before('<br className="titleBreak">');
    }

  $('.sanction-option').first().parent().css('overflow-x', 'hidden');
  $('.sanction-option').css('max-width', '450px');

  $('span[style*="color: #900"]').addClass("userReported");
  $('span[style*="color: #060"]').addClass("userReporting");

  $('div[style*="background:#eee;"],p[style*="background:#ddd"]').addClass("reportHint");

  // line break for channel history
  $('div:contains("Channel-History")').css('clear', 'both');

  checkPaarCommandVisible();

  setReportLinks();
  addTextFilter();

  // highlight Voluntary members
  highlightVoluntaryMembers();
}
