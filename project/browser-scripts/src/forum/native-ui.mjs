// Native Suche, Editor und Bedienelemente einheitlich einbinden.
import { nativeElements, ui } from './dom.mjs';

export function enhanceNativeUI() {
  for (const content of document.querySelectorAll('#body_col td.post-content')) {
    if (content.parentElement.closest('.pf-content-body')) continue;
    if (!content.closest('.pf-post')) content.closest('table')?.classList.add('pf-reference');
  }
  for (const form of nativeElements('form[name="replier"]')) form.classList.add('pf-editor-page');
  for (const controls of nativeElements('#body_col .t_standard:has(> table.controlcontainer), #body_col .t_standard:has(> .fl > table .form-button)')) controls.classList.add('pf-action-group');
  for (const list of nativeElements('#body_col select[name="Forum[]"]')) {
    list.closest('tr')?.classList.add('pf-search-columns');
    list.closest('table')?.classList.add('pf-search-table');
  }
  for (const table of nativeElements('#body_col table.t_inner')) {
    const header = [...table.rows].find(row => row.cells.length === 5 && row.cells[0].classList.contains('tdheader') && /Geschrieben von/.test(row.textContent) && /Verfasst am/.test(row.textContent));
    if (!header) continue;
    table.classList.add('pf-search-results');
    if (!header.querySelector('a,button,input,[onclick]')) header.classList.add('pf-search-results-header');
    for (const row of table.rows) {
      if (row === header || row.cells.length !== 5 || !row.cells[1].querySelector('a[href*="ubb=showflat"]')) continue;
      row.classList.add('pf-search-result');
      for (let index = 2; index < 5; index++) {
        const cell = row.cells[index];
        if (!cell.querySelector('.pf-stat-label')) cell.prepend(ui('span', 'pf-stat-label', header.cells[index].textContent.trim()));
      }
    }
  }
  for (const pagination of nativeElements('#body_col .t_standard:has(> table.pagination)')) pagination.classList.add('pf-pagination-group');
  for (const box of document.querySelectorAll('#kft .ftbox')) {
    box.classList.toggle('pf-empty-decoration', !box.textContent.trim() && !box.querySelector('a,img,iframe,input,button,video,audio,svg,canvas'));
  }
  const [underline] = nativeElements('.markup_panel #underline');
  if (underline && underline.title !== 'Unterstreichen') underline.title = 'Unterstreichen';
  for (const swatch of nativeElements('#colors-table td[bgcolor]')) {
    swatch.setAttribute('role', 'button'); swatch.tabIndex = 0;
    swatch.setAttribute('aria-label', 'Schriftfarbe ' + swatch.getAttribute('bgcolor'));
    if (!swatch.hasAttribute('data-pf-keyboard')) {
      swatch.dataset.pfKeyboard = '';
      swatch.addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); swatch.click(); } });
    }
  }
}

export function keyboardControls() {
  for (const node of nativeElements('#body_col .form-button[onclick], .pagination [onclick], .pf-header-action[onclick], .markup_panel [onclick], .markup_panel_popup [onclick], .markup_panel_popup [onmousedown], #search_control, #myspace_control')) {
    if (/^(?:A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(node.tagName) || node.hasAttribute('data-pf-keyboard')) continue;
    node.dataset.pfKeyboard = ''; node.setAttribute('role', 'button'); node.tabIndex = 0;
    if (node.title) node.setAttribute('aria-label', node.title);
    node.addEventListener('keydown', event => {
      if (event.target !== node || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      if (!node.hasAttribute('onclick') && node.hasAttribute('onmousedown')) node.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      else node.click();
    });
  }
}
