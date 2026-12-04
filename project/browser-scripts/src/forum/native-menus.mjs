// Native Menüs im sichtbaren Bereich halten.
import { nativeElements } from './dom.mjs';
import { pageState } from './page-state.mjs';

let menuFrame = null;

export function fitNativeMenus() {
  for (const menu of nativeElements('.markup_panel_popup,#textcolor,.popup_menu')) {
    const style = getComputedStyle(menu), bounds = menu.getBoundingClientRect();
    if (!['absolute', 'fixed'].includes(style.position) || style.visibility === 'hidden' || !bounds.width || !bounds.height) continue;
    const dx = Math.max(12 - bounds.left, Math.min(0, innerWidth - 12 - bounds.right));
    const dy = Math.max(12 - bounds.top, Math.min(0, innerHeight - 12 - bounds.bottom));
    if (dx) menu.style.left = (parseFloat(style.left) || menu.offsetLeft) + dx + 'px';
    if (dy) menu.style.top = (parseFloat(style.top) || menu.offsetTop) + dy + 'px';
  }
}

export function scheduleMenus(event) {
  if (pageState.suspended || menuFrame !== null || (event.type === 'keydown' && !['Enter', ' ', 'Escape'].includes(event.key))) return;
  menuFrame = requestAnimationFrame(() => { menuFrame = null; fitNativeMenus(); });
}

export function cancelMenus() { cancelAnimationFrame(menuFrame); menuFrame = null; }
