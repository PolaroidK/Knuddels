// Themenliste gruppieren, filtern und sortieren.
import { button, element, ui } from './dom.mjs';
import { bookmark, importantButton, rememberTitle, updateBookmark, updateImportant } from './marks.mjs';
import { model } from './model.mjs';
import { nativeFlags } from './native-flags.mjs';
import { store } from './preferences.mjs';

const tableContexts = new WeakMap(), rowContexts = new WeakMap(), contexts = new Set();
export const topicCells = '.topicsubject, .alt-topicsubject, .new-topicsubject, .alt-new-topicsubject';

function listContext(table) {
  if (tableContexts.has(table)) return tableContexts.get(table);
  const wrapper = element('section', 'pf-topic-section'); table.before(wrapper);
  const toolbar = ui('div', 'pf-list-toolbar');
  const filters = element('div', 'pf-filters'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Themen dieser Seite filtern');
  const search = element('input', 'pf-search'); search.type = 'search'; search.placeholder = 'Themen dieser Seite durchsuchen …'; search.setAttribute('aria-label', 'Themen dieser Seite durchsuchen');
  const sort = element('select', 'pf-sort'); sort.setAttribute('aria-label', 'Geladene Themen sortieren');
  for (const [value, label] of [['focus', 'Wichtig & neu zuerst'], ['native', 'Reihenfolge des Forums'], ['latest', 'Letzte Aktivität'], ['replies', 'Meiste Antworten']]) {
    const option = element('option', '', label); option.value = value; sort.append(option);
  }
  const announcementTitle = ui('h2', 'pf-section-title', 'Aktuelle Ankündigungen');
  const announcementTable = element('table', 'pf-topic-table pf-announcements');
  const announcementBody = element('tbody'); announcementTable.append(announcementBody);
  const pinned = element('details', 'pf-pinned'); pinned.open = true;
  const summary = ui('summary', '', 'Angeheftete Themen'); pinned.append(summary);
  const pinnedTable = element('table', 'pf-topic-table'); const pinnedBody = element('tbody'); pinnedTable.append(pinnedBody); pinned.append(pinnedTable);
  const discussionTitle = ui('h2', 'pf-section-title', 'Diskussionen');
  const empty = ui('p', 'pf-empty', 'Keine passenden Themen auf dieser Seite.'); empty.hidden = true;
  const info = ui('p', 'pf-list-info'); info.setAttribute('aria-live', 'polite');
  const context = { wrapper, table, entries: [], filter: 'all', search, sort, filters, announcementTitle, announcementTable, announcementBody, pinned, summary, pinnedBody, discussionTitle, empty, info };
  for (const [value, label] of [['all', 'Alle Themen'], ['unread', 'Ungelesen'], ['important', 'Wichtig'], ['saved', 'Lokal gemerkt']]) {
    const control = button(label, () => { context.filter = value; updateList(context); }, 'pf-filter'); control.dataset.filter = value; filters.append(control);
  }
  toolbar.append(filters, sort, search);
  table.classList.add('pf-topic-table');
  // Kopfzeile samt nativen Sortierlinks erreichbar erhalten.
  const originalHeader = [...table.rows].find(row => row.querySelector('th, .tdheader') && !row.querySelector(topicCells));
  if (originalHeader) {
    const options = element('details', 'pf-native-sort'); options.append(ui('summary', '', 'Sortierung im Forum für alle Seiten'));
    const optionsTable = element('table'); optionsTable.append(element('tbody')); optionsTable.tBodies[0].append(originalHeader); options.append(optionsTable); wrapper.append(options);
  }
  wrapper.prepend(toolbar, announcementTitle, announcementTable, pinned, discussionTitle, table, empty, info);
  search.addEventListener('input', () => updateList(context)); sort.addEventListener('change', () => updateList(context));
  for (const target of [table, pinnedTable, announcementTable]) tableContexts.set(target, context);
  contexts.add(context); return context;
}

export function enhanceRow(row, cell) {
  const link = cell.querySelector('h1 a'); const id = link && model.topicId(link.getAttribute('href'), location.href);
  if (!id) return;
  const context = rowContexts.get(row) || listContext(row.closest('table'));
  let entry = context.entries.find(value => value.row === row);
  if (!entry) {
    const bookmarkCell = element('td', 'pf-save-cell'); const control = bookmark(id), important = importantButton(id); bookmarkCell.append(important, control); row.append(bookmarkCell);
    const labels = ui('span', 'pf-tags');
    const heading = cell.querySelector('h1'); if (heading) heading.before(labels); else cell.prepend(labels);
    const stats = ui('div', 'pf-stats'); cell.append(stats);
    entry = { row, cell, link, id, labels, stats, control, important, order: context.entries.length };
    context.entries.push(entry); rowContexts.set(row, context);
    row.classList.add('pf-topic-row'); cell.classList.add('pf-topic-subject');
    for (const part of row.cells) {
      if (/^(?:alt-)?(?:new-)?newintopic\b/.test(part.className)) part.classList.add('pf-status-cell');
      if (/^(?:alt-)?(?:new-)?topicicon\b/.test(part.className)) part.classList.add('pf-icon-cell');
      if (/^(?:alt-)?(?:new-)?topicreplies\b/.test(part.className)) part.classList.add('pf-replies-cell');
      if (/^(?:alt-)?(?:new-)?topicviews\b/.test(part.className)) part.classList.add('pf-views-cell');
      if (/^(?:alt-)?(?:new-)?topictime\b/.test(part.className)) part.classList.add('pf-latest-cell');
    }
  }
  entry.id = id; entry.control.dataset.pfBookmark = id; entry.important.dataset.pfImportant = id;
  entry.flags = nativeFlags(row);
  entry.title = link.textContent.trim();
  entry.replies = Number(row.querySelector('.pf-replies-cell')?.textContent.replace(/\([^)]*\)/g, '').replace(/\D/g, '') || 0);
  entry.time = model.date(row.querySelector('.pf-latest-cell .date')?.textContent || '');
  const labels = [];
  if (entry.flags.unread === true) labels.push('Neu');
  if (entry.flags.locked) labels.push('Geschlossen');
  if (entry.labels.textContent !== labels.join(' · ')) entry.labels.textContent = labels.join(' · ');
  const replyText = row.querySelector('.pf-replies-cell')?.textContent.trim();
  const viewText = row.querySelector('.pf-views-cell')?.textContent.trim();
  const statsText = [replyText !== undefined ? replyText + ' Antworten' : '', viewText !== undefined ? viewText + ' Aufrufe' : ''].filter(Boolean).join(' · ');
  if (entry.stats.textContent !== statsText) entry.stats.textContent = statsText;
  row.classList.toggle('pf-unread', entry.flags.unread === true);
}

