// Kleine DOM-Testumgebung für Zustandswechsel; kein Browser- oder Layout-Ersatz.
function createElement(tagName) {
  const attributes = {}, listeners = {}, classes = new Set();
  const node = { tagName: tagName.toLowerCase(), children: [], parentNode: null, hidden: false, disabled: false, dataset: {}, attributes, listeners, ownText: '' };
  Object.defineProperty(node, 'textContent', {
    get() { return node.ownText + node.children.map((child) => child.textContent).join(''); },
    set(value) { node.children.forEach((child) => { child.parentNode = null; }); node.children = []; node.ownText = String(value); }
  });
  Object.defineProperty(node, 'className', { get: () => Array.from(classes).join(' '), set(value) { classes.clear(); String(value).split(/\s+/).filter(Boolean).forEach((name) => classes.add(name)); } });
  node.classList = {
    add(...names) { names.forEach((name) => classes.add(name)); },
    remove(...names) { names.forEach((name) => classes.delete(name)); },
    contains(name) { return classes.has(name); },
    toggle(name, force) { const active = force === undefined ? !classes.has(name) : force; if (active) { classes.add(name); } else { classes.delete(name); } return active; }
  };
  node.appendChild = (child) => { if (child.parentNode) { child.remove(); } node.children.push(child); child.parentNode = node; return child; };
  Object.defineProperty(node, 'firstChild', { get: () => node.children[0] || null });
  node.insertBefore = (child, reference) => {
    if (!reference) { return node.appendChild(child); }
    if (child === reference) { return child; }
    if (child.parentNode) { child.remove(); }
    const index = node.children.indexOf(reference);
    if (index < 0) { throw new Error('DOM-Referenz gehört nicht zum Ziel.'); }
    node.children.splice(index, 0, child); child.parentNode = node; return child;
  };
  node.remove = () => { if (node.parentNode) { const parent = node.parentNode; parent.children.splice(parent.children.indexOf(node), 1); node.parentNode = null; } };
  node.setAttribute = (name, value) => {
    attributes[name] = String(value);
    if (name === 'class') { node.className = value; }
    if (name === 'id') { node.id = String(value); }
    if (name === 'hidden') { node.hidden = true; }
    if (name.startsWith('data-')) { node.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = String(value); }
  };
  node.getAttribute = (name) => attributes[name] ?? null;
  node.addEventListener = (name, callback) => { (listeners[name] ||= []).push(callback); };
  node.dispatch = (name, event = {}) => { (listeners[name] || []).forEach((callback) => callback({ target: node, ...event })); };
  node.matches = (selector) => {
    if (selector === '*') { return node.tagName !== '#text'; }
    const compound = selector.match(/^([^\[]+)(\[[^\]]+\])$/);
    if (compound) { return node.matches(compound[1]) && node.matches(compound[2]); }
    if (selector.startsWith('#')) { return node.id === selector.slice(1); }
    if (selector.startsWith('.')) { return selector.slice(1).split('.').every((name) => classes.has(name)); }
    const taggedClasses = selector.match(/^([a-z][\w-]*)\.([\w.-]+)$/);
    if (taggedClasses) { return node.tagName === taggedClasses[1] && taggedClasses[2].split('.').every((name) => classes.has(name)); }
    const attribute = selector.match(/^\[([^=\]]+)(?:=["']?([^"'\]]+)["']?)?\]$/);
    if (attribute) {
      const key = attribute[1].startsWith('data-') ? attribute[1].slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()) : null;
      const value = key ? node.dataset[key] : attributes[attribute[1]];
      return value !== undefined && (attribute[2] === undefined || String(value) === attribute[2]);
    }
    return node.tagName === selector;
  };
  node.querySelectorAll = (selector) => node.children.flatMap((child) => (child.matches(selector) ? [child] : []).concat(child.querySelectorAll(selector)));
  node.querySelector = (selector) => node.querySelectorAll(selector)[0] || null;
  node.closest = (selector) => node.matches(selector) ? node : node.parentNode && node.parentNode.closest(selector);
  node.style = { setProperty(name, value) { this[name] = String(value); }, getPropertyValue(name) { return this[name] || ''; } };
  return node;
}

function parsePage(markup) {
  const root = createElement('document'), stack = [root];
  const html = markup.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  const tokens = html.match(/<[^>]+>|[^<]+/g) || [];
  tokens.forEach((token) => {
    const closing = token.match(/^<\/([\w-]+)/);
    if (closing) { while (stack.length > 1) { if (stack.pop().tagName === closing[1].toLowerCase()) { break; } } return; }
    const opening = token.match(/^<([a-z][\w-]*)\b([^>]*)>/i);
    if (!opening) { if (!token.startsWith('<')) { stack[stack.length - 1].appendChild(Object.assign(createElement('#text'), { ownText: token })); } return; }
    const node = createElement(opening[1]);
    for (const match of opening[2].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) { node.setAttribute(match[1], match[2] ?? match[3] ?? match[4] ?? ''); }
    stack[stack.length - 1].appendChild(node);
    if (!/^(?:meta|link|img|input|br|hr|source)$/.test(node.tagName) && !/\/>$/.test(token)) { stack.push(node); }
  });
  root.createElement = createElement;
  root.getElementById = (id) => root.querySelector('#' + id);
  root.documentElement = root.querySelector('html'); root.body = root.querySelector('body'); root.head = root.querySelector('head');
  root.readyState = 'complete';
  return root;
}

function isVisible(node) { return !!node && !node.hidden && (!node.parentNode || isVisible(node.parentNode)); }
function visibleTextOccurrences(root, text) {
  return root.querySelectorAll('*').filter((node) => isVisible(node) && node.textContent === text).length;
}
module.exports = { createElement, parsePage, isVisible, visibleTextOccurrences };
