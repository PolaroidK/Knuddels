// Einstieg: starten, sobald das Wurzelelement der Seite vorhanden ist.
import { start } from './lifecycle.mjs';

if (document.documentElement) start();
else {
  const rootObserver = new MutationObserver(() => {
    if (!document.documentElement) return;
    rootObserver.disconnect(); start();
  });
  rootObserver.observe(document, { childList: true });
}
