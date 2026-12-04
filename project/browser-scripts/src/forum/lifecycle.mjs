// Start, Seitenwechsel und Browser-Rückkehr.
import { cancelPendingRefresh, createChangeWatcher } from './change-watcher.mjs';
import { markAllContents } from './content-contrast.mjs';
import { cancelMenus, scheduleMenus } from './native-menus.mjs';
import { observe, setObserver, stopObserving, withoutObservation } from './observation.mjs';
import { refreshPage, updateMarks } from './page.mjs';
import { pageState } from './page-state.mjs';
import { reloadPreferences, store } from './preferences.mjs';
import { hasShell, updateThemeSelection } from './shell.mjs';
import { attachStyle, detachStyle } from './style.mjs';
import { applyTheme, media, showTheme } from './theme.mjs';
import { abortThreadResolution } from './thread-identity.mjs';

let bootTimer = null;

function refresh() {
  if (!pageState.suspended) withoutObservation(refreshPage);
}

function refreshAll() { markAllContents(); refresh(); }

function initialize() {
  if (pageState.initialized || document.readyState === 'loading') return;
  pageState.initialized = true;
  document.removeEventListener('readystatechange', initialize);
  try { refresh(); if (document.body) observe(); }
  finally {
    clearTimeout(bootTimer); delete pageState.page.dataset.pfLoading;
    if (!hasShell()) { detachStyle(); delete pageState.page.dataset.polaroidForum; }
  }
}

function suspend() {
  pageState.suspended = true; stopObserving(); abortThreadResolution(); cancelPendingRefresh(); cancelMenus();
}

function resume() {
  if (!pageState.suspended) return;
  pageState.suspended = false; markAllContents();
  if (reloadPreferences()) {
    updateThemeSelection();
    if (hasShell()) applyTheme();
  }
  refresh(); if (hasShell()) withoutObservation(updateMarks); observe();
}

export function start() {
  const page = document.documentElement;
  pageState.page = page;
  setObserver(createChangeWatcher(refresh));
  showTheme();
  page.dataset.pfLoading = '';
  attachStyle();
  // Bei einem stockenden oder unbekannten Seitenaufbau bleibt der Inhalt erreichbar.
  bootTimer = setTimeout(() => { delete page.dataset.pfLoading; }, 2000);
  window.__polaroidExtendedForum = { refresh: refreshAll };
  if (document.readyState === 'loading') {
    // Der DOM ist vor verzögerten defer-/Modulscripts vollständig verfügbar.
    document.addEventListener('readystatechange', initialize);
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  }
  else initialize();
  document.addEventListener('click', scheduleMenus); document.addEventListener('keydown', scheduleMenus);
  media.addEventListener('change', () => { if (store.preferences.theme === 'system' && hasShell()) applyTheme(); });
  window.addEventListener('hashchange', () => { if (!/^#Post\d+$/.test(location.hash)) refreshAll(); });
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
}
