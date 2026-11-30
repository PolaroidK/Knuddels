// Gestaltete Beiträge auf die Forum-Farben abbilden.
const styledContentNodes = new Set();

export function markStyled(node) { styledContentNodes.add(node); }

// Nur eigene Korrekturen zurücknehmen; originale Farben und Inhalte bleiben erhalten.
export function clearStyled(contents) {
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

export function applyContentPalette(node, style, background, inCard) {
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
