// Kopieren mit bestätigtem Erfolg und Hinweis über Seitenwechsel.
import { getAetAdminCommentStorageKey } from './aet-comment.mjs';
import { baseVariables } from './case-context.mjs';
import { showModernToast } from './dialogs.mjs';

// letzter Ausweg, wenn navigator.clipboard nicht darf
function fallbackCopy(text)
{
    var $temp = $('<textarea>').val(text).css({ position: 'fixed', top: '-1000px', opacity: 0 }).appendTo('body');

    $temp[0].select();

    var copied = false;

    try { copied = document.execCommand('copy'); }
    catch(error) { copied = false; }

    $temp.remove();

    return copied;
}

// Der Kopierhinweis soll den nativen Seitenwechsel überleben. Die lokale
// Kopie hilft zusätzlich, wenn Oryven die Folgeseite in einer neuen Sitzung öffnet.
function saveClipboardToast(notice)
{
    ['sessionStorage', 'localStorage'].forEach(function(storageName) {
        try { window[storageName].setItem('acClipboardToast', JSON.stringify(notice)); }
        catch(error) { /* Kopieren bleibt auch ohne verfügbaren Speicher möglich. */ }
    });
}

function readClipboardToast(storageName)
{
    try
    {
        var notice = JSON.parse(window[storageName].getItem('acClipboardToast'));
        if(!notice)
            return null;
        if(typeof notice.id !== 'string' || typeof notice.text !== 'string'
            || typeof notice.successMessage !== 'string'
            || !['pending', 'success', 'error'].includes(notice.status)
            || !Number.isFinite(notice.saved) || notice.saved > Date.now()
            || Date.now() - notice.saved > 120000)
        {
            window[storageName].removeItem('acClipboardToast');
            return null;
        }
        return notice;
    }
    catch(error) { return null; }
}

function clearClipboardToast(notice)
{
    ['sessionStorage', 'localStorage'].forEach(function(storageName) {
        try
        {
            if(readClipboardToast(storageName)?.id === notice.id)
                window[storageName].removeItem('acClipboardToast');
        }
        catch(error) { /* Ein gesperrter Speicher darf den Hinweis nicht verhindern. */ }
    });
}

function showClipboardToast(text, successMessage, status, compact)
{
    var preview = $('<div>').text(text).html();
    var message = $('<div>').text(successMessage).html();
    if(status === 'success')
        showModernToast(compact ? message : message + '<br><br><span class="clipboardPreview">' + preview + '</span>', compact ? 3500 : 7000);
    else if(compact)
        showModernToast((status === 'error' ? 'Kopieren fehlgeschlagen.' : 'Kopieren beim Seitenwechsel nicht bestätigt.')
            + ' Bitte den Zwischenablagezugriff prüfen und erneut „Eingaben übernehmen“ wählen.', 8000);
    else
        showModernToast((status === 'error' ? '<b>Kopieren fehlgeschlagen</b>'
                        : '<b>Kopieren beim Seitenwechsel nicht bestätigt</b>')
                      + ' – bitte manuell übernehmen (ein Klick markiert alles):'
                      + '<br><br><span class="clipboardPreview clipboardFallback">' + preview + '</span>', 20000);
}

export function restoreClipboardToast()
{
    var notice = readClipboardToast('sessionStorage');
    var localNotice = readClipboardToast('localStorage');
    // Andere Tabs dürfen den lokalen Hinweis nicht auf einer beliebigen
    // Seite verbrauchen. In einer neuen Sitzung muss der Fall oder die
    // Herkunftsseite passen; im selben Tab genügt der Sitzungsspeicher.
    if(!notice && localNotice && (localNotice.sourceURL === document.referrer
        || (localNotice.reportKey && localNotice.reportKey === getAetAdminCommentStorageKey())))
        notice = localNotice;
    if(!notice)
        return;

    clearClipboardToast(notice);
    if(notice.currentUser !== baseVariables.currentUser)
        return;
    showClipboardToast(notice.text, notice.successMessage, notice.status, notice.compact);
}

// Kopiert in die Zwischenablage und meldet, was tatsächlich passiert ist.
export function copyToClipboard(text, successMessage, options)
{
    successMessage = successMessage ?? 'In die Zwischenablage kopiert.';
    var notice = options?.restoreAfterNavigation ? {
        id: Date.now() + '-' + Math.random().toString(36).slice(2),
        text: options?.compact ? '' : text,
        successMessage: successMessage,
        status: 'pending',
        compact: !!options?.compact,
        saved: Date.now(),
        sourceURL: window.location.href.split('#')[0],
        reportKey: getAetAdminCommentStorageKey(),
        currentUser: baseVariables.currentUser
    } : null;
    if(notice)
        saveClipboardToast(notice);
    else
    {
        // Ein später kopierter Befehl ersetzt den vorherigen Inhalt.
        var previousNotice = readClipboardToast('sessionStorage');
        if(previousNotice)
            clearClipboardToast(previousNotice);
    }

    var reportResult = function(status) {
        if(notice && (readClipboardToast('sessionStorage')?.id === notice.id
            || readClipboardToast('localStorage')?.id === notice.id))
        {
            notice.status = status;
            saveClipboardToast(notice);
        }
        showClipboardToast(text, successMessage, status, options?.compact);
    };

    return new Promise(function(resolve) {
        var finished = false;
        var timer = setTimeout(function() { finish('error'); }, 10000);
        function finish(status) {
            if(finished) return;
            finished = true;
            clearTimeout(timer);
            reportResult(status);
            resolve(status === 'success');
        }
        var onError = function() {
            if(finished) return;
            finish(fallbackCopy(text) ? 'success' : 'error');
        };
        try {
            var result = navigator.clipboard?.writeText(text);
            if(result?.then) result.then(function() { finish('success'); }, onError);
            else onError();
        } catch(error) { onError(); }
    });
}
