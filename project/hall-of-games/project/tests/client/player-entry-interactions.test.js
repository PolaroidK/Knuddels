const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage, createElement } = require('../support/client-dom');
const client = path.resolve(__dirname, '../../src/client');
const source = (name) => fs.readFileSync(path.join(client, 'app', name), 'utf8');
function dom() {
  const document = parsePage(fs.readFileSync(path.join(client, 'lobby.html'), 'utf8'));
  function create(tag) {
    const node = createElement(tag); node.value = ''; node.checked = false;
    if (tag === 'select') { let value; Object.defineProperty(node, 'value', { get: () => value === undefined ? node.children[0] && node.children[0].value || '' : value, set: (next) => { value = next; } }); }
    Object.defineProperty(node, 'options', { get: () => node.children });
    Object.defineProperty(node, 'childNodes', { get: () => node.children });
    node.focus = () => { document.activeElement = node; };
    return node;
  }
  document.createElement = create; document.activeElement = document.body;
  document.querySelectorAll('*').forEach((node) => { node.value = ''; node.focus = () => { document.activeElement = node; }; });
  return document;
}
test('schützt laufende Lobby-Aktionen vor Doppelklicks und fremden Listenbestätigungen', () => {
  const handlers = {}, sent = [], status = [], timers = [], window = { Client: { pageData: { lobby: { eventPrefix: 'test:' } } } };
  const transport = { send: (type, data) => { sent.push({ type, data }); return true; }, listen: (type, callback) => { handlers[type] = callback; } };
  window.HogClientTransport = transport;
  vm.runInNewContext(source('lobby-transport.js'), { window, Client: window.Client, HogClientTransport: transport, setTimeout: (fn) => timers.push(fn), clearTimeout() {} });
  const lobby = window.HogLobbyTransport; lobby.onStatus((next) => status.push(next)); lobby.start();
  assert.equal(lobby.request('join', { id: 'partie' }), true);
  assert.equal(lobby.request('join', { id: 'partie' }), false);
  handlers['test:state']({ games: [] });
  assert.equal(lobby.request('create'), false);
  handlers['test:result']({ requestId: 'fremd', ok: true });
  assert.equal(status.at(-1).busy, true);
  handlers['test:result']({ requestId: sent.at(-1).data.requestId, ok: false, message: 'Farbe bereits reserviert.' });
  assert.equal(status.at(-1).busy, false); assert.equal(status.at(-1).error, true);
  assert.match(status.at(-1).message, /reserviert/);
  assert.equal(lobby.request('create'), true);
  timers.at(-1)(); assert.match(status.at(-1).message, /keine Bestätigung/);
});

