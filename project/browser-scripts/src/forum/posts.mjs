// Beiträge, Profilangaben und Wichtig-Markierungen einbinden.
import { element, nativeElements, ui } from './dom.mjs';
import { importantButton, updateImportant } from './marks.mjs';
import { nativeFlags } from './native-flags.mjs';
import { store } from './preferences.mjs';

const posts = new WeakSet();

export function enhancePosts() {
  for (const header of nativeElements('#body_col tr[id^="Post"]')) {
    if (!/^Post[1-9]\d*$/.test(header.id) || posts.has(header)) continue;
    const table = header.closest('table');
    if (!table || ![...table.rows].some(row => [...row.cells].some(cell => cell.classList.contains('post-content')))) continue;
    posts.add(header); table.classList.add('pf-post'); header.classList.add('pf-post-header');
    const authors = nativeElements('td.author-content', table);
    const author = authors.find(cell => cell.classList.contains('mblwide')) || authors[0];
    if (author) {
      author.classList.add('pf-author');
      if (author.parentElement.cells.length === 1) author.parentElement.classList.add('pf-author-row');
      for (const duplicate of authors) if (duplicate !== author) duplicate.classList.add('pf-author-duplicate');
      const info = author.querySelector(':scope > .fr');
      if (info) {
        const detail = element('details', 'pf-profile-info'); detail.append(ui('summary', '', 'Profilangaben'), info); author.append(detail);
      }
    }
    for (const [divider, signature] of [...table.querySelectorAll('.pf-content-body > hr.signature')]
      .map(divider => [divider, divider.nextElementSibling])) {
      if (!signature?.matches('div.signature')) continue;
      const details = element('details', 'pf-signature'); signature.before(details); details.append(ui('summary', '', 'Signatur anzeigen'), signature);
      divider.hidden = true;
    }
  }
  const [editor] = nativeElements('#texteditor');
  if (editor) editor.closest('table')?.classList.add('pf-editor');
  // Nur ausdrücklich vom Forum als neu bezeichnete Beiträge hervorheben.
  for (const post of nativeElements('table.pf-post')) {
    const [header] = nativeElements('.pf-post-header', post);
    if (!header) continue;
    const id = header.id.slice(4);
    const meta = header.querySelector('.fblock') || header.cells[0];
    meta?.classList.add('pf-post-meta');
    let ownImportant = header.querySelector('[data-pf-important-post]');
    if (!ownImportant && meta) { ownImportant = importantButton(id, true); meta.append(ownImportant); }
    if (ownImportant) updateImportant(ownImportant);
    post.classList.toggle('pf-post-important', store.preferences.importantPosts.includes(id));
    for (const [selector, label] of [['[id^="menu_control_p"][onclick]', 'Teilen'], ['a[title="Melden"]', 'Melden']]) {
      for (const control of header.querySelectorAll(selector)) {
        control.classList.add('pf-header-action');
        control.setAttribute('aria-label', label === 'Teilen' ? 'Beitrag teilen' : label);
        if (!control.textContent.trim()) control.append(ui('span', 'pf-header-action-label', label));
      }
    }
    const flags = nativeFlags(header);
    post.classList.toggle('pf-new-post', flags.unread === true);
    if (flags.unread === true && !header.querySelector('[data-pf-new-label]')) {
      const label = ui('span', 'pf-new-label', 'Neu'); label.dataset.pfNewLabel = ''; meta?.prepend(label);
    }
    if (flags.unread !== true) header.querySelector('[data-pf-new-label]')?.remove();
  }
}
