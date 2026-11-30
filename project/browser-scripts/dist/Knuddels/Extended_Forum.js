// ==UserScript==
// @name         Polaroid Extended Forum
// @namespace    https://github.com/BerlinAlexK93/Windows-BrowserScripts
// @version      1.0
// @description  Übersichtliches Knuddels-Forum mit geordneten Themen, lesbaren Beiträgen und eigener lokaler Merkliste.
// @author       Polaroid
// @match        https://forum.knuddels.de/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// @updateURL    none
// @downloadURL  none
// ==/UserScript==

// Die Funktionsbereiche liegen in project/src/forum/ und werden beim Build
// zu diesem einen installierbaren Script zusammengesetzt.
(function() {
'use strict';
if (location.protocol !== 'https:' || location.hostname !== 'forum.knuddels.de') return;
if (window.__polaroidExtendedForum) { window.__polaroidExtendedForum.refresh(); return; }

// Modul: content-palette.mjs
// Gestaltete Beiträge auf die Forum-Farben abbilden.
const styledContentNodes = new Set();

function markStyled(node) { styledContentNodes.add(node); }

// Nur eigene Korrekturen zurücknehmen; originale Farben und Inhalte bleiben erhalten.
function clearStyled(contents) {
  for (const node of styledContentNodes) {
    if (!node.isConnected || contents.some(content => content.contains(node))) {
      if (node.classList.contains('pf-content-contrast')) node.style.removeProperty('--pf-content-ink');
      if (node.style.getPropertyValue('--pf-content-fill')) node.style.removeProperty('--pf-content-fill');
      node.classList.remove('pf-content-contrast', 'pf-content-title-block');
      delete node.dataset.pfContentPalette;
      styledContentNodes.delete(node);
    }
  }
}

function applyContentPalette(node, style, background, inCard) {
  const tag = node.tagName;
  const heading = /^H[1-6]$/.test(tag);
  if (tag === 'DIV' && node.matches('.ubbcode-block:not([style], [bgcolor])')) return inCard;
  const image = style.backgroundImage;
  const gradient = /gradient\(/.test(image) && !/(?:url|image(?:-set)?|cross-fade|element|paint)\(/.test(image);
  if (/\btext\b/.test(style.backgroundClip)) return inCard;
  const painted = gradient || (background ? background[3] > 0 : style.backgroundColor !== 'transparent');
  const imageSurface = image !== 'none' && !gradient;
  let role;
  if (imageSurface) {
    if (node.matches('article, div, header, section') && /^(?:cover|100% 100%)$/.test(style.backgroundSize) && node.textContent.trim()) role = 'banner';
    else return false;
  } else if (painted && style.position === 'absolute' && node.matches('div, span') && !node.hasChildNodes()) {
    role = 'decoration';
  } else if (painted && (heading || node.matches('th, thead, tr:has(> th)'))) {
    role = 'title';
  } else if (painted && node.matches('nav, [role="navigation"], div:has(> ul > li > a)')) {
    role = 'menu';
  } else if (painted && node.matches('td, tr, tbody, tfoot')) {
    role = background?.slice(0, 3).every(channel => channel >= 250) ? 'card' : 'panel';
  } else if (painted && node.matches('article, aside, blockquote, dd, div, dl, dt, fieldset, figcaption, figure, footer, header, li, main, ol, p, pre, section, table, ul')) {
    role = inCard ? 'panel' : 'card';
  } else if (painted && node.matches('code, kbd, mark')) {
    role = 'code';
  } else if (painted && node.matches('a, b, button, em, input, label, select, small, span, strong, textarea')) {
    role = 'chip';
  } else if (inCard && (heading || tag === 'A')) {
    role = 'accent';
  }
  if (!role) return inCard;
  // Vertikale Abstände in gestalteten Überschriften sollen auch bei der nativen Inline-Vorgabe greifen.
  if (heading && style.display === 'inline' && !node.style.display && (role === 'title' ||
    [node.style.marginTop, node.style.marginBottom, node.style.marginBlockStart, node.style.marginBlockEnd].some(value => parseFloat(value) > 0))) {
    node.classList.add('pf-content-title-block');
  }
  if (background && background[3] > 0 && background[3] < 1 && !gradient && !imageSurface && role !== 'accent') {
    node.style.setProperty('--pf-content-fill', `color-mix(in srgb, var(--pf-content-paper) ${background[3] * 100}%, transparent)`);
  }
  node.dataset.pfContentPalette = role;
  markStyled(node);
  return !imageSurface && (inCard || role === 'card' || role === 'panel' || role === 'menu');
}

// Modul: ../forum-model.mjs
// Kleine, gemeinsam geprüfte Verträge ohne Zugriff auf das Forum oder Nutzerdaten.
function createForumModel() {
  const idPattern = /^[1-9][0-9]{0,14}$/;
  const fold = text => String(text ?? '').normalize('NFC').toLocaleLowerCase('de');
  function topicId(value, base) {
    try {
      const url = new URL(value, base);
      if (url.origin !== new URL(base).origin || url.pathname !== '/ubbthreads.php' || url.searchParams.get('ubb') !== 'showflat') return null;
      const number = url.searchParams.get('Number');
      return idPattern.test(number ?? '') ? number : null;
    } catch { return null; }
  }
  function flags(images, classes = '') {
    let unread = null;
    let announcement = /(?:^|\s)announce_css(?:\s|$)/.test(classes);
    let pinned = /(?:^|\s)sticky_css(?:\s|$)/.test(classes);
    let locked = false;
    for (const image of images) {
      const label = fold((image.title || '') + ' ' + (image.alt || '')).trim();
      const name = String(image.src || '').split(/[/?#]/).filter(Boolean).at(-1) || '';
      if (/ankündigung/.test(label) || name === 'announce.gif') announcement = true;
      if (/angepinntes thema/.test(label) || /^(?:super)?sticky\.gif$/.test(name)) pinned = true;
      if (/gesperrt|geschlossen/.test(label) || /^lock(?:new)?\.gif$/.test(name)) locked = true;
      if (/keine neuen beiträge/.test(label) || /^(?:nonewfolder|nonewposts)\.gif$/.test(name)) unread = unread ?? false;
      else if (/\bneue(?:r|n)? beitr[aä]g(?:e)?\b/.test(label) || /^(?:newfolder|newposts|locknew)\.gif$/.test(name)) unread = true;
    }
    return { unread, announcement, pinned, locked };
  }
  function date(text) {
    const match = String(text).match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
    if (!match) return null;
    const [, d, m, y, h, min, s = '0'] = match;
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    const value = new Date(year, Number(m) - 1, Number(d), Number(h), Number(min), Number(s));
    return value.getFullYear() === year && value.getMonth() === Number(m) - 1 && value.getDate() === Number(d)
      && value.getHours() === Number(h) && value.getMinutes() === Number(min) && value.getSeconds() === Number(s) ? value.getTime() : null;
  }
  function settings(input) {
    const fallback = { version: 1, theme: 'system', bookmarks: [], important: [], importantPosts: [], titles: {}, roots: {} };
    try {
      const value = typeof input === 'string' ? JSON.parse(input) : input;
      if (!value || value.version !== 1 || !['system', 'light', 'dark'].includes(value.theme)
          || !Array.isArray(value.bookmarks) || value.bookmarks.length > 500
          || value.bookmarks.some(id => typeof id !== 'string' || !idPattern.test(id))) return fallback;
      for (const key of ['important', 'importantPosts']) if (value[key] !== undefined && (!Array.isArray(value[key]) || value[key].length > 500 || value[key].some(id => typeof id !== 'string' || !idPattern.test(id)))) return fallback;
      const marked = new Set([...value.bookmarks, ...(value.important || []), ...(value.importantPosts || [])]);
      const titles = Object.fromEntries(Object.entries(value.titles && typeof value.titles === 'object' && !Array.isArray(value.titles) ? value.titles : {})
        .filter(([id, title]) => marked.has(id) && typeof title === 'string' && title.trim() && title.length <= 240).slice(0, 1500));
      const roots = Object.fromEntries(Object.entries(value.roots && typeof value.roots === 'object' && !Array.isArray(value.roots) ? value.roots : {}).filter(([key,id])=>idPattern.test(key)&&typeof id==='string'&&idPattern.test(id)).slice(-500));
      return { version: 1, theme: value.theme, bookmarks: [...new Set(value.bookmarks)], important: [...new Set(value.important || [])], importantPosts: [...new Set(value.importantPosts || [])], titles, roots };
    } catch { return fallback; }
  }
  // Nur eigene Änderungen seit dem letzten Abgleich auf den gespeicherten
  // Stand anwenden, damit andere offene Tabs ihre Markierungen behalten.
  function merge(base, mine, stored) {
    const result = { ...stored, theme: mine.theme === base.theme ? stored.theme : mine.theme,
      titles: { ...stored.titles, ...mine.titles }, roots: { ...stored.roots, ...mine.roots } };
    for (const key of ['bookmarks', 'important', 'importantPosts']) {
      const kept = stored[key].filter(id => mine[key].includes(id) || !base[key].includes(id));
      const added = mine[key].filter(id => !base[key].includes(id) && !kept.includes(id));
      result[key] = [...kept, ...added].slice(0, 500);
    }
    return settings(result);
  }
  function color(value) {
    const match = String(value).match(/^(rgba?\(|color\(srgb\s+)([^)]+)\)$/i);
    if (!match) return null;
    const srgb = match[1].toLowerCase().startsWith('color');
    const parts = match[2].trim().split(/[\s,\/]+/);
    if (parts.length < 3 || parts.length > 4) return null;
    if (parts.some(part => !/^\d*\.?\d+%?$/.test(part))) return null;
    const result = parts.map((part, index) => Number.parseFloat(part) * (index === 3
      ? (part.endsWith('%') ? .01 : 1)
      : (part.endsWith('%') ? 2.55 : srgb ? 255 : 1)));
    if (result.some((part, index) => !Number.isFinite(part) || part < 0 || part > (index === 3 ? 1 : 255))) return null;
    return [result[0], result[1], result[2], result[3] ?? 1];
  }
  function over(ink, paper) {
    return ink.slice(0, 3).map((channel, index) => channel * ink[3] + paper[index] * (1 - ink[3])).concat(1);
  }
  function contrast(ink, paper) {
    const luminance = rgb => rgb.slice(0, 3).map(channel => channel / 255).map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
      .reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
    const a = luminance(over(ink, paper)), b = luminance(paper);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }
  const priorityRank = (flags, ownImportant) => (ownImportant ? 100 : 0) + (flags.unread === true ? 30 : 0) + (flags.announcement ? 20 : flags.pinned ? 10 : 0);
  return { fold, topicId, flags, date, settings, merge, color, over, contrast, priorityRank };
}

// Modul: model.mjs
// Gemeinsam geprüfte Forumverträge für diese Seite.


const model = createForumModel();

// Modul: page-state.mjs
// Zustand des Seitenlebenszyklus.
// page wird beim Start gesetzt, sobald das Wurzelelement vorhanden ist.
const pageState = { page: null, suspended: false, initialized: false, refreshing: false };

// Modul: content-contrast.mjs
// Unlesbare Textfarben in Beiträgen gezielt korrigieren.




const knownContents = new WeakSet(), dirtyContents = new Set();
let contrastAll = true;

function markAllContents() { contrastAll = true; }

function markDirtyContent(content) { dirtyContents.add(content); }

function readableContent() {
  const contents = [...document.querySelectorAll('.pf-content-body')].filter(content =>
    !content.parentElement.closest('.pf-content-body') && (contrastAll || !knownContents.has(content) || dirtyContents.has(content)));
  contrastAll = false; dirtyContents.clear();
  clearStyled(contents);
  if (!contents.length) return;
  const palette = getComputedStyle(pageState.page);
  const themeInk = model.color(palette.color);
  const themeColors = new Map();
  function themeColor(value) {
    if (!themeColors.has(value)) {
      const probe = document.createElement('span'); probe.style.color = value;
      const hex = probe.style.color.match(/^#([a-f\d]{3}|[a-f\d]{6})$/i)?.[1];
      const channels = hex && (hex.length === 3 ? [...hex].map(digit => digit.repeat(2)) : hex.match(/../g));
      const named = { black: [0, 0, 0, 1], white: [255, 255, 255, 1] };
      themeColors.set(value, model.color(probe.style.color) || (channels && channels.map(channel => parseInt(channel, 16)).concat(1)) || named[probe.style.color]);
    }
    return themeColors.get(value);
  }
  const linkInks = ['--pf-accent', '--pf-button'].map(name => themeColor(palette.getPropertyValue(name).trim())).filter(Boolean);
  function backgroundPapers(style, papers, mappedBackground) {
    const background = mappedBackground || model.color(style.backgroundColor);
    if (background?.[3] === 1) papers = [background];
    else if (background && papers) papers = papers.map(paper => model.over(background, paper));
    if (!mappedBackground && style.backgroundImage !== 'none') {
      const stops = !/url\(/i.test(style.backgroundImage) && /gradient\(/.test(style.backgroundImage)
        ? [...style.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map(match => model.color(match[0])).filter(Boolean) : [];
      papers = stops.length && papers ? stops.flatMap(stop => papers.map(paper => model.over(stop, paper))).slice(0, 12) : null;
    }
    return papers;
  }
  function walk(node, papers, inCard = false) {
    const style = getComputedStyle(node);
    const sourceBackground = model.color(style.backgroundColor);
    const themedCard = applyContentPalette(node, style, sourceBackground, inCard);
    const role = node.dataset.pfContentPalette;
    let mappedBackground;
    if (role && role !== 'accent' && role !== 'banner') {
      // Übergänge können noch die vorherige Farbe liefern. Für Kontrast zählt die endgültige Forum-Farbe.
      const paper = themeColor(style.getPropertyValue('--pf-content-paper').trim());
      if (paper) mappedBackground = paper.slice(0, 3).concat(node.style.getPropertyValue('--pf-content-fill') ? sourceBackground[3] : paper[3]);
    }
    const background = mappedBackground || model.color(style.backgroundColor);
    papers = backgroundPapers(style, papers, mappedBackground);
    const ink = model.color(style.color);
    const ownText = [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim());
    if (ink?.[3] > 0 && papers && (background?.[3] > 0 || ownText)) {
      const minimum = Math.min(...papers.map(paper => model.contrast(ink, paper)));
      const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight, 10) >= 700);
      const target = large ? 3 : 4.5;
      if (minimum < target) {
        const candidates = (node.tagName === 'A' ? linkInks : []).concat(themeInk ? [themeInk] : [], [[0, 0, 0, 1], [255, 255, 255, 1]]);
        const rated = candidates.map(color => ({ color, ratio: Math.min(...papers.map(paper => model.contrast(color, paper))) }));
        const best = rated.find(candidate => candidate.ratio >= target) || rated.sort((a, b) => b.ratio - a.ratio)[0];
        if (best.ratio > minimum + .05) {
          node.style.setProperty('--pf-content-ink', `rgb(${best.color.slice(0, 3).join(', ')})`);
          node.classList.add('pf-content-contrast'); markStyled(node);
        }
      }
    }
    for (const child of node.children) if (!/^(?:SCRIPT|STYLE|SVG|IFRAME|CANVAS)$/.test(child.tagName)) walk(child, papers, themedCard);
  }
  for (const content of contents) {
    const main = content.closest('.pf-main');
    if (!main) continue;
    const ancestors = [];
    for (let node = content.parentElement; node && node !== main; node = node.parentElement) ancestors.push(node);
    let papers = [model.color(getComputedStyle(main).backgroundColor)].filter(Boolean);
    for (const ancestor of ancestors.reverse()) papers = backgroundPapers(getComputedStyle(ancestor), papers);
    walk(content, papers?.length ? papers : null); knownContents.add(content);
  }
}

// Modul: dom.mjs
// Eigene Elemente erzeugen und native Elemente außerhalb von Beiträgen finden.
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const ui = (tag, className, text) => {
  const node = element(tag, className, text); node.dataset.pfUi = ''; return node;
};

const button = (text, action, className = 'pf-button') => {
  const node = ui('button', className, text); node.type = 'button'; node.addEventListener('click', action); return node;
};

const nativeElements = (selector, root = document) => [...root.querySelectorAll(selector)]
  .filter(node => !node.closest('.pf-content-body'));

// Modul: notice.mjs
// Hinweiszeile der Forum-Oberfläche.


let notice = null;

function createNotice() {
  notice = ui('div', 'pf-notice'); notice.setAttribute('role', 'status'); notice.setAttribute('aria-live', 'polite');
  return notice;
}

function say(text) { if (notice) notice.textContent = text; }

// Modul: observation.mjs
// Eigene Änderungen von der Beobachtung der Seite ausnehmen.


let observer = null;

function setObserver(value) { observer = value; }

function observe() {
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['src', 'title', 'href', 'class', 'style'] });
}

function stopObserving() { observer.disconnect(); }

function withoutObservation(action) {
  stopObserving();
  try { action(); }
  finally { if (pageState.initialized && !pageState.suspended && document.body) observe(); }
}

// Modul: preferences.mjs
// Persönliche Einstellungen und Markierungen laden, abgleichen und speichern.




const storageKey = 'forum.preferences.v1';
const store = { preferences: readInitial() };
let savedPreferences = structuredClone(store.preferences), persisted = false;
let notifyMarks = () => {}, notifyCount = () => {};

function readInitial() {
  try { return model.settings(typeof GM_getValue === 'function' ? GM_getValue(storageKey, null) : null); }
  catch { return model.settings(null); }
}

// Darstellungen melden hier an, wie sie geänderte Markierungen übernehmen.
function onMarksChanged(marks, count) { notifyMarks = marks; notifyCount = count; }

function marksChanged() { notifyMarks(); }

function storedPreferences() {
  const value = GM_getValue(storageKey, null);
  return value === null && !persisted ? savedPreferences : model.settings(value);
}

function save() {
  store.preferences = model.settings(store.preferences);
  if (typeof GM_getValue === 'function') try {
    const own = JSON.stringify(store.preferences), wanted = store.preferences;
    store.preferences = model.merge(savedPreferences, store.preferences, storedPreferences());
    if (['bookmarks', 'important', 'importantPosts'].some(key => wanted[key].some(id => !store.preferences[key].includes(id) && !savedPreferences[key].includes(id)))) say('Es sind bereits 500 Einträge gespeichert. Entferne zuerst einen Eintrag.');
    if (own !== JSON.stringify(store.preferences)) withoutObservation(notifyMarks);
  } catch { /* Der Schreibversuch meldet einen nicht verfügbaren Speicher. */ }
  notifyCount();
  if (typeof GM_setValue !== 'function') { say('Die Einstellung gilt nur für diese geöffnete Seite; Scriptmanager-Speicher ist nicht verfügbar.'); return; }
  try { GM_setValue(storageKey, JSON.stringify(store.preferences)); savedPreferences = structuredClone(store.preferences); persisted = true; }
  catch { say('Die Einstellung konnte nicht dauerhaft gespeichert werden und gilt nur für diese geöffnete Seite.'); }
}

// Nach Browser-Rückkehr die inzwischen gespeicherte Sammlung übernehmen.
function reloadPreferences() {
  if (typeof GM_getValue !== 'function') return false;
  try {
    store.preferences = model.merge(savedPreferences, store.preferences, storedPreferences());
    savedPreferences = structuredClone(storedPreferences());
    return true;
  } catch { return false; /* Bisherigen Stand weiterverwenden. */ }
}

// Modul: thread-identity.mjs
// Themenstart der geöffneten Seite eindeutig zuordnen.






let threadResolution = null, threadAbort = null;

function abortThreadResolution() { threadAbort?.abort(); }

function threadIdentity() {
  const [mainField] = nativeElements('input[name="Main"]');
  const main = mainField?.value;
  const [reply] = nativeElements('#body_col .major-button[onclick*="ubb=newreply"]');
  const replyAction = reply?.getAttribute('onclick');
  const replyUrl = replyAction?.match(/location\.href\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const replyId = model.topicId(replyUrl?.replace(/([?&])ubb=newreply(?=&|$)/, '$1ubb=showflat'), location.href);
  const [pageNumber] = nativeElements('.pagination .page-cur');
  const currentPage = pageNumber?.textContent.trim();
  const firstControl = nativeElements('.pagination [onclick]').find(node => node.title === 'Gehe zur Seite 1');
  const firstUrl = firstControl?.getAttribute('onclick')?.match(/location\.href\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const id = replyId || store.preferences.roots[main] || ((!currentPage || currentPage === '1') ? model.topicId(document.querySelector('meta[property="og:url"]')?.content, location.href) : null);
  return { main, id, firstUrl };
}

async function resolveThreadId(control) {
  const identity = threadIdentity();
  let id = identity.id;
  if (!id) {
    const first = identity.firstUrl && new URL(identity.firstUrl, location.href);
    if (!first || !model.topicId(first.href, location.href) || first.searchParams.get('page') !== '1') { say('Bitte öffne den Themenanfang zum Markieren.'); return null; }
    control.disabled = true; say('Themenanfang wird zugeordnet …');
    try {
      if (!threadResolution) threadResolution = (async () => {
        threadAbort = new AbortController(); const timeout = setTimeout(() => threadAbort?.abort(), 8000);
        try {
          const response = await fetch(first.href, { credentials: 'same-origin', signal: threadAbort.signal });
          if (!response.ok || new URL(response.url).origin !== location.origin) throw new Error('Kein Themenanfang');
          const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
          const rootId = model.topicId(parsed.querySelector('meta[property="og:url"]')?.content, location.href);
          if (!rootId || parsed.querySelector('input[name="Main"]')?.value !== identity.main || !parsed.querySelector('tr[id="Post' + rootId + '"]')) throw new Error('Unbekannte Zuordnung');
          return rootId;
        } finally { clearTimeout(timeout); threadAbort = null; }
      })();
      id = await threadResolution;
    } catch { threadResolution = null; if (!pageState.suspended) say('Themenanfang konnte nicht geladen werden. Bitte erneut versuchen.'); return null; }
    finally { control.disabled = false; }
  }
  if (pageState.suspended || !control.isConnected) return null;
  if (/^[1-9]\d{0,14}$/.test(identity.main || '')) store.preferences.roots[identity.main] = id;
  const bookmarkControl = document.querySelector('#pf-thread-bookmark'), importantControl = document.querySelector('#pf-thread-important');
  if (bookmarkControl) bookmarkControl.dataset.pfBookmark = id;
  if (importantControl) importantControl.dataset.pfImportant = id;
  return id;
}

// Modul: marks.mjs
// Merken und Wichtig-Markierungen setzen und anzeigen.





function toggleBookmark(id) {
  if (!id) return;
  const index = store.preferences.bookmarks.indexOf(id);
  if (index >= 0) store.preferences.bookmarks.splice(index, 1);
  else if (store.preferences.bookmarks.length < 500) store.preferences.bookmarks.push(id);
  else { say('Die lokale Merkliste enthält bereits 500 Themen. Entferne zuerst einen Eintrag.'); return; }
  rememberTitle(id);
  say(index >= 0 ? 'Thema nicht mehr gemerkt.' : 'Thema gemerkt.');
  marksChanged(); save();
}

function bookmark(id, thread = false) {
  const control = button('☆', async () => {
    const target = thread ? await resolveThreadId(control) : id;
    if (target) toggleBookmark(target);
  }, 'pf-bookmark');
  control.dataset.pfBookmark = id || '';
  return control;
}

function importantButton(id, post = false, thread = false) {
  const control = button(post ? 'Wichtig' : '!', async () => {
    if (thread) { id = await resolveThreadId(control); if (!id) return; }
    const key = post ? 'importantPosts' : 'important', items = store.preferences[key], index = items.indexOf(id);
    if (index >= 0) items.splice(index, 1);
    else if (items.length < 500) items.push(id);
    else { say('Es sind bereits 500 Wichtig-Markierungen gespeichert. Entferne zuerst eine Markierung.'); return; }
    rememberTitle(id, post);
    say(index >= 0 ? 'Wichtig-Markierung entfernt.' : (post ? 'Beitrag' : 'Thema') + ' für dich als wichtig markiert.');
    marksChanged(); save();
  }, post ? 'pf-post-important-control pf-header-action' : 'pf-important');
  control.dataset[post ? 'pfImportantPost' : 'pfImportant'] = id || '';
  updateImportant(control); return control;
}

function updateImportant(control) {
  const post = control.hasAttribute('data-pf-important-post');
  const id = post ? control.dataset.pfImportantPost : control.dataset.pfImportant;
  const active = store.preferences[post ? 'importantPosts' : 'important'].includes(id);
  const label = active ? 'Wichtig-Markierung ' + (post ? 'des Beitrags' : 'des Themas') + ' entfernen' : (post ? 'Beitrag' : 'Thema') + ' als wichtig markieren';
  control.setAttribute('aria-pressed', String(active)); control.setAttribute('aria-label', label); control.title = active ? 'Nicht mehr wichtig' : 'Als wichtig markieren';
}

function updateBookmark(control) {
  const active = store.preferences.bookmarks.includes(control.dataset.pfBookmark);
  control.textContent = (active ? '★' : '☆') + (control.id === 'pf-thread-bookmark' ? (active ? ' Gemerkt' : ' Merken') : '');
  control.setAttribute('aria-pressed', String(active));
  control.setAttribute('aria-label', active ? 'Aus lokaler Merkliste entfernen' : 'Thema lokal merken');
  control.title = active ? 'Nicht mehr merken' : 'Merken';
}

function rememberTitle(id, post = false) {
  const row = [...document.querySelectorAll('.pf-topic-row')].find(node => node.querySelector('[data-pf-bookmark]')?.dataset.pfBookmark === id);
  const heading = document.querySelector('#breadcrumbs h1:last-of-type')?.textContent.trim();
  const title = post ? heading : row?.querySelector('h1 a')?.textContent.trim() || heading;
  if (title && store.preferences.titles[id] !== title.slice(0, 240)) { store.preferences.titles[id] = title.slice(0, 240); return true; }
  return false;
}

function updateThreadBookmark() {
  for (const control of document.querySelectorAll('[data-pf-bookmark]')) updateBookmark(control);
  for (const control of document.querySelectorAll('[data-pf-important],[data-pf-important-post]')) updateImportant(control);
}

// Modul: native-flags.mjs
// Ankündigung, Anheftung, Sperre und Gelesen-Zustand aus nativen Kennzeichnungen lesen.


function nativeFlags(row) {
  return model.flags([...row.querySelectorAll('img')].filter(img => !img.closest('[data-pf-ui]')).map(img => ({
    title: img.title, alt: img.alt, src: img.getAttribute('src')
  })), [...row.cells].map(cell => cell.className).join(' '));
}

// Modul: topic-list.mjs
// Themenliste gruppieren, filtern und sortieren.






const tableContexts = new WeakMap(), rowContexts = new WeakMap(), contexts = new Set();
const topicCells = '.topicsubject, .alt-topicsubject, .new-topicsubject, .alt-new-topicsubject';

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

function enhanceRow(row, cell) {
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

function updateLists() {
  for (const context of contexts) {
    if (context.wrapper.isConnected) updateList(context); else contexts.delete(context);
  }
}

// Titel markierter Themen für die Sammlung merken.
function rememberListedTitles() {
  let changed = false;
  for (const context of contexts) for (const entry of context.entries) {
    if (store.preferences.bookmarks.includes(entry.id) || store.preferences.important.includes(entry.id)) changed = rememberTitle(entry.id) || changed;
  }
  return changed;
}

// Modul: change-watcher.mjs
// Relevante Seitenänderungen erkennen und gebündelt weitergeben.




let timer = null;

function isRelevant(change) {
  const target = change.target.nodeType === 1 ? change.target : change.target.parentElement;
  if (target?.closest('[data-pf-ui]')) return false;
  if (change.type === 'attributes' && change.oldValue === target.getAttribute(change.attributeName)) return false;
  let content = target?.closest('.pf-content-body');
  while (content?.parentElement.closest('.pf-content-body')) content = content.parentElement.closest('.pf-content-body');
  if (content) markDirtyContent(content);
  else if (change.type === 'attributes' && ['class', 'style'].includes(change.attributeName)) {
    if (target?.querySelector('.pf-content-body')) markAllContents();
    else if (change.attributeName !== 'class' || !(target?.closest('.pf-topic-row') || target?.matches(topicCells) || target?.querySelector(topicCells))) return false;
  }
  if (change.type === 'attributes' || change.type === 'characterData') return true;
  return [...change.addedNodes, ...change.removedNodes].some(node => (node.nodeType === 1 && !node.matches?.('[data-pf-ui]')) || node.nodeType === 3);
}

function createChangeWatcher(refresh) {
  return new MutationObserver(changes => {
    // Jede Änderung prüfen, damit alle betroffenen Beiträge vorgemerkt werden.
    const relevant = changes.filter(isRelevant).length > 0;
    if (relevant && timer === null && !pageState.suspended) timer = setTimeout(() => { timer = null; refresh(); }, 80);
  });
}

function cancelPendingRefresh() { clearTimeout(timer); timer = null; }

// Modul: native-menus.mjs
// Native Menüs im sichtbaren Bereich halten.



let menuFrame = null;

function fitNativeMenus() {
  for (const menu of nativeElements('.markup_panel_popup,#textcolor,.popup_menu')) {
    const style = getComputedStyle(menu), bounds = menu.getBoundingClientRect();
    if (!['absolute', 'fixed'].includes(style.position) || style.visibility === 'hidden' || !bounds.width || !bounds.height) continue;
    const dx = Math.max(12 - bounds.left, Math.min(0, innerWidth - 12 - bounds.right));
    const dy = Math.max(12 - bounds.top, Math.min(0, innerHeight - 12 - bounds.bottom));
    if (dx) menu.style.left = (parseFloat(style.left) || menu.offsetLeft) + dx + 'px';
    if (dy) menu.style.top = (parseFloat(style.top) || menu.offsetTop) + dy + 'px';
  }
}

function scheduleMenus(event) {
  if (pageState.suspended || menuFrame !== null || (event.type === 'keydown' && !['Enter', ' ', 'Escape'].includes(event.key))) return;
  menuFrame = requestAnimationFrame(() => { menuFrame = null; fitNativeMenus(); });
}

function cancelMenus() { cancelAnimationFrame(menuFrame); menuFrame = null; }

// Modul: collection.mjs
// Lokale Sammlung gemerkter und wichtiger Themen anzeigen.



let collection = null, collectionButton = null;

function createCollectionButton() {
  collectionButton = button('', showCollection, 'pf-button pf-collection-button');
  updateCollectionCount();
  return collectionButton;
}

function updateCollectionCount() {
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

// Modul: forum-overview.mjs
// Forenübersicht kompakt darstellen.


function enhanceForums() {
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

// Modul: native-ui.mjs
// Native Suche, Editor und Bedienelemente einheitlich einbinden.


function enhanceNativeUI() {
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

function keyboardControls() {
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

// Modul: posts.mjs
// Beiträge, Profilangaben und Wichtig-Markierungen einbinden.





const posts = new WeakSet();

function enhancePosts() {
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

// Modul: style.mjs
// Eigenes Stylesheet und eingebettetes Forum-Symbol.


const stylesheet = "html[data-polaroid-forum=\"light\"] { color-scheme: light; --pf-page: #f5f2fa; --pf-surface: #fff; --pf-text: black; --pf-soft: #f5f2fa; --pf-line: #dfd8e9; --pf-source-muted: #827a8d; --pf-accent: #825cbb; --pf-brand: rgb(175, 142, 232); --pf-button: #825cbb; --pf-on-button: #fff; --pf-muted: color-mix(in srgb, var(--pf-source-muted) 78%, var(--pf-text)); }\nhtml[data-polaroid-forum=\"dark\"] { color-scheme: dark; --pf-page: #1c1c1c; --pf-surface: #24212c; --pf-text: #f2f2f2; --pf-soft: #302c38; --pf-line: #4d435c; --pf-source-muted: #a098ad; --pf-accent: #bba1e7; --pf-brand: rgb(175, 142, 232); --pf-button: #825cbb; --pf-on-button: #fff; --pf-muted: color-mix(in srgb, var(--pf-source-muted) 78%, var(--pf-text)); }\n/* Die Farbvariablen kommen beim Build aus den führenden Admincall-Styles. */\nhtml[data-pf-loading] body { visibility: hidden !important; }\nhtml[data-polaroid-forum] { background: var(--pf-page); color: var(--pf-text); scroll-padding-top: 20px; }\nhtml[data-polaroid-forum] body { margin: 0 !important; background: var(--pf-page) !important; background-image: none !important; color: var(--pf-text) !important; }\nhtml[data-polaroid-forum] :is(#kbody, #kdoc, #bd1, #bd2, #bd3, #yui-main, #yui-main-content, #yui-main-border) { width: auto !important; min-width: 0 !important; max-width: none !important; margin: 0 !important; padding: 0 !important; float: none !important; background: transparent !important; border: 0 !important; }\nhtml[data-polaroid-forum] #hd { display: none !important; }\nhtml[data-polaroid-forum] :is(#kft, #ft) { background: transparent !important; color: var(--pf-muted) !important; padding: 22px !important; font-size: 12px; }\nhtml[data-polaroid-forum] :where(.pf-brandbar, .pf-collection, #breadcrumbs, .navigation, .pf-topic-section, .pf-forum-table, .pf-thread-tools, .pf-post-header, .pf-author, .post-options, .post-likes, .pf-notice):not(:where(.pf-content-body, .pf-content-body *)) { font: 14px/1.55 \"Segoe UI\", Arial, sans-serif; }\nhtml[data-polaroid-forum] :where(.pf-signature) { font: 12px/1.55 \"Segoe UI\", Arial, sans-serif; }\nhtml[data-polaroid-forum] a:not(:where(.pf-content-body *)) { color: var(--pf-accent); }\nhtml[data-polaroid-forum] a:hover:not(:where(.pf-content-body *)) { color: var(--pf-text); }\nhtml[data-polaroid-forum] :is(button, input, select, textarea):not(:where(.pf-content-body *)) { font: inherit; }\nhtml[data-polaroid-forum] :is(a, button, input, select, textarea, summary, [role=button], [tabindex]):not(:where(.pf-content-body *)):focus-visible { outline: 3px solid var(--pf-accent) !important; outline-offset: 3px; }\nhtml[data-polaroid-forum] [hidden]:not(:where(.pf-content-body *)) { display: none !important; }\nhtml[data-polaroid-forum] .pf-shell, html[data-polaroid-forum] .pf-shell *:not(:where(.pf-content-body, .pf-content-body *)) { box-sizing: border-box; }\nhtml[data-polaroid-forum] .pf-shell { width: calc(100% - 20px); margin: 10px; background: var(--pf-surface); border: 1px solid var(--pf-line); border-radius: 12px; }\nhtml[data-polaroid-forum] .pf-brandbar { min-height: 54px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 18px; border-bottom: 1px solid var(--pf-line); }\nhtml[data-polaroid-forum] .pf-brand-tools { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 12px; }\nhtml[data-polaroid-forum] .pf-brand { display: flex; align-items: center; gap: 8px; color: var(--pf-text); text-decoration: none; font-size: 20px; font-weight: 600; letter-spacing: -.35px; }\nhtml[data-polaroid-forum] .pf-brand-icon { display: block; width: 40px; height: 40px; flex: none; object-fit: contain; }\nhtml[data-polaroid-forum] .pf-brand-sub { color: var(--pf-muted); font-weight: 400; }\nhtml[data-polaroid-forum] .pf-theme-label { display: flex; align-items: center; gap: 9px; color: var(--pf-muted); font-size: 12px; }\nhtml[data-polaroid-forum] :is(.pf-theme, .pf-sort) { color: var(--pf-text); background: var(--pf-surface); border: 1px solid var(--pf-line); border-radius: 8px; padding: 8px; max-width: 100%; font-size: 12px; }\nhtml[data-polaroid-forum] .pf-layout { display: block; }\nhtml[data-polaroid-forum] .pf-collection { width: 640px; max-width: calc(100vw - 28px); max-height: 82vh; overflow: auto; margin: auto; padding: 24px; border: 1px solid var(--pf-line); border-radius: 14px; color: var(--pf-text); background: var(--pf-surface); box-shadow: 0 18px 60px #0005; }\nhtml[data-polaroid-forum] .pf-collection::backdrop { background: #0008; }\nhtml[data-polaroid-forum] .pf-collection-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }\nhtml[data-polaroid-forum] .pf-collection :is(h2,h3) { display: block !important; color: var(--pf-text) !important; margin: 0; line-height: 1.4; }\nhtml[data-polaroid-forum] .pf-collection h2 { font-size: 21px; }\nhtml[data-polaroid-forum] .pf-collection h3 { font-size: 14px; margin-top: 24px; }\nhtml[data-polaroid-forum] .pf-collection ul { padding: 0; margin: 8px 0 0; list-style: none; }\nhtml[data-polaroid-forum] .pf-collection li { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 12px; align-items: center; border-bottom: 1px solid var(--pf-line); padding: 12px 0; }\nhtml[data-polaroid-forum] .pf-collection a { color: var(--pf-accent) !important; overflow-wrap: anywhere; font-size: 14px; }\nhtml[data-polaroid-forum] .pf-collection a span, html[data-polaroid-forum] .pf-collection-empty { color: var(--pf-muted); font-size: 12px; }\nhtml[data-polaroid-forum] .pf-main { min-width: 0; padding: 12px 18px; background: var(--pf-surface); border-radius: 0 0 12px 12px; }\nhtml[data-polaroid-forum] table.forum-content.pf-native-page { display: table; width: 100% !important; max-width: 100% !important; margin: 0 !important; padding: 0 !important; border-spacing: 0; table-layout: fixed; }\nhtml[data-polaroid-forum] .pf-native-page > tbody > tr > td { padding: 0; min-width: 0; background: transparent !important; }\nhtml[data-polaroid-forum] .pf-native-page :where(.t_outer,.t_inner) > tbody > tr > td:not(:where([class], .pf-content-body *)) { background: transparent !important; }\nhtml[data-polaroid-forum] .pf-native-page :where(td, th):not(:where(.pf-content-body *, #colors-table *)) { background-color: var(--pf-surface) !important; color: var(--pf-text) !important; border-color: var(--pf-line); }\nhtml[data-polaroid-forum] .pf-native-page :where(label, legend, fieldset, h1, h2, h3, h4, h5, h6):not(:where(.pf-content-body *)) { color: var(--pf-text) !important; }\nhtml[data-polaroid-forum] .pf-native-page :is(.t_outer, .t_inner):not(:where(.pf-content-body *)) { width: 100% !important; table-layout: fixed; border: 0 !important; border-spacing: 0; background: transparent !important; box-shadow: none !important; }\nhtml[data-polaroid-forum] .pf-native-page :is(.t_outer, .t_inner):not(:where(.pf-content-body *)) > tbody > tr > td:not(:where(.pf-content-body *)) { background-color: transparent; }\nhtml[data-polaroid-forum] :is(#body_col, #body_col > .t_outer, #body_col > .t_outer > tbody > tr > td) { width: 100% !important; max-width: 100%; min-width: 0 !important; }\nhtml[data-polaroid-forum] .pf-native-page :is(.dtable, .ctable):not(:where(.pf-content-body *)) { display: block; width: 100%; min-width: 0; }\nhtml[data-polaroid-forum] #breadcrumbs { padding: 0 0 10px !important; color: var(--pf-muted) !important; background: transparent !important; font-size: 12px; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] #breadcrumbs > h1 { display: inline !important; font: inherit !important; }\nhtml[data-polaroid-forum] #breadcrumbs > h1:last-of-type { display: block !important; color: var(--pf-text); font-size: 24px !important; line-height: 1.3 !important; font-weight: 700 !important; margin: 6px 0 0; letter-spacing: -.5px; }\nhtml[data-polaroid-forum] #breadcrumbs > h1:last-of-type a { color: var(--pf-text); text-decoration: none; }\nhtml[data-polaroid-forum] #breadcrumbs > .fr { max-width: 100%; font-size: 12px; margin-bottom: 12px; }\nhtml[data-polaroid-forum] #breadcrumbs > .fr a { color: var(--pf-accent) !important; }\nhtml[data-polaroid-forum] .navigation:not(:where(.pf-content-body *)) { background: var(--pf-surface) !important; color: var(--pf-text) !important; padding: 5px 8px !important; border: 1px solid var(--pf-line) !important; border-radius: 7px; font-size: 12px; }\nhtml[data-polaroid-forum] td.navigation:not(:where(.pf-content-body *)) .navpage { display: inline-block; padding: 4px 8px; }\nhtml[data-polaroid-forum] :is(.navigation, .footer):not(:where(.pf-content-body *)) a:any-link { color: var(--pf-accent); }\nhtml[data-polaroid-forum] :is(.navigation, .footer):not(:where(.pf-content-body *)) a:hover { color: var(--pf-text); }\nhtml[data-polaroid-forum] #body_col > div.navigation { margin-top: 16px; }\nhtml[data-polaroid-forum] #kft .pf-empty-decoration { display: none !important; }\nhtml[data-polaroid-forum] .pf-action-group { display: flex; flex-wrap: wrap; gap: 8px; float: none !important; border: 0 !important; background: transparent !important; margin: 14px 0; }\nhtml[data-polaroid-forum] .pf-action-group > .fl { float: none !important; padding: 0 !important; }\nhtml[data-polaroid-forum] .pf-action-group :is(table, tbody) { display: block; }\nhtml[data-polaroid-forum] .pf-action-group tr { display: flex; flex-wrap: wrap; gap: 8px; }\nhtml[data-polaroid-forum] .pf-action-group td { display: block; padding: 0 !important; background: transparent !important; }\nhtml[data-polaroid-forum] .pf-action-group td.form-button { display: inline-flex; align-items: center; padding: 9px 12px !important; background: var(--pf-surface) !important; }\nhtml[data-polaroid-forum] .footer:not(:where(.pf-content-body *)) { background: transparent; color: var(--pf-muted); }\nhtml[data-polaroid-forum] :is(.popup_menu, #search_popup):not(:where(.pf-content-body *)) { z-index: 30; }\nhtml[data-polaroid-forum] .popup_menu:not(:where(.pf-content-body *)) { background: var(--pf-surface) !important; border: 1px solid var(--pf-line) !important; box-shadow: 0 8px 25px #0002; border-radius: 9px; }\nhtml[data-polaroid-forum] .popup_menu:not(:where(.pf-content-body *)) td { background: var(--pf-surface) !important; color: var(--pf-text) !important; padding: 9px !important; }\nhtml[data-polaroid-forum] .pf-topic-section { margin: 10px 0; }\nhtml[data-polaroid-forum] .pf-list-toolbar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 10px 0; }\nhtml[data-polaroid-forum] .pf-filters { display: flex; gap: 15px; flex-wrap: wrap; }\nhtml[data-polaroid-forum] .pf-filter { padding: 6px 0 10px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--pf-muted); font-size: 12px; cursor: pointer; }\nhtml[data-polaroid-forum] .pf-filter[aria-pressed=true] { color: var(--pf-accent); border-bottom-color: var(--pf-accent); font-weight: 650; }\nhtml[data-polaroid-forum] .pf-search { flex: 1 1 220px; min-width: 0; border: 1px solid var(--pf-line); border-radius: 7px; padding: 8px 10px; color: var(--pf-text); background: var(--pf-surface); font-size: 13px; }\nhtml[data-polaroid-forum] .pf-search::placeholder { color: var(--pf-muted); opacity: 1; }\nhtml[data-polaroid-forum] .pf-section-title { margin: 10px 0 5px; color: var(--pf-muted); font-size: 11px; font-weight: 650; text-transform: uppercase; letter-spacing: 1px; }\nhtml[data-polaroid-forum] .pf-native-page table.pf-topic-table { display: block; width: 100% !important; border: 1px solid var(--pf-line) !important; background: var(--pf-surface) !important; border-radius: 12px; border-spacing: 0; }\nhtml[data-polaroid-forum] table.pf-topic-table > tbody { display: block; }\nhtml[data-polaroid-forum] .pf-topic-row { display: grid; grid-template-columns: 19px minmax(0, 1fr) 84px 94px 220px 70px; gap: 10px; align-items: center; padding: 9px 12px; background: transparent !important; }\nhtml[data-polaroid-forum] .pf-topic-row + .pf-topic-row { border-top: 1px solid var(--pf-line); }\nhtml[data-polaroid-forum] .pf-topic-row:nth-child(1 of .pf-topic-row:not([hidden])) { border-top-left-radius: 11px; border-top-right-radius: 11px; }\nhtml[data-polaroid-forum] .pf-topic-row:nth-last-child(1 of .pf-topic-row:not([hidden])) { border-bottom-left-radius: 11px; border-bottom-right-radius: 11px; }\nhtml[data-polaroid-forum] .pf-topic-row > td { display: block !important; min-width: 0; width: auto !important; padding: 0 !important; border: 0 !important; background: transparent !important; color: var(--pf-text) !important; }\nhtml[data-polaroid-forum] .pf-topic-row > .pf-icon-cell { display: none !important; }\nhtml[data-polaroid-forum] .pf-replies-cell { grid-column: 3; font-size: 12px; }\nhtml[data-polaroid-forum] .pf-views-cell { grid-column: 4; font-size: 12px; }\nhtml[data-polaroid-forum] .pf-replies-cell::before, html[data-polaroid-forum] .pf-views-cell::before { display: block; color: var(--pf-muted); font-size: 11px; }\nhtml[data-polaroid-forum] .pf-replies-cell::before { content: \"Antworten\"; }\nhtml[data-polaroid-forum] .pf-views-cell::before { content: \"Aufrufe\"; }\nhtml[data-polaroid-forum] .pf-topic-subject h1 { display: inline; font-size: 15px !important; line-height: 1.45; font-weight: 500; margin: 0; }\nhtml[data-polaroid-forum] .pf-topic-subject h1 a { color: var(--pf-text); text-decoration: none; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-topic-subject h1 a:hover { color: var(--pf-accent); }\nhtml[data-polaroid-forum] .pf-topic-subject .pagenav { display: inline-block; margin-left: 6px; padding: 1px 5px; border-radius: 4px; background: var(--pf-soft); font-size: 11px; text-decoration: none; }\nhtml[data-polaroid-forum] .pf-unread .pf-topic-subject h1 { font-weight: 700; }\nhtml[data-polaroid-forum] .pf-topic-subject > .small { display: inline; font-size: 11px; color: var(--pf-muted); margin-right: 12px; }\nhtml[data-polaroid-forum] .pf-topic-subject > .mblwide { display: none !important; }\nhtml[data-polaroid-forum] .pf-topic-subject > :is(.fr, span.op5) { font-size: 11px; }\nhtml[data-polaroid-forum] .pf-tags { color: var(--pf-accent); font-size: 11px; font-weight: 650; margin-right: 8px; }\nhtml[data-polaroid-forum] .pf-tags:empty { display: none; }\nhtml[data-polaroid-forum] .pf-stats { display: none; color: var(--pf-muted); font-size: 11px; }\nhtml[data-polaroid-forum] .pf-status-cell { grid-column: 1; }\nhtml[data-polaroid-forum] .pf-status-cell img { max-width: 17px; height: auto; }\nhtml[data-polaroid-forum] .pf-status-cell img:not(:last-child) { display: none; }\nhtml[data-polaroid-forum] .pf-latest-cell { grid-column: 5; font-size: 12px; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-latest-cell .small { font-size: 11px; margin-top: 5px; color: var(--pf-muted); }\nhtml[data-polaroid-forum] .pf-save-cell { grid-column: 6; }\nhtml[data-polaroid-forum] .pf-topic-row > .pf-save-cell { display: flex !important; gap: 4px; }\nhtml[data-polaroid-forum] .pf-important { display: inline-flex; align-items: center; justify-content: center; width: 32px; min-height: 36px; padding: 0; border: 1px solid var(--pf-line); border-radius: 8px; font-size: 16px; font-weight: 750; background: transparent; color: var(--pf-muted); cursor: pointer; }\nhtml[data-polaroid-forum] .pf-important[aria-pressed=true], html[data-polaroid-forum] .pf-post-header .pf-post-important-control[aria-pressed=true] { color: var(--pf-on-button) !important; background: var(--pf-button) !important; border-color: var(--pf-button); }\nhtml[data-polaroid-forum] .pf-topic-row.pf-unread { box-shadow: inset 3px 0 var(--pf-accent); background: var(--pf-soft) !important; }\nhtml[data-polaroid-forum] .pf-topic-row.pf-priority:not(.pf-unread) { box-shadow: inset 3px 0 var(--pf-accent); }\nhtml[data-polaroid-forum] .pf-unread .pf-tags { font-weight: 750; color: var(--pf-text); }\nhtml[data-polaroid-forum] .pf-bookmark { display: inline-flex; align-items: center; justify-content: center; width: 32px; min-height: 36px; padding: 0; background: transparent; color: var(--pf-muted); border: 1px solid var(--pf-line); border-radius: 8px; font-size: 18px; cursor: pointer; }\nhtml[data-polaroid-forum] .pf-bookmark:hover, html[data-polaroid-forum] .pf-bookmark[aria-pressed=true] { color: var(--pf-accent); background: var(--pf-soft); }\nhtml[data-polaroid-forum] .pf-announcements { border-left: 3px solid var(--pf-brand) !important; }\nhtml[data-polaroid-forum] .pf-announcements h1 { font-weight: 650; }\nhtml[data-polaroid-forum] .pf-pinned { margin: 10px 0; border: 1px solid var(--pf-line); border-radius: 9px; background: var(--pf-surface); }\nhtml[data-polaroid-forum] .pf-pinned > summary { padding: 7px 12px; font-size: 12px; font-weight: 600; color: var(--pf-text); cursor: pointer; }\nhtml[data-polaroid-forum] .pf-pinned > table { border: 0 !important; border-top: 1px solid var(--pf-line) !important; border-radius: 0 0 11px 11px; }\nhtml[data-polaroid-forum] :is(.pf-empty, .pf-list-info, .pf-notice) { font-size: 12px; color: var(--pf-muted); margin: 13px 0; }\nhtml[data-polaroid-forum] .pf-notice { color: var(--pf-accent); }\nhtml[data-polaroid-forum] .pf-notice:empty { margin: 0; }\nhtml[data-polaroid-forum] .pf-native-sort { color: var(--pf-muted); font-size: 12px; margin: 15px 0; }\nhtml[data-polaroid-forum] .pf-native-sort summary { cursor: pointer; padding: 8px 0; }\nhtml[data-polaroid-forum] .pf-native-sort :is(th, td) { background: var(--pf-soft) !important; padding: 9px !important; font-size: 12px; }\nhtml[data-polaroid-forum] table.pf-forum-table { display: block; border-spacing: 0; }\nhtml[data-polaroid-forum] .pf-forum-table > tbody { display: block; }\nhtml[data-polaroid-forum] .pf-forum-columns { display: none; }\nhtml[data-polaroid-forum] .pf-forum-table th { background: transparent !important; color: var(--pf-muted); font-size: 11px; padding: 8px; }\nhtml[data-polaroid-forum] .pf-forum-table .category { display: block; text-align: left; color: var(--pf-text); padding: 18px 0; font-size: 18px; border: 0 !important; }\nhtml[data-polaroid-forum] .pf-forum-table .category .small { padding-left: 0 !important; font-size: 12px; color: var(--pf-muted); }\nhtml[data-polaroid-forum] .pf-forum-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) repeat(var(--pf-stat-count, 2), minmax(52px, 65px)) minmax(180px, 26%); gap: 12px; align-items: start; margin: 6px 0; padding: 10px 12px; border: 1px solid var(--pf-line); border-radius: 9px; background: var(--pf-surface); }\nhtml[data-polaroid-forum] .pf-forum-row > td { display: block !important; width: auto !important; min-width: 0; max-width: none !important; background: transparent !important; color: var(--pf-text); padding: 0 !important; border: 0 !important; border-radius: 0 !important; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-forum-icon img { display: block; max-width: 20px; height: auto; margin-top: 3px; }\nhtml[data-polaroid-forum] .pf-forum-row .forumtitle > a { color: var(--pf-text); font-size: 15px; font-weight: 650; text-decoration: none; }\nhtml[data-polaroid-forum] .pf-forum-row :is(.forumdescript, .forum_extras, .small) { color: var(--pf-muted); font-size: 12px; margin-top: 2px; padding-left: 0 !important; }\nhtml[data-polaroid-forum] .pf-forum-stat { text-align: left; font-size: 13px; white-space: normal !important; }\nhtml[data-polaroid-forum] .pf-stat-label { display: block; color: var(--pf-muted); font-size: 11px; line-height: 1.5; margin-bottom: 2px; font-weight: 400; }\nhtml[data-polaroid-forum] .pf-forum-latest { font-size: 12px; }\nhtml[data-polaroid-forum] .pf-forum-latest > div { margin-left: 0 !important; }\nhtml[data-polaroid-forum] .pf-forum-latest div { overflow: visible !important; white-space: normal !important; }\nhtml[data-polaroid-forum] .pf-forum-latest > img { display: none; }\nhtml[data-polaroid-forum] :is(.form-button, .pf-button):not(:where(.pf-content-body *)) { background: var(--pf-surface) !important; color: var(--pf-text) !important; border: 1px solid var(--pf-line) !important; border-radius: 8px; padding: 9px 12px !important; box-shadow: none !important; font-size: 13px; cursor: pointer; white-space: normal; }\nhtml[data-polaroid-forum] :is(.form-button, .pf-button):not(:where(.pf-content-body *)) a { color: inherit; }\nhtml[data-polaroid-forum] .form-button:not(:where(td, .pf-content-body *)) { display: inline-flex; align-items: center; }\nhtml[data-polaroid-forum] .major-button:not(:where(.pf-content-body *)) { background: var(--pf-button) !important; color: var(--pf-on-button) !important; border-color: var(--pf-button) !important; }\nhtml[data-polaroid-forum] :is(.form-input, .form-select, textarea):not(:where(.pf-content-body *)) { background: var(--pf-surface) !important; color: var(--pf-text) !important; border: 1px solid var(--pf-line) !important; border-radius: 7px; padding: 8px; max-width: 100%; }\nhtml[data-polaroid-forum] table.pf-post { display: block; border: 1px solid var(--pf-line); border-radius: 10px; background: var(--pf-surface); margin: 14px 0; width: 100%; --pf-post-inset: clamp(12px, 2vw, 22px); }\nhtml[data-polaroid-forum] table.pf-post:is(.pf-new-post, .pf-post-important) { box-shadow: inset 3px 0 var(--pf-accent); }\nhtml[data-polaroid-forum] table.pf-post > tbody { display: flex; flex-direction: column; }\nhtml[data-polaroid-forum] table.pf-post > tbody > tr { display: block; min-width: 0; }\nhtml[data-polaroid-forum] table.pf-post > tbody > tr > td { display: block; width: auto !important; min-width: 0; color: var(--pf-text); background: transparent !important; border: 0; padding: 0 var(--pf-post-inset); }\nhtml[data-polaroid-forum] .pf-post .pf-author-duplicate { display: none !important; }\nhtml[data-polaroid-forum] .pf-post .pf-author-row { order: -2; }\nhtml[data-polaroid-forum] .pf-post .pf-post-header { order: -1; scroll-margin-top: 55px; }\nhtml[data-polaroid-forum] .pf-post .pf-author { display: grid !important; grid-template-columns: auto minmax(0, 1fr) auto; align-items: start; column-gap: 10px; padding: 12px var(--pf-post-inset) 4px !important; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-author .author-picture { grid-column: 1; grid-row: 1 / span 3; margin: 0; }\nhtml[data-polaroid-forum] .pf-author .author-picture > a { display: block; float: none !important; text-decoration: none; }\nhtml[data-polaroid-forum] .pf-author .author-picture :is(a, span, img) { width: 36px !important; height: 36px !important; min-width: 0 !important; min-height: 0 !important; max-width: 36px !important; font-size: 19px !important; line-height: 36px !important; border-radius: 50%; object-fit: cover; }\nhtml[data-polaroid-forum] .pf-author .avatar-none { background: var(--pf-soft) !important; color: var(--pf-accent) !important; text-align: center; }\nhtml[data-polaroid-forum] .pf-author .author-name { grid-column: 2; font-size: 14px; font-weight: 650; }\nhtml[data-polaroid-forum] :is(.pf-author .author-name, .pf-topic-subject > .small, .pf-latest-cell .small, .pf-forum-row .forum_extras) a { color: var(--pf-accent) !important; }\nhtml[data-polaroid-forum] .pf-author :is(.author-title, .author-groups) { grid-column: 2; font-size: 11px; color: var(--pf-muted); clear: none !important; }\nhtml[data-polaroid-forum] .pf-author .author-groups { display: flex; flex-wrap: wrap; margin: 2px 0 !important; }\nhtml[data-polaroid-forum] .pf-profile-info { grid-column: 3; grid-row: 1 / span 3; max-width: 36vw; color: var(--pf-muted); font-size: 12px; }\nhtml[data-polaroid-forum] .pf-profile-info summary { color: var(--pf-muted) !important; cursor: pointer; }\nhtml[data-polaroid-forum] .pf-profile-info summary::before { color: inherit !important; }\nhtml[data-polaroid-forum] .pf-profile-info > .fr { float: none !important; margin-top: 8px; }\nhtml[data-polaroid-forum] .pf-post-header .subjecttable { padding-bottom: 8px !important; font-size: 12px; }\nhtml[data-polaroid-forum] .pf-post-header .subjecttable .truncate { white-space: normal !important; overflow: visible !important; }\nhtml[data-polaroid-forum] .pf-post-meta { display: flex !important; flex-wrap: wrap; align-items: center; gap: 2px 8px; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-post-header .subjecttable .bold { font-weight: 650; }\nhtml[data-polaroid-forum] .pf-post-header .subjecttable .iblock { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; max-width: 100%; }\nhtml[data-polaroid-forum] .pf-post-header .op5:has(.pf-header-action) { opacity: 1; }\nhtml[data-polaroid-forum] .pf-post-header .pf-header-action { display: inline-flex; align-items: center; gap: 5px; min-height: 32px; padding: 4px 6px; border: 1px solid transparent; border-radius: 6px; color: var(--pf-text) !important; background: transparent; font-size: 12px !important; font-style: normal; text-decoration: none; cursor: pointer; }\nhtml[data-polaroid-forum] .pf-header-action-label { font: 500 12px/1.4 \"Segoe UI\", Arial, sans-serif; }\nhtml[data-polaroid-forum] .pf-header-action:hover { background: var(--pf-soft); }\nhtml[data-polaroid-forum] table.pf-post > tbody > tr > .post-content { max-width: none; padding-block: 4px 10px !important; }\n/* Überbreite Beiträge scrollen als Ganzes. Ihre Tabellen, Bilder und Codeblöcke behalten ihr Boxmodell. */\nhtml[data-polaroid-forum] .pf-content-body { max-width: 100%; overflow-x: auto; }\nhtml[data-polaroid-forum] .pf-native-page :where(.pf-content-body, .pf-content-body *)[data-pf-content-palette]:not(:where([data-pf-content-palette=accent])) { --pf-content-fill: var(--pf-content-paper); background-color: var(--pf-content-fill) !important; border-color: var(--pf-line) !important; }\nhtml[data-polaroid-forum] .pf-native-page :where(.pf-content-body, .pf-content-body *)[data-pf-content-palette]:not(:where([data-pf-content-palette=accent], [data-pf-content-palette=banner])) { background-image: none !important; }\nhtml[data-polaroid-forum] .pf-native-page [data-pf-content-palette]:is([data-pf-content-palette=card], [data-pf-content-palette=code]) { --pf-content-paper: var(--pf-surface); color: var(--pf-text) !important; }\nhtml[data-polaroid-forum] .pf-native-page [data-pf-content-palette]:is([data-pf-content-palette=panel], [data-pf-content-palette=menu], [data-pf-content-palette=chip]) { --pf-content-paper: var(--pf-soft); color: var(--pf-text) !important; }\nhtml[data-polaroid-forum] .pf-native-page [data-pf-content-palette=panel] { border-inline-start-color: var(--pf-accent) !important; }\nhtml[data-polaroid-forum] .pf-native-page [data-pf-content-palette=title] { --pf-content-paper: var(--pf-button); color: var(--pf-on-button) !important; }\nhtml[data-polaroid-forum] .pf-native-page [data-pf-content-palette=decoration] { --pf-content-paper: var(--pf-accent); }\nhtml[data-polaroid-forum] .pf-native-page [data-pf-content-palette=banner] { --pf-content-paper: var(--pf-button); background-blend-mode: luminosity !important; }\nhtml[data-polaroid-forum] .pf-content-body [data-pf-content-palette=menu] :where(a, button):is(:hover, :focus-visible) { color: var(--pf-text) !important; background-color: var(--pf-surface) !important; }\nhtml[data-polaroid-forum] .pf-content-body .pf-content-title-block { display: block !important; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-content-body [data-pf-content-palette=accent] { color: var(--pf-accent) !important; }\nhtml[data-polaroid-forum] :where(.pf-content-body) .ubbcode-block:has(> :where(.ubbcode-header + .ubbcode-body)):not(:where([bgcolor])) { background-color: var(--pf-soft); }\nhtml[data-polaroid-forum] :where(.pf-content-body .ubbcode-block) :is(.ubbcode-header, .ubbcode-body):not(:where([bgcolor])) { background-color: transparent; }\nhtml[data-polaroid-forum] .pf-native-page :is(.pf-content-body.pf-content-contrast, .pf-content-body .pf-content-contrast) { color: var(--pf-content-ink) !important; }\nhtml[data-polaroid-forum] table.pf-post > tbody > tr > .post-options { padding: 4px var(--pf-post-inset) 9px !important; font-size: 12px; white-space: normal; }\nhtml[data-polaroid-forum] .pf-post .post-options:not(:where(.pf-content-body *)) span { white-space: normal; }\nhtml[data-polaroid-forum] .pf-post .post-options:not(:where(.pf-content-body *)) > .fr { float: none !important; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }\nhtml[data-polaroid-forum] .pf-native-page .post-buttons:not(:where(.pf-content-body *)) { display: inline-flex; flex-wrap: wrap; gap: 8px; background: transparent !important; border: 0 !important; padding: 0 !important; max-width: 100%; }\nhtml[data-polaroid-forum] .pf-native-page .post-buttons:not(:where(.pf-content-body *)) a { display: inline-flex; align-items: center; min-height: 32px; font-size: 13px !important; color: var(--pf-text) !important; background: var(--pf-surface) !important; border: 1px solid var(--pf-line); border-radius: 7px; margin: 0; padding: 6px 10px !important; text-decoration: none; white-space: normal; overflow-wrap: anywhere; }\nhtml[data-polaroid-forum] .pf-native-page .post-buttons:not(:where(.pf-content-body *)) a:hover { background: var(--pf-soft) !important; }\nhtml[data-polaroid-forum] table.pf-post > tbody > tr > .post-likes { padding: 6px var(--pf-post-inset) !important; color: var(--pf-muted) !important; border-top: 1px solid var(--pf-line) !important; font-size: 12px; }\nhtml[data-polaroid-forum] .pf-signature { color: var(--pf-muted); margin: 9px 0 0; }\nhtml[data-polaroid-forum] .pf-signature summary { cursor: pointer; }\nhtml[data-polaroid-forum] .pf-signature div.signature { display: block !important; margin-top: 10px; }\nhtml[data-polaroid-forum] .pf-new-label { color: var(--pf-accent); font-size: 12px; font-weight: 650; }\nhtml[data-polaroid-forum] .pf-jump { display: inline-flex; align-items: center; min-height: 32px; padding: 3px 6px; font-size: 13px; }\nhtml[data-polaroid-forum] .pf-thread-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 12px 0; }\nhtml[data-polaroid-forum] .pf-action-group .pf-thread-tools { margin: 0; }\nhtml[data-polaroid-forum] .pf-thread-bookmark { width: auto; min-height: 40px; padding: 8px 12px; margin: 0; border: 1px solid var(--pf-line); font-size: 13px; }\nhtml[data-polaroid-forum] #texteditor { box-sizing: border-box; width: 100% !important; max-width: 100%; min-height: 140px; padding: 15px; font-size: 15px; line-height: 1.6; }\nhtml[data-polaroid-forum] .pf-editor { width: 100% !important; max-width: 100%; table-layout: fixed; }\nhtml[data-polaroid-forum] .pf-editor :is(.alt-1, .alt-2) { background: var(--pf-surface) !important; color: var(--pf-text) !important; }\nhtml[data-polaroid-forum] .pf-editor .tdheader { background: var(--pf-soft) !important; color: var(--pf-text) !important; padding: 12px; }\nhtml[data-polaroid-forum] .pf-editor .tdheader a { color: var(--pf-accent) !important; }\nhtml[data-polaroid-forum] .pf-editor textarea::placeholder { color: var(--pf-muted); opacity: 1; }\nhtml[data-polaroid-forum] .pf-editor :is(button[type=submit], input[type=submit]):not(:where(.pf-content-body *)) { background: var(--pf-button); color: var(--pf-on-button); border: 1px solid var(--pf-button); border-radius: 7px; padding: 7px 11px; cursor: pointer; }\nhtml[data-polaroid-forum] .pf-editor-page { display: block !important; }\nhtml[data-polaroid-forum] .pf-editor-page #Subject { width: 100% !important; max-width: 100%; box-sizing: border-box; margin: 7px 0 20px; }\nhtml[data-polaroid-forum] .pf-editor-page #texteditor { display: block; min-height: 220px !important; max-height: 60vh; resize: vertical !important; overflow: auto !important; margin-bottom: 20px !important; }\nhtml[data-polaroid-forum] .pf-editor-page fieldset { min-width: 0; border: 1px solid var(--pf-line) !important; border-radius: 9px; padding: 12px 15px; margin: 16px 0; }\nhtml[data-polaroid-forum] .pf-editor-page legend { padding: 0 7px; font-size: 13px; font-weight: 650; }\nhtml[data-polaroid-forum] .pf-editor-page :is(input[type=checkbox],input[type=radio]) { accent-color: var(--pf-button); }\nhtml[data-polaroid-forum] .pf-editor-page fieldset label { display: inline-flex; align-items: center; gap: 5px; padding: 4px; }\nhtml[data-polaroid-forum] .pf-editor-page input[name=preview] { margin-left: 8px; }\nhtml[data-polaroid-forum] .markup_panel { width: 100%; background: var(--pf-soft) !important; border: 1px solid var(--pf-line) !important; border-radius: 9px 9px 0 0; }\nhtml[data-polaroid-forum] .markup_panel :is(tbody,tr) { display: block; }\nhtml[data-polaroid-forum] .markup_panel td { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; background: transparent !important; padding: 6px !important; }\nhtml[data-polaroid-forum] .markup_panel .nw { display: inline-flex; flex-wrap: wrap; gap: 3px; white-space: normal !important; }\nhtml[data-polaroid-forum] .markup_panel [onclick] { display: inline-flex; justify-content: center; align-items: center; width: 34px; height: 34px; border: 1px solid transparent !important; border-radius: 6px; color: var(--pf-text) !important; background: transparent !important; cursor: pointer; }\nhtml[data-polaroid-forum] .markup_panel [onclick]:hover { background: var(--pf-surface) !important; border-color: var(--pf-line) !important; }\nhtml[data-polaroid-forum] .markup_panel .divider { height: 24px; border-left: 1px solid var(--pf-line); }\nhtml[data-polaroid-forum] :is(.markup_panel_popup,#textcolor) { max-width: calc(100vw - 28px); box-sizing: border-box; background: var(--pf-surface) !important; color: var(--pf-text) !important; border: 1px solid var(--pf-line) !important; border-radius: 8px; padding: 8px; box-shadow: 0 8px 25px #0003; }\nhtml[data-polaroid-forum] :is(.markup_panel_popup,#textcolor,.popup_menu) { max-height: 65vh; overflow: auto; }\nhtml[data-polaroid-forum] .markup_panel_popup > div { padding: 7px 9px; color: var(--pf-text) !important; background: var(--pf-surface) !important; cursor: pointer; white-space: normal; }\nhtml[data-polaroid-forum] .markup_panel_popup > div:hover { color: var(--pf-on-button) !important; background: var(--pf-button) !important; }\nhtml[data-polaroid-forum] #colors-table td { min-width: 20px; height: 20px; padding: 2px; border: 1px solid var(--pf-line); cursor: pointer; }\nhtml[data-polaroid-forum] .pf-reference { width: 100%; border: 1px solid var(--pf-line); border-radius: 11px; margin: 18px 0; }\nhtml[data-polaroid-forum] .pf-reference > tbody > tr { display: flex; flex-wrap: wrap; }\nhtml[data-polaroid-forum] .pf-reference > tbody > tr > td { display: block; flex: 1 1 100%; width: auto !important; min-width: 0; max-width: 100%; padding: 15px !important; }\nhtml[data-polaroid-forum] .pf-reference .author-content.mblthin { display: none !important; }\nhtml[data-polaroid-forum] .pf-reference > tbody > tr > .post-content { max-width: none !important; }\nhtml[data-polaroid-forum] .pf-search-columns :is(select[multiple],input[name=Words],input[name=Name]) { width: 100%; }\nhtml[data-polaroid-forum] .pf-search-results, html[data-polaroid-forum] .pf-search-results > tbody { display: block; }\nhtml[data-polaroid-forum] .pf-search-results-header { display: none; }\nhtml[data-polaroid-forum] .pf-search-result { display: grid; grid-template-columns: 20px minmax(0,1fr) 120px 110px 130px; gap: 12px; padding: 17px 8px; border-bottom: 1px solid var(--pf-line); }\nhtml[data-polaroid-forum] .pf-search-result > td { display: block; min-width: 0; width: auto !important; padding: 0 !important; white-space: normal !important; overflow-wrap: anywhere; background: transparent !important; }\nhtml[data-polaroid-forum] .pf-search-result > td:nth-child(2) { font-size: 14px; font-weight: 600; }\nhtml[data-polaroid-forum] .pf-pagination-group { float: none !important; max-width: 100%; border: 0 !important; background: transparent !important; margin: 12px 0; }\nhtml[data-polaroid-forum] .pf-pagination-group .pagination { display: block; max-width: 100%; overflow-x: auto; }\nhtml[data-polaroid-forum] .pagination:not(:where(.pf-content-body *)) > tbody { display: table; width: max-content; }\nhtml[data-polaroid-forum] .pagination:not(:where(.pf-content-body *)) td { padding: 8px 11px; white-space: nowrap; }\n@media (max-width: 950px) {\n  html[data-polaroid-forum] .pf-search-result { grid-template-columns: 20px minmax(0,1fr); }\n  html[data-polaroid-forum] .pf-search-result > td:nth-child(n+2) { grid-column: 2; }\n  html[data-polaroid-forum] .pf-search-result .pf-stat-label { display: inline; margin-right: 8px; }\n  html[data-polaroid-forum] .pf-forum-row { grid-template-columns: 24px repeat(3, minmax(0, 1fr)); gap: 14px; }\n  html[data-polaroid-forum] .pf-forum-icon { grid-column: 1; grid-row: 1; }\n  html[data-polaroid-forum] .pf-forum-row .forumtitle { grid-column: 2 / -1; grid-row: 1; }\n  html[data-polaroid-forum] .pf-forum-stat:nth-child(3) { grid-column: 2; }\n  html[data-polaroid-forum] .pf-forum-latest { grid-column: 2 / -1; border-top: 1px solid var(--pf-line) !important; padding-top: 12px !important; }\n}\n@media (max-width: 1050px) {\n  html[data-polaroid-forum] .pf-topic-row { grid-template-columns: 18px minmax(0, 1fr) 70px; gap: 8px; }\n  html[data-polaroid-forum] .pf-topic-row > :is(.pf-replies-cell, .pf-views-cell) { display: none !important; }\n  html[data-polaroid-forum] .pf-stats { display: inline; }\n  html[data-polaroid-forum] .pf-latest-cell { grid-column: 2; grid-row: 2; }\n  html[data-polaroid-forum] .pf-save-cell { grid-column: 3; grid-row: 1; }\n}\n@media (max-width: 700px) {\n  html[data-polaroid-forum] .pf-search-table, html[data-polaroid-forum] .pf-search-table > tbody, html[data-polaroid-forum] .pf-search-table > tbody > tr { display: block; width: 100%; }\n  html[data-polaroid-forum] .pf-search-columns { display: flex; flex-direction: column; }\n  html[data-polaroid-forum] .pf-search-columns > td { display: block; width: 100% !important; min-width: 0; }\n  html[data-polaroid-forum] .pf-shell { width: 100%; margin: 0; border: 0; border-radius: 0; }\n  html[data-polaroid-forum] .pf-layout { display: block; }\n  html[data-polaroid-forum] .pf-brandbar { padding: 10px; flex-wrap: wrap; }\n  html[data-polaroid-forum] .pf-brand { font-size: 20px; }\n  html[data-polaroid-forum] .pf-theme-label { font-size: 11px; }\n  html[data-polaroid-forum] .pf-brand-tools { justify-content: flex-start; gap: 8px; }\n  html[data-polaroid-forum] .pf-main { padding: 10px; border-radius: 0; }\n  html[data-polaroid-forum] #breadcrumbs > .fr { float: none !important; display: block; margin-left: 0 !important; }\n  html[data-polaroid-forum] #breadcrumbs > h1:last-of-type { font-size: 24px !important; }\n  html[data-polaroid-forum] .pf-filters { gap: 11px; }\n  html[data-polaroid-forum] .pf-filter { font-size: 11px; }\n  html[data-polaroid-forum] .pf-topic-row { padding: 17px 12px; }\n  html[data-polaroid-forum] .pf-topic-subject h1 { font-size: 14px !important; }\n  html[data-polaroid-forum] .pf-topic-subject .pagenav { display: inline-block; margin-top: 5px; }\n  html[data-polaroid-forum] .pf-forum-row { padding: 15px 12px; gap: 12px; }\n  html[data-polaroid-forum] .pf-native-sort table { table-layout: fixed; width: 100%; }\n  html[data-polaroid-forum] .pf-native-sort :is(th, td) { overflow-wrap: anywhere; font-size: 11px; padding: 5px !important; }\n}\n@media (pointer: coarse) {\n  html[data-polaroid-forum] :is(.pf-bookmark, .pf-filter, .form-button, summary, .post-options a, .pf-header-action):not(:where(.pf-content-body *)) { min-height: 44px; }\n  html[data-polaroid-forum] :is(input, select, textarea):not(:where(.pf-content-body *)) { font-size: 16px !important; }\n}\n";
const forumIcon = "data:image/png;base64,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";
const style = document.createElement('style');
style.id = 'polaroid-forum-style'; style.textContent = stylesheet;

function attachStyle() {
  if (!style.isConnected) (document.head || pageState.page).append(style);
}

function detachStyle() { style.remove(); }

// Modul: theme.mjs
// Helle oder dunkle Darstellung anwenden.





const media = matchMedia('(prefers-color-scheme: dark)');

function showTheme() {
  pageState.page.dataset.polaroidForum = store.preferences.theme === 'system' ? (media.matches ? 'dark' : 'light') : store.preferences.theme;
}

function applyTheme() {
  showTheme();
  markAllContents();
  if (!pageState.refreshing) withoutObservation(readableContent);
}

// Modul: shell.mjs
// Rahmen mit Kopfzeile, Darstellungsauswahl und nativem Forum.







let shell = null;

const hasShell = () => !!shell;

function makeShell() {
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

function updateThemeSelection() {
  const select = document.querySelector('.pf-theme'); if (select) select.value = store.preferences.theme;
}

// Modul: thread-tools.mjs
// Themenwerkzeuge und Sprungziele der Themenansicht.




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

function enhancePostJumps() {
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

function enhanceThreadBookmark() {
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

// Modul: page.mjs
// Geöffnete Seite aufbereiten und Markierungen überall anzeigen.















function updateMarks() {
  if (!hasShell()) return;
  updateLists();
  if (document.body) withoutObservation(() => { enhancePosts(); enhancePostJumps(); updateThreadBookmark(); });
  updateCollectionCount();
}

onMarksChanged(updateMarks, updateCollectionCount);

function rememberMarkedTitles() {
  let changed = rememberListedTitles();
  const threadId = document.querySelector('#pf-thread-bookmark')?.dataset.pfBookmark;
  if (threadId && (store.preferences.bookmarks.includes(threadId) || store.preferences.important.includes(threadId))) changed = rememberTitle(threadId) || changed;
  for (const control of document.querySelectorAll('[data-pf-important-post][aria-pressed=true]')) changed = rememberTitle(control.dataset.pfImportantPost, true) || changed;
  return changed;
}

function refreshPage() {
  pageState.refreshing = true;
  try {
    makeShell(); if (!hasShell()) return;
    for (const content of nativeElements('#body_col td.post-content')) {
      if (content.parentElement.closest('td.post-content')) continue;
      const body = content.querySelector(':scope > .post_inner') || content;
      body.classList.add('pf-content-body');
    }
    for (const cell of nativeElements(topicCells)) {
      if (cell.closest('#body_col') && cell.tagName === 'TD') enhanceRow(cell.closest('tr'), cell);
    }
    updateLists();
    enhanceForums(); enhancePosts(); enhanceNativeUI(); readableContent(); enhanceThreadBookmark(); enhancePostJumps(); keyboardControls(); fitNativeMenus();
    if (rememberMarkedTitles()) save();
  } finally { pageState.refreshing = false; }
}

// Modul: lifecycle.mjs
// Start, Seitenwechsel und Browser-Rückkehr.












let bootTimer = null;

function refresh() {
  if (!pageState.suspended) withoutObservation(refreshPage);
}

function refreshAll() { markAllContents(); refresh(); }

function initialize() {
  if (pageState.initialized || document.readyState === 'loading') return;
  pageState.initialized = true;
  document.removeEventListener('readystatechange', initialize);
  try { refresh(); if (document.body) observe(); }
  finally {
    clearTimeout(bootTimer); delete pageState.page.dataset.pfLoading;
    if (!hasShell()) { detachStyle(); delete pageState.page.dataset.polaroidForum; }
  }
}

function suspend() {
  pageState.suspended = true; stopObserving(); abortThreadResolution(); cancelPendingRefresh(); cancelMenus();
}

function resume() {
  if (!pageState.suspended) return;
  pageState.suspended = false; markAllContents();
  if (reloadPreferences()) {
    updateThemeSelection();
    if (hasShell()) applyTheme();
  }
  refresh(); if (hasShell()) withoutObservation(updateMarks); observe();
}

function start() {
  const page = document.documentElement;
  pageState.page = page;
  setObserver(createChangeWatcher(refresh));
  showTheme();
  page.dataset.pfLoading = '';
  attachStyle();
  // Bei einem stockenden oder unbekannten Seitenaufbau bleibt der Inhalt erreichbar.
  bootTimer = setTimeout(() => { delete page.dataset.pfLoading; }, 2000);
  window.__polaroidExtendedForum = { refresh: refreshAll };
  if (document.readyState === 'loading') {
    // Der DOM ist vor verzögerten defer-/Modulscripts vollständig verfügbar.
    document.addEventListener('readystatechange', initialize);
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  }
  else initialize();
  document.addEventListener('click', scheduleMenus); document.addEventListener('keydown', scheduleMenus);
  media.addEventListener('change', () => { if (store.preferences.theme === 'system' && hasShell()) applyTheme(); });
  window.addEventListener('hashchange', () => { if (!/^#Post\d+$/.test(location.hash)) refreshAll(); });
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
}

// Modul: main.mjs
// Einstieg: starten, sobald das Wurzelelement der Seite vorhanden ist.


if (document.documentElement) start();
else {
  const rootObserver = new MutationObserver(() => {
    if (!document.documentElement) return;
    rootObserver.disconnect(); start();
  });
  rootObserver.observe(document, { childList: true });
}
})();
