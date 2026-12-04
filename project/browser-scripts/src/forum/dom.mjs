// Eigene Elemente erzeugen und native Elemente außerhalb von Beiträgen finden.
export const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const ui = (tag, className, text) => {
  const node = element(tag, className, text); node.dataset.pfUi = ''; return node;
};

export const button = (text, action, className = 'pf-button') => {
  const node = ui('button', className, text); node.type = 'button'; node.addEventListener('click', action); return node;
};

export const nativeElements = (selector, root = document) => [...root.querySelectorAll(selector)]
  .filter(node => !node.closest('.pf-content-body'));
