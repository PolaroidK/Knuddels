// Themenstart der geöffneten Seite eindeutig zuordnen.
import { nativeElements } from './dom.mjs';
import { model } from './model.mjs';
import { say } from './notice.mjs';
import { pageState } from './page-state.mjs';
import { store } from './preferences.mjs';

let threadResolution = null, threadAbort = null;

export function abortThreadResolution() { threadAbort?.abort(); }

export function threadIdentity() {
  const [mainField] = nativeElements('input[name="Main"]');
  const main = mainField?.value;
  const [reply] = nativeElements('#body_col .major-button[onclick*="ubb=newreply"]');
  const replyAction = reply?.getAttribute('onclick');
  const replyUrl = replyAction?.match(/location\.href\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const replyId = model.topicId(replyUrl?.replace(/([?&])ubb=newreply(?=&|$)/, '$1ubb=showflat'), location.href);
  const [pageNumber] = nativeElements('.pagination .page-cur');
  const currentPage = pageNumber?.textContent.trim();
  const firstControl = nativeElements('.pagination [onclick]').find(node => node.title === 'Gehe zur Seite 1');
  const firstUrl = firstControl?.getAttribute('onclick')?.match(/location\.href\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const id = replyId || store.preferences.roots[main] || ((!currentPage || currentPage === '1') ? model.topicId(document.querySelector('meta[property="og:url"]')?.content, location.href) : null);
  return { main, id, firstUrl };
}

export async function resolveThreadId(control) {
  const identity = threadIdentity();
  let id = identity.id;
  if (!id) {
    const first = identity.firstUrl && new URL(identity.firstUrl, location.href);
    if (!first || !model.topicId(first.href, location.href) || first.searchParams.get('page') !== '1') { say('Bitte öffne den Themenanfang zum Markieren.'); return null; }
    control.disabled = true; say('Themenanfang wird zugeordnet …');
    try {
      if (!threadResolution) threadResolution = (async () => {
        threadAbort = new AbortController(); const timeout = setTimeout(() => threadAbort?.abort(), 8000);
        try {
          const response = await fetch(first.href, { credentials: 'same-origin', signal: threadAbort.signal });
          if (!response.ok || new URL(response.url).origin !== location.origin) throw new Error('Kein Themenanfang');
          const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
          const rootId = model.topicId(parsed.querySelector('meta[property="og:url"]')?.content, location.href);
          if (!rootId || parsed.querySelector('input[name="Main"]')?.value !== identity.main || !parsed.querySelector('tr[id="Post' + rootId + '"]')) throw new Error('Unbekannte Zuordnung');
          return rootId;
        } finally { clearTimeout(timeout); threadAbort = null; }
      })();
      id = await threadResolution;
    } catch { threadResolution = null; if (!pageState.suspended) say('Themenanfang konnte nicht geladen werden. Bitte erneut versuchen.'); return null; }
    finally { control.disabled = false; }
  }
  if (pageState.suspended || !control.isConnected) return null;
  if (/^[1-9]\d{0,14}$/.test(identity.main || '')) store.preferences.roots[identity.main] = id;
  const bookmarkControl = document.querySelector('#pf-thread-bookmark'), importantControl = document.querySelector('#pf-thread-important');
  if (bookmarkControl) bookmarkControl.dataset.pfBookmark = id;
  if (importantControl) importantControl.dataset.pfImportant = id;
  return id;
}
