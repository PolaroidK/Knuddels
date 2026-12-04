// Relevante Seitenänderungen erkennen und gebündelt weitergeben.
import { markAllContents, markDirtyContent } from './content-contrast.mjs';
import { pageState } from './page-state.mjs';
import { topicCells } from './topic-list.mjs';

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

export function createChangeWatcher(refresh) {
  return new MutationObserver(changes => {
    // Jede Änderung prüfen, damit alle betroffenen Beiträge vorgemerkt werden.
    const relevant = changes.filter(isRelevant).length > 0;
    if (relevant && timer === null && !pageState.suspended) timer = setTimeout(() => { timer = null; refresh(); }, 80);
  });
}

export function cancelPendingRefresh() { clearTimeout(timer); timer = null; }
