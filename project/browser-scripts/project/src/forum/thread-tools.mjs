// Themenwerkzeuge und Sprungziele der Themenansicht.
import { nativeElements, ui } from './dom.mjs';
import { bookmark, importantButton, updateThreadBookmark } from './marks.mjs';
import { threadIdentity } from './thread-identity.mjs';

function threadToolbar() {
  let tools = document.getElementById('pf-thread-tools');
  if (tools) return tools;
  const body = document.getElementById('body_col');
  if (!body) return;
  tools = ui('div', 'pf-thread-tools'); tools.id = 'pf-thread-tools';
  const [actions] = nativeElements('.pf-action-group', body);
  if (actions) actions.append(tools); else body.prepend(tools);
  return tools;
}

export function enhancePostJumps() {
  for (const [kind, marker, label] of [['new', 'pf-new-post', 'Zum ersten neuen Beitrag'], ['important', 'pf-post-important', 'Zum ersten wichtigen Beitrag']]) {
    const target = document.querySelector(`.${marker} .pf-post-header`);
    const id = `pf-first-${kind}-link`;
    let jump = document.getElementById(id);
    if (target && !jump) {
      jump = ui('a', 'pf-jump', label); jump.id = id;
      threadToolbar()?.append(jump);
    }
    if (jump) { jump.hidden = !target; if (target) jump.href = '#' + target.id; }
  }
}

export function enhanceThreadBookmark() {
  if (new URL(location.href).searchParams.get('ubb') !== 'showflat' || document.getElementById('pf-thread-bookmark')) return;
  // Die interne Main-Kennung und die erste Beitragsnummer einer Folgeseite
  // sind keine Themenstartnummer. Unbekannte Zuordnung erst auf Nutzeraktion laden.
  const identity = threadIdentity(), id = identity.id;
  if (!id && !identity.firstUrl) return;
  const control = bookmark(id, true); control.id = 'pf-thread-bookmark'; control.classList.add('pf-thread-bookmark');
  const important = importantButton(id, false, true); important.id = 'pf-thread-important'; important.textContent = 'Wichtig'; important.classList.add('pf-thread-bookmark');
  threadToolbar()?.prepend(control, important);
  updateThreadBookmark();
}