test('erhält Beitrittsfarben und verlangt bei neuer Reservierung eine ausdrückliche Wahl', () => {
  const document = dom(), window = { Client: { pageData: { nick: 'Gast' } } }, context = { document, window, Client: window.Client };
  vm.runInNewContext(source('lobby-options.js'), context); context.HogLobbyOptions = window.HogLobbyOptions;
  vm.runInNewContext(source('lobby-participation.js'), context);
  const byId = (id) => document.getElementById(id), list = byId('participation-content');
  list.contains = (node) => !!node && node.closest('#participation-content') === list; byId('lobby-participation').scrollTop = 24;
  const config = { options: [{ id: 'colour', label: 'Farbe', perPlayer: true, values: ['red', 'blue', 'yellow'] }] };
  const entry = { id: 'tisch', ownerNick: 'Alex', players: ['Alex'], playerCount: 1, maxPlayers: 4, playerOptions: [{ colour: 'red' }] };
  const render = () => window.HogLobbyParticipation.render(config, [entry], entry.id, byId, (id) => id, () => assert.fail('Keine unbeabsichtigte Anfrage'));
  render(); let select = list.querySelector('select'); select.value = 'yellow'; select.dispatch('change');
  render(); assert.equal(list.querySelector('select').value, 'yellow'); assert.equal(byId('lobby-participation').scrollTop, 24);
  entry.playerOptions.push({ colour: 'yellow' }); render();
  assert.equal(list.querySelector('select').value, ''); assert.equal(list.querySelector('button').disabled, true);
  select = list.querySelector('select'); select.value = 'blue'; select.dispatch('change'); assert.equal(list.querySelector('button').disabled, false);
  entry.players.push('Gast'); render(); assert.equal(list.querySelector('select'), null);
  assert.equal(list.querySelector('button').textContent, 'Du bist dabei'); assert.equal(list.querySelector('button').disabled, true);
});
test('meldet einen Sendefehler ohne Erfolg vorzutäuschen und erlaubt erneutes Senden', () => {
  const window = { Client: { pageData: { lobby: { eventPrefix: 'test:' } } } }, status = [];
  const transport = { send: () => false, listen() {} }; window.HogClientTransport = transport;
  vm.runInNewContext(source('lobby-transport.js'), { window, Client: window.Client, HogClientTransport: transport });
  window.HogLobbyTransport.onStatus((next) => status.push(next));
  assert.equal(window.HogLobbyTransport.request('create', { options: { colour: 'blue' } }), false);
  assert.equal(status.at(-1).busy, false); assert.match(status.at(-1).message, /Eingaben bleiben erhalten/);
  assert.equal(window.HogLobbyTransport.request('create'), false);
});
test('erhält Gegneroptionen, KI-Vorgabe und Einladung beim Umschalten und bei Serverfehlern', () => {
  const document = dom(), window = {}, sent = [], context = { document, window };
  vm.runInNewContext(source('lobby-options.js'), context); context.HogLobbyOptions = window.HogLobbyOptions;
  vm.runInNewContext(source('lobby-option-fields.js'), context); context.HogLobbyOptionFields = window.HogLobbyOptionFields;
  vm.runInNewContext(source('lobby-creation-form.js'), context);
  const config = { minPlayers: 2, maxPlayers: 2, settings: { private: true, level: 'hard' }, options: [
    { id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer'], default: 'Computer' },
    { id: 'level', label: 'KI-Stärke', values: ['Leicht', 'Mittel', 'Schwer'], default: 'Mittel', when: { id: 'opponent', value: 'Computer' } },
    { id: 'colour', label: 'Dein Knuddel', values: ['red', 'blue'], default: 'red', perPlayer: true }
  ] };
  const byId = (id) => document.getElementById(id);
  const form = window.HogLobbyCreationForm.initialize(config, { byId, text: (id, value) => { byId(id).textContent = value; }, request: (type, data) => { sent.push({ type, data }); return false; } });
  assert.equal(byId('option-level').value, 'Schwer'); assert.equal(byId('invite-field').hidden, true);
  const radios = byId('game-options').querySelectorAll('input').filter((node) => node.type === 'radio');
  radios[0].checked = true; radios[0].dispatch('change');
  assert.equal(byId('option-opponent').value, 'Spieler'); assert.equal(byId('option-level').closest('label').hidden, true);
  assert.equal(byId('invite-field').hidden, false);
  byId('create-game').dispatch('click'); assert.equal(sent.length, 0); assert.match(byId('invite-error').textContent, /Nick/);
  byId('invite-nick').value = 'Testgast'; byId('option-colour').value = 'blue';
  byId('create-game').dispatch('click'); assert.equal(sent[0].type, 'invite'); assert.equal(sent[0].data.options.colour, 'blue');
  form.setBusy(true, 'invite'); byId('create-game').dispatch('click'); assert.equal(sent.length, 1);
  form.setBusy(false); assert.equal(byId('invite-nick').value, 'Testgast'); assert.equal(byId('option-colour').value, 'blue');
  radios[1].checked = true; radios[1].dispatch('change');
  assert.equal(byId('option-level').closest('label').hidden, false); assert.equal(byId('option-level').value, 'Schwer');
  assert.equal(byId('invite-field').hidden, true); assert.equal(byId('invite-nick').value, 'Testgast');
});
test('bietet private Einladungen bei konfigurierbaren Spielarten ausschließlich im Duell an', () => {
  const document=dom(),window={},sent=[],context={document,window};
  for(const file of ['lobby-options.js','lobby-option-fields.js','lobby-creation-form.js']){vm.runInNewContext(source(file),context);context.HogLobbyOptions=window.HogLobbyOptions;context.HogLobbyOptionFields=window.HogLobbyOptionFields;}
  const byId=id=>document.getElementById(id),config={minPlayers:1,maxPlayers:2,privateWhen:{id:'mode',value:'Duell'},settings:{private:true},options:[{id:'mode',label:'Partie',values:['Solo','Computer','Duell'],default:'Computer'}]};
  window.HogLobbyCreationForm.initialize(config,{byId,text:(id,value)=>{byId(id).textContent=value;},request:(type,data)=>sent.push({type,data})});
  assert.equal(byId('private-game').closest('label').hidden,true);assert.equal(byId('invite-field').hidden,true);
  byId('option-mode').value='Duell';byId('game-options').dispatch('change');assert.equal(byId('private-game').closest('label').hidden,false);assert.equal(byId('invite-field').hidden,false);
  byId('create-game').dispatch('click');assert.equal(sent.length,0);byId('invite-nick').value='Testgast';byId('create-game').dispatch('click');assert.equal(sent[0].type,'invite');
  byId('option-mode').value='Solo';byId('game-options').dispatch('change');byId('create-game').dispatch('click');assert.equal(sent[1].type,'create');assert.equal(sent[1].data.private,false);
});

test('schließt das Mehr-Menü per Escape und gibt den Fokus an den Auslöser zurück', () => {
  const document = parsePage(fs.readFileSync(path.join(client, 'games-hub.html'), 'utf8')), events = {}, window = { innerWidth: 1000, addEventListener: (type, fn) => { events[type] = fn; } };
  document.querySelectorAll('*').forEach((node) => { node.focus = () => { document.activeElement = node; }; node.contains = (target) => target === node || !!(target && target.closest('#' + node.id) === node); });
  vm.runInNewContext(source('games-navigation.js'), { document, window });
  window.HogGamesNavigation.install(() => true);
  const trigger = document.getElementById('games-more-toggle'), panel = document.getElementById('games-secondary');
  assert.equal(panel.hidden, true); trigger.dispatch('click'); assert.equal(panel.hidden, false);
  assert.equal(document.activeElement.dataset.menuArea, 'news');
  document.dispatch('keydown', { key: 'Escape', preventDefault() {} });
  assert.equal(panel.hidden, true); assert.equal(document.activeElement, trigger);
  window.innerWidth = 1300; events.resize(); assert.equal(trigger.hidden, true); assert.equal(panel.hidden, false);
});

test('verändert nur die Headerbar und hält jede angeforderte Höhe innerhalb der Plattformgrenze', () => {
  const document = parsePage(fs.readFileSync(path.join(client, 'games-hub.html'), 'utf8')), calls = [];
  const window = { innerHeight: 160, addEventListener() {} };
  const frame = { getAppViewMode: () => 'Headerbar', setSize: (width, height) => { calls.push([width, height]); window.innerHeight = height; } };
  const Client = { getHostFrame: () => frame }; window.Client = Client;
  vm.runInNewContext(source('games-header-size.js'), { document, window, Client });
  const sizing = window.HogGamesHeaderSize.install({ home: 160, catalog: 240, expanded: 480 }, () => {}, () => assert.fail('Unerwarteter Größenfehler'));
  sizing.setCatalog(true); assert.deepEqual(calls.at(-1), [0, 240]);
  document.getElementById('catalog-resize').dispatch('click'); assert.deepEqual(calls.at(-1), [0, 480]);
  sizing.setCatalog(false); assert.deepEqual(calls.at(-1), [0, 160]);
  frame.getAppViewMode = () => 'Overlay'; calls.length = 0;
  window.HogGamesHeaderSize.install({ home: 160, catalog: 240, expanded: 480 }, () => {}, () => {}).setCatalog(true);
  assert.equal(calls.length, 0);
});


test('vergrößert auf zwei vollständige Katalogreihen und misst bei neuer Breite erneut', () => {
  const document = parsePage(fs.readFileSync(path.join(client, 'games-hub.html'), 'utf8')), calls = [], grid = document.getElementById('game-grid');
  let narrow = false, remeasure;
  const window = { innerHeight: 160, addEventListener() {}, getComputedStyle: () => ({ paddingBottom: '8px' }), ResizeObserver: class { constructor(callback) { remeasure = callback; } observe(node) { assert.equal(node, grid); } } };
  const frame = { getAppViewMode: () => 'HEADERBAR', setSize: (width, height) => { calls.push([width, height]); window.innerHeight = height; } };
  const Client = { getHostFrame: () => frame }; window.Client = Client;
  grid.getBoundingClientRect = () => ({ top: 48 });
  document.getElementById('games-toolbar').getBoundingClientRect = () => ({ height: 48 });
  document.getElementById('catalog-footer').getBoundingClientRect = () => ({ height: 40 });
  for (let index = 0; index < 6; index++) {
    const card = createElement('article'), row = Math.floor(index / 2);
    card.getBoundingClientRect = () => {
      const top = narrow ? [56, 279, 506][row] : [56, 224, 400][row], height = narrow ? [211, 215, 211][row] : [156, 164, 156][row];
      return { top, bottom: top + height, height };
    };
    grid.appendChild(card);
  }
  vm.runInNewContext(source('games-header-size.js'), { document, window, Client });
  const sizing = window.HogGamesHeaderSize.install({ home: 160, catalog: 240, expanded: 480 }, () => {}, () => assert.fail('Unerwarteter Größenfehler'));
  sizing.setCatalog(true); document.getElementById('catalog-resize').dispatch('click');
  assert.deepEqual(calls.at(-1), [0, 436], 'Zwei Reihen einschließlich des längeren Spielnamens und der unteren Polsterung.');
  assert.equal(document.body.classList.contains('catalog-expanded'), true);
  remeasure(); assert.equal(calls.length, 2, 'Eine unveränderte Messung fordert keine weitere Größenänderung an.');
  narrow = true; remeasure(); assert.deepEqual(calls.at(-1), [0, 315]);
  assert.equal(document.getElementById('catalog-resize').textContent, 'Katalog verkleinern');
  document.getElementById('catalog-resize').dispatch('click'); assert.deepEqual(calls.at(-1), [0, 240]);
  assert.ok(calls.every((call) => call[1] >= 20 && call[1] <= 500));
});

test('bietet bei leerem Katalog und Ladefehlern nächste Aktionen und zählt keine unsichtbaren Reihen', () => {
  const document = parsePage(fs.readFileSync(path.join(client, 'games-hub.html'), 'utf8')), window = { addEventListener() {} };
  const byId = (id) => document.getElementById(id), grid = byId('game-grid'), root = byId('games-catalog');
  document.activeElement = document.body; root.hidden = false; root.scrollTop = 0; root.clientHeight = 120; root.scrollHeight = 400;
  root.getBoundingClientRect = () => ({ top: 0, bottom: 120 });
  const cards = { addGame: () => { const card = createElement('article'), index = grid.children.length; card.getBoundingClientRect = () => ({ top: index * 120 - 119, bottom: index * 120 + 1, height: 120 }); grid.appendChild(card); } };
  vm.runInNewContext(source('game-catalog-view.js'), { window, document, HogGameCatalogCards: cards });
  let retries = 0, showAll = 0;
  const view = window.HogGameCatalogView.create(() => {}, () => {});
  const model = { games: [], favourites: [], view: 'all', loaded: false, error: false, retry: () => retries++, showAll: () => showAll++ };
  view.render(model); assert.equal(byId('catalog-note-action').hidden, true); assert.match(byId('catalog-note-title').textContent, /geladen/);
  model.loaded = true; model.view = 'favourites'; view.render(model); byId('catalog-note-action').dispatch('click'); assert.equal(showAll, 1);
  model.error = true; view.render(model); byId('catalog-note-action').dispatch('click'); assert.equal(retries, 1);
  model.error = false; model.view = 'all'; model.games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]; view.render(model);
  assert.equal(byId('catalog-progress').textContent, '2 von 3 Spielen'); assert.equal(byId('catalog-more').hidden, false);
  root.scrollTop = 280; view.update(); assert.equal(byId('catalog-more').disabled, true); assert.equal(byId('catalog-more').textContent, 'Alle Spiele erreicht');
});
