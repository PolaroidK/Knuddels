// Eigenes Stylesheet und eingebettetes Forum-Symbol.
import { pageState } from './page-state.mjs';

const stylesheet = /*__BROWSER_SCRIPTS_FORUM_CSS__*/ "";
export const forumIcon = /*__BROWSER_SCRIPTS_FORUM_ICON__*/ "";
const style = document.createElement('style');
style.id = 'polaroid-forum-style'; style.textContent = stylesheet;

export function attachStyle() {
  if (!style.isConnected) (document.head || pageState.page).append(style);
}

export function detachStyle() { style.remove(); }
