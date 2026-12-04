// Eigene Änderungen von der Beobachtung der Seite ausnehmen.
import { pageState } from './page-state.mjs';

let observer = null;

export function setObserver(value) { observer = value; }

export function observe() {
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['src', 'title', 'href', 'class', 'style'] });
}

export function stopObserving() { observer.disconnect(); }

export function withoutObservation(action) {
  stopObserving();
  try { action(); }
  finally { if (pageState.initialized && !pageState.suspended && document.body) observe(); }
}
