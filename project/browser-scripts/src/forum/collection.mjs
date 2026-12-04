// Lokale Sammlung gemerkter und wichtiger Themen anzeigen.
import { button, element, ui } from './dom.mjs';
import { marksChanged, save, store } from './preferences.mjs';

let collection = null, collectionButton = null;

export function createCollectionButton() {
  collectionButton = button('', showCollection, 'pf-button pf-collection-button');
  updateCollectionCount();
  return collectionButton;
}

export function updateCollectionCount() {
  if (collectionButton) collectionButton.textContent = 'Gemerkte Themen (' + store.preferences.bookmarks.length + ')';
}

function showCollection() {
  if (!collection) {
    collection = ui('dialog', 'pf-collection'); collection.setAttribute('aria-labelledby', 'pf-collection-title');
    collection.addEventListener('close', () => collectionButton?.focus()); document.querySelector('.pf-shell').append(collection);
  }
  collection.replaceChildren();
  const header = element('div', 'pf-collection-header'), heading = element('h2', '', 'Deine Sammlung'); heading.id = 'pf-collection-title';
  const close = button('Schließen', () => collection.close()); header.append(heading, close); collection.append(header);
  for (const [key, label, post] of [['bookmarks', 'Gemerkte Themen', false], ['important', 'Wichtige Themen', false], ['importantPosts', 'Wichtige Beiträge', true]]) {
    const section = element('section'), title = element('h3', '', label + ' (' + store.preferences[key].length + ')'); section.append(title);
    if (!store.preferences[key].length) section.append(element('p', 'pf-collection-empty', 'Noch keine Einträge.'));
    const list = element('ul');
    for (const id of store.preferences[key]) {
      const item = element('li'), link = element('a', '', store.preferences.titles[id] || (post ? 'Beitrag ' : 'Thema ') + id);
      link.href = '/ubbthreads.php?ubb=showflat&Number=' + id + (post ? '#Post' + id : '');
      if (post && store.preferences.titles[id]) link.append(element('span', '', ' · Beitrag ' + id));
      const remove = button('Entfernen', () => {
        store.preferences[key] = store.preferences[key].filter(value => value !== id); save();
        marksChanged(); showCollection();
      });
      remove.setAttribute('aria-label', label + ': Eintrag entfernen'); item.append(link, remove); list.append(item);
    }
    section.append(list); collection.append(section);
  }
  if (!collection.open) collection.showModal();
}
