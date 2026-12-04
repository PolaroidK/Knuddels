// Forenübersicht kompakt darstellen.
import { nativeElements, ui } from './dom.mjs';

export function enhanceForums() {
  for (const cell of nativeElements('#body_col td.forumtitle')) {
    const row = cell.closest('tr'), table = row.closest('table');
    row.classList.add('pf-forum-row'); table.classList.add('pf-forum-table');
    const columns = [...table.rows].find(item => item.querySelector('.tdheader, th') && !item.querySelector('.category') && !item.querySelector('.forumtitle'));
    if (columns && !columns.querySelector('a, button, [onclick]')) columns.classList.add('pf-forum-columns');
    let stats = 0;
    for (const [index, part] of [...row.cells].entries()) {
      if (part.classList.contains('threadtotal') || part.classList.contains('posttotal')) {
        stats++; part.classList.add('pf-forum-stat');
        if (!part.querySelector('.pf-stat-label')) part.prepend(ui('span', 'pf-stat-label', columns?.cells[index]?.textContent.trim() || (part.classList.contains('posttotal') ? 'Beiträge' : 'Themen')));
      }
      if (part.classList.contains('posttime')) {
        part.classList.add('pf-forum-latest');
        if (!part.querySelector('.pf-stat-label')) part.prepend(ui('span', 'pf-stat-label', 'Letzter Beitrag'));
      }
      if (part.classList.contains('newinforum')) part.classList.add('pf-forum-icon');
    }
    row.style.setProperty('--pf-stat-count', String(stats));
  }
}
