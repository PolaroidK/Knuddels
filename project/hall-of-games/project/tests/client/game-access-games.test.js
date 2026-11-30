const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createElement } = require('../support/client-dom');
function setup(busy = false) {
  const context = { window:{}, document:{ createElement }, sent:[] };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../src/client/app/game-access-games.js'),'utf8'),context);
  const root = createElement('section'), state = {games:[{id:'long',title:'Ein sehr langer Spielname mit Überlänge '.repeat(5),number:1,locked:false},{id:'locked',title:'Gesperrtes Spiel',number:2,locked:true}]};
  const tools = {node:(tag,text,name)=>{const el=createElement(tag);if(text!==undefined){el.textContent=text;}if(name){el.className=name;}return el;},button:(text,click,name,disabled)=>{const el=createElement('button');el.textContent=text;el.className=name||'';el.disabled=!!disabled;el.addEventListener('click',click);return el;},send:(type,data)=>context.sent.push({type,data}),busy:()=>busy};
  context.window.HogAccessGames.render(root,state,tools); return {root,state,sent:context.sent};
}

test('filtert lokal, erhält lange Spielnamen und bietet nur die passende Aktion', () => {
  const v=setup(), list=v.root.querySelector('.game-list'), search=v.root.querySelector('input'), filters=v.root.querySelector('.filters');
  assert.equal(list.children[0].querySelector('strong').textContent,v.state.games[0].title);
  assert.equal(list.children[0].querySelector('button').textContent,'Sperren'); assert.equal(list.children[1].querySelector('button').textContent,'Freigeben');
  filters.children[2].dispatch('click'); assert.equal(list.children.length,1); assert.match(list.textContent,/Gesperrtes Spiel/);
  search.value='NICHT VORHANDEN';search.dispatch('input'); assert.match(list.textContent,/Keine Spiele gefunden/); assert.equal(v.sent.length,0);
});

test('sperrt neu gefilterte Aktionen auch während einer noch laufenden Anfrage', () => {
  const v=setup(true);assert.equal(v.root.querySelector('.game-list').querySelector('button').disabled,true);
  v.root.querySelector('.filters').children[2].dispatch('click');assert.equal(v.root.querySelector('.game-list').querySelector('button').disabled,true);
});
