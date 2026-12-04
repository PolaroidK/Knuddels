// Automatische Vorgeschichte und EMS-Angaben zur Meldung.
import { buildAetCommentTemplate, getAetCommentSection, isAetCommentTemplate, replaceAetCommentSection } from './aet-comment.mjs';
import { baseVariables, caseAnalysis } from './case-context.mjs';

// Abrufzustand gehört genau zur geöffneten Meldung, Person und Suche.
var caseLookup = { key: '', result: null, controller: null, promise: null };

export function getCaseLookupContext()
{
    var nick = baseVariables.reportedUser || '';
    var profile = caseAnalysis.selectReported(caseAnalysis.readProfiles(document, location.href), { nick });
    var year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(new Date()));
    return { profile, year, id: new URL(location.href).searchParams.get('id') || baseVariables.reportID,
      key: [location.href, caseAnalysis.normalize(nick), profile?.emailSearchUrl,
      profile?.nickSearchUrl, year].join('|') };
}

export function getReportedAEHistory()
{
    var context = getCaseLookupContext();
    if(caseLookup.key !== context.key)
    {
        caseLookup.controller?.abort();
        var controller = new AbortController();
        var state = { key: context.key, result: null, controller, promise: null };
        caseLookup = state;
        state.promise = caseAnalysis.analyze({ document, url: location.href, nick: baseVariables.reportedUser,
          currentId: context.id, signal: controller.signal, year: context.year })
          .then(function(result) {
            if(caseLookup !== state || getCaseLookupContext().key !== state.key) return null;
            state.result = result;
            applyCaseAnalysis(result);
            return result;
          }).catch(function(error) {
            if(error.name === 'AbortError' || caseLookup !== state) return null;
            var result = caseAnalysis.summarize([], { nick: baseVariables.reportedUser, email: context.profile?.email,
              adminNotes: caseAnalysis.readAdminHistory(document, location.href, baseVariables.reportedUser),
              currentId: context.id, year: context.year, issues: ['Auswertung nicht vollständig möglich.'] });
            state.result = result;
            applyCaseAnalysis(result);
            return result;
          });
    }
    var initial = caseAnalysis.summarize([], { nick: baseVariables.reportedUser,
      adminNotes: caseAnalysis.readAdminHistory(document, location.href, baseVariables.reportedUser),
      email: context.profile?.email, currentId: context.id, year: context.year });
    return caseLookup.result || Object.assign(initial,
      { history: /^Aus den angezeigten Admin\s?comments:/i.test(initial.history) ? initial.history : 'Vorgeschichte wird geprüft …',
        emsText: context.profile?.email ? 'EMS wird automatisch geprüft …' : 'Nicht möglich - keine E-Mail' });
}

export function registerAutomaticCaseFields()
{
    $('#content textarea[name="comment"]').filter(function() { return !$(this).closest('.modal').length; }).each(function() {
        var $area = $(this);
        if(!isAetCommentTemplate($area.val()) || $area.data('caseAnalysisFields')) return;
        var expected = getReportedAEHistory();
        var generated = buildAetCommentTemplate(expected);
        var fields = {};
        [['numberLine', 'AE-Verstoßnummer', 'EMS-Kontrolle'],
         ['emsText', 'EMS-Kontrolle', 'Nickbezogene Vorverstöße und Sanktionen (AE)'],
         ['history', 'Nickbezogene Vorverstöße und Sanktionen (AE)', 'Verstoß dieser Meldung']].forEach(function(entry) {
            var actual = getAetCommentSection($area.val(), entry[1], entry[2]);
            var automatic = getAetCommentSection(generated, entry[1], entry[2]);
            // Nur die exakt bekannte alte automatische Unbekannt-Zeile
            // ablösen. Eigene Zahlen und Ergänzungen bleiben unverändert.
            if(entry[0] === 'numberLine' && /^\[JAHRESNUMMER\]\. in \d{4}$/.test(automatic)
                && actual === automatic + '\n\n[NICHT VOLLSTÄNDIG ERMITTELT] Vorverstöße des Nicks vor aktuellem Jahr') {
                $area.val(replaceAetCommentSection($area.val(), entry[1], entry[2], automatic));
                actual = automatic;
            }
            // Wiederhergestellte oder manuell geänderte Felder werden nicht
            // nachträglich zu automatisch verwalteten Feldern erklärt.
            if(actual === automatic) fields[entry[0]] = actual;
        });
        $area.data('caseAnalysisFields', fields);
    });
}

function applyCaseAnalysis(result)
{
    $('#content textarea[name="comment"]').each(function() {
        var $area = $(this), fields = $area.data('caseAnalysisFields');
        if(!fields || $area.closest('.modal').length) return;
        var original = $area.val(), updated = original;
        var area = $area[0], start = area.selectionStart, end = area.selectionEnd, direction = area.selectionDirection, scroll = area.scrollTop;
        // Cursor und Auswahl bleiben bei derselben Textstelle.
        var move = function(position, before, after) {
            var prefix = 0, suffix = 0, shorter = Math.min(before.length, after.length);
            while(prefix < shorter && before[prefix] === after[prefix]) prefix++;
            while(suffix < shorter - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
            if(position >= before.length - suffix) return position + after.length - before.length;
            return Math.min(position, Math.max(prefix, after.length - suffix));
        };
        [['numberLine', 'AE-Verstoßnummer', 'EMS-Kontrolle'],
         ['emsText', 'EMS-Kontrolle', 'Nickbezogene Vorverstöße und Sanktionen (AE)'],
         ['history', 'Nickbezogene Vorverstöße und Sanktionen (AE)', 'Verstoß dieser Meldung']].forEach(function(entry) {
            if(result[entry[0]] === undefined || fields[entry[0]] === undefined) return;
            var actual = getAetCommentSection(updated, entry[1], entry[2]);
            if(actual !== fields[entry[0]]) { delete fields[entry[0]]; return; }
            var previous = updated;
            updated = replaceAetCommentSection(updated, entry[1], entry[2], result[entry[0]]);
            start = move(start, previous, updated); end = move(end, previous, updated);
            fields[entry[0]] = result[entry[0]];
        });
        if(updated !== original) {
            $area.val(updated);
            area.setSelectionRange(start, end, direction);
            area.scrollTop = scroll;
            $area.trigger('input');
        }
    });
}

export function loadReportedEmsControl(done)
{
    getReportedAEHistory();
    registerAutomaticCaseFields();
    var state = caseLookup;
    state.promise?.then(function(result) {
        if(result && caseLookup === state && getCaseLookupContext().key === state.key) done?.(result.emsText);
    });
}

export function bindCaseLookupLifecycle() {
  window.addEventListener('pagehide', function() { caseLookup.controller?.abort(); });
  window.addEventListener('pageshow', function(event) {
      if(!event.persisted) return;
      // Die abgebrochene Auswertung nach Browser-Rückkehr neu starten.
      caseLookup.key = '';
      if($('#content textarea[name="comment"]').filter(function() { return $(this).data('caseAnalysisFields'); }).length)
          getReportedAEHistory();
  });
  window.addEventListener('popstate', function() { caseLookup.controller?.abort(); caseLookup.key = ''; });
}
