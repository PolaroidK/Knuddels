// Unlesbare Textfarben in Beiträgen gezielt korrigieren.
import { applyContentPalette, clearStyled, markStyled } from './content-palette.mjs';
import { model } from './model.mjs';
import { pageState } from './page-state.mjs';

const knownContents = new WeakSet(), dirtyContents = new Set();
let contrastAll = true;

export function markAllContents() { contrastAll = true; }

export function markDirtyContent(content) { dirtyContents.add(content); }

export function readableContent() {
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
