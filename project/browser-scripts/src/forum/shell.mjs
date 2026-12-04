// Rahmen mit Kopfzeile, Darstellungsauswahl und nativem Forum.
import { createCollectionButton } from './collection.mjs';
import { element, ui } from './dom.mjs';
import { createNotice } from './notice.mjs';
import { save, store } from './preferences.mjs';
import { attachStyle, forumIcon } from './style.mjs';
import { applyTheme } from './theme.mjs';

let shell = null;

export const hasShell = () => !!shell;

export function makeShell() {
  const native = document.querySelector('table.forum-content');
  if (!native || shell || !document.querySelector('#body_col')) return;
  attachStyle();
  shell = element('div', 'pf-shell'); native.before(shell);
  const header = ui('header', 'pf-brandbar');
  const brand = element('a', 'pf-brand'); brand.href = '/ubbthreads.php?ubb=cfrm';
  const symbol = element('img', 'pf-brand-icon'); symbol.src = forumIcon; symbol.width = 40; symbol.height = 40;
  symbol.alt = ''; symbol.decoding = 'async'; symbol.setAttribute('aria-hidden', 'true');
  brand.append(symbol, element('span', '', 'Knuddels'), element('span', 'pf-brand-sub', 'Forum'));
  brand.setAttribute('aria-label', 'Knuddels-Forum – Übersicht');
  const themeLabel = element('label', 'pf-theme-label', 'Darstellung ');
  const select = element('select', 'pf-theme'); select.setAttribute('aria-label', 'Forum-Darstellung');
  for (const [value, label] of [['system', 'Wie System'], ['light', 'Hell'], ['dark', 'Dunkel']]) {
    const option = element('option', '', label); option.value = value; select.append(option);
  }
  select.value = store.preferences.theme;
  select.addEventListener('change', () => { store.preferences.theme = select.value; applyTheme(); save(); });
  themeLabel.append(select);
  const tools = element('div', 'pf-brand-tools'); tools.append(createCollectionButton(), themeLabel); header.append(brand, tools);
  const layout = element('div', 'pf-layout');
  const main = element('div', 'pf-main'); main.append(native);
  main.append(createNotice()); layout.append(main); shell.append(header, layout);
  native.classList.add('pf-native-page');
  applyTheme();
}

export function updateThemeSelection() {
  const select = document.querySelector('.pf-theme'); if (select) select.value = store.preferences.theme;
}