function updateList(context) {
  const entries = context.entries.filter(entry => entry.row.isConnected);
  context.entries = entries;
  const query = model.fold(context.search.value.trim());
  let shown = 0;
  for (const entry of entries) {
    const ownImportant = store.preferences.important.includes(entry.id);
    entry.isImportant = ownImportant || entry.flags.announcement || entry.flags.pinned;
    const match = (!query || model.fold(entry.title).includes(query)) && (context.filter !== 'unread' || entry.flags.unread === true)
      && (context.filter !== 'important' || entry.isImportant)
      && (context.filter !== 'saved' || store.preferences.bookmarks.includes(entry.id));
    entry.row.hidden = !match; if (match) shown++;
    entry.row.classList.toggle('pf-priority', ownImportant); updateBookmark(entry.control); updateImportant(entry.important);
    const labels = [ownImportant ? 'Für dich wichtig' : '', entry.flags.unread === true ? 'Neu' : '', entry.flags.locked ? 'Geschlossen' : ''].filter(Boolean).join(' · ');
    if (entry.labels.textContent !== labels) entry.labels.textContent = labels;
  }
  const groups = [[], [], []];
  for (const entry of entries) groups[entry.flags.announcement ? 0 : entry.flags.pinned ? 1 : 2].push(entry);
  const discussionBody = context.table.tBodies[0] || context.table.appendChild(element('tbody'));
  for (const [index, group] of groups.entries()) {
    group.sort((a, b) => context.sort.value === 'focus' ? model.priorityRank(b.flags, store.preferences.important.includes(b.id)) - model.priorityRank(a.flags, store.preferences.important.includes(a.id)) || a.order - b.order
      : context.sort.value === 'replies' ? b.replies - a.replies || a.order - b.order
      : context.sort.value === 'latest' && a.time !== null && b.time !== null ? b.time - a.time || a.order - b.order : a.order - b.order);
    const target = [context.announcementBody, context.pinnedBody, discussionBody][index];
    for (let i = 0; i < group.length; i++) {
      if (target.children[i] !== group[i].row) target.insertBefore(group[i].row, target.children[i] || null);
    }
  }
  const hasVisible = group => group.some(entry => !entry.row.hidden);
  context.announcementTitle.hidden = context.announcementTable.hidden = !hasVisible(groups[0]);
  context.pinned.hidden = !hasVisible(groups[1]);
  const pinnedNew = groups[1].filter(entry => entry.flags.unread === true).length;
  const summary = `Angeheftete Themen (${groups[1].length})${pinnedNew ? ' · ' + pinnedNew + ' mit neuen Beiträgen' : ''}`;
  if (context.summary.textContent !== summary) context.summary.textContent = summary;
  // Nur bei einem neuen Anlass öffnen; bewusstes Einklappen bleibt erhalten.
  const openReason = [context.filter === 'all' ? '' : context.filter, query, ...groups[1].filter(entry => entry.flags.unread === true || store.preferences.important.includes(entry.id)).map(entry => entry.id).sort()].join('\n').trim();
  if (openReason && openReason !== context.openReason) context.pinned.open = true;
  context.openReason = openReason;
  // Nicht zuordenbare native Zeilen nicht als Folge eines lokalen Filters verstecken.
  const hasUnknownRows = [...discussionBody.rows].some(row => !entries.some(entry => entry.row === row));
  context.discussionTitle.hidden = !hasVisible(groups[2]) && !hasUnknownRows;
  context.table.hidden = !hasVisible(groups[2]) && !hasUnknownRows; context.empty.hidden = shown !== 0 || hasUnknownRows;
  for (const control of context.filters.children) {
    const value = control.dataset.filter;
    const count = value === 'unread' ? entries.filter(entry => entry.flags.unread === true).length : value === 'important' ? entries.filter(entry => entry.isImportant).length
      : value === 'saved' ? entries.filter(entry => store.preferences.bookmarks.includes(entry.id)).length : entries.length;
    const text = ({ all: 'Alle Themen', unread: 'Ungelesen', important: 'Wichtig', saved: 'Lokal gemerkt' })[value] + ' (' + count + ')';
    if (control.textContent !== text) control.textContent = text;
    control.setAttribute('aria-pressed', String(context.filter === value));
  }
  const info = `${shown} von ${entries.length} Themen dieser Seite.${hasUnknownRows ? ' Weitere native Zeilen bleiben sichtbar.' : ''}`;
  if (context.info.textContent !== info) context.info.textContent = info;
}

export function updateLists() {
  for (const context of contexts) {
    if (context.wrapper.isConnected) updateList(context); else contexts.delete(context);
  }
}

// Titel markierter Themen für die Sammlung merken.
export function rememberListedTitles() {
  let changed = false;
  for (const context of contexts) for (const entry of context.entries) {
    if (store.preferences.bookmarks.includes(entry.id) || store.preferences.important.includes(entry.id)) changed = rememberTitle(entry.id) || changed;
  }
  return changed;
}
