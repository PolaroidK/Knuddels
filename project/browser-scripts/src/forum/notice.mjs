// Hinweiszeile der Forum-Oberfläche.
import { ui } from './dom.mjs';

let notice = null;

export function createNotice() {
  notice = ui('div', 'pf-notice'); notice.setAttribute('role', 'status'); notice.setAttribute('aria-live', 'polite');
  return notice;
}

export function say(text) { if (notice) notice.textContent = text; }
