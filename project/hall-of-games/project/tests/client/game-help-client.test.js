const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage, createElement } = require('../support/client-dom');
const source = fs.readFileSync(path.resolve(__dirname, '../../src/client/app/game-help.js'), 'utf8');

function fixture(rules, host = false) {
  const document = parsePage('<html><body><main' + (host ? ' data-game-dialog-host' : '') + '><header><span id="version">1.0</span></header></main></body></html>');
  document.createElement = tag => {
    const node = createElement(tag);
    node.focus = () => { document.activeElement = node; };
    return node;
  };
  const context = { document, Client: { pageData: { rules } } }; context.window = context;
  vm.runInNewContext(source, context);
  return document;
}

test('zeigt die aktuelle Paket-Anleitung auf Abruf als sicheren Text', () => {
  const document = fixture({ intro: 'Pakettext <img src=x>', sections: [{ title: 'Drehen und setzen', text: 'Mit „Weg setzen“ bestätigen.' }] });
  const button = document.querySelector('button');
  assert.equal(button.textContent, 'Regeln');
  assert.equal(document.querySelector('[role="dialog"]'), null);
  button.onclick();
  const dialog = document.querySelector('[role="dialog"]');
  assert.match(dialog.textContent, /Pakettext <img src=x>/);
  assert.match(dialog.textContent, /Weg setzen/);
  assert.equal(dialog.querySelector('img'), null);
  assert.equal(document.activeElement.textContent, 'Schließen');
  dialog.onkeydown({ key: 'Escape' });
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, button);
});

test('öffnet die Regeln innerhalb eines ausdrücklich vorgesehenen drehbaren Spielrahmens', () => {
  const document = fixture({ intro: 'Aktuelle Regeln', sections: [] }, true);
  document.querySelector('button').onclick();
  const dialog = document.querySelector('[role="dialog"]');
  assert.equal(dialog.parentNode, document.querySelector('main'));
  assert.match(dialog.textContent, /Aktuelle Regeln/);
});

test('erfindet bei fehlender Paket-Anleitung keine zentrale Ersatzregel', () => {
  const document = fixture(undefined);
  assert.equal(document.querySelector('button'), null);
  assert.equal(document.getElementById('version').textContent, '1.0');
});
