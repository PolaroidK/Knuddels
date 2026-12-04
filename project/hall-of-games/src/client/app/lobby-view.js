(function () {
  var config = window.Client && Client.pageData && Client.pageData.lobby || {};
  var state = { games: [], stats: {}, ranking: [], joinId: '' };
  var creationForm, busy = false;

  function byId(value) { return document.getElementById(value); }

  function text(id, value) {
    var node = byId(id);
    if (node) { node.textContent = value; }
  }

  function request(type, data) {
    return window.HogLobbyTransport.request(type, data);
  }

  function renderRanking() {
    var list = byId('ranking-list');
    list.textContent = '';
    state.ranking.forEach(function (entry) {
      var row = document.createElement('li');
      var wins = Number(entry.wins) || 0;
      row.textContent = entry.nick + ' · ' + wins + (wins === 1 ? ' Sieg' : ' Siege');
      list.appendChild(row);
    });
    if (!state.ranking.length) { list.textContent = 'Noch keine Siege.'; }
  }

  function render(next) {
    next = next || {};
    state = {
      games: next.games === undefined ? state.games : next.games,
      joinId: next.joinId === undefined ? state.joinId : next.joinId,
      stats: next.stats === undefined ? state.stats : next.stats,
      ranking: next.ranking === undefined ? state.ranking : next.ranking,
      message: next.message === undefined ? state.message : next.message
    };
    text('stat-games', state.stats.games || 0);
    text('stat-wins', state.stats.wins || 0);
    text('stat-draws', state.stats.draws || 0);
    text('stat-losses', Math.max(0, (state.stats.games || 0) - (state.stats.wins || 0) - (state.stats.draws || 0)));
    if (!busy) { showMessage(state.message || ''); }
    HogLobbyParticipation.render(config, state.games, state.joinId, byId, creationForm.variantLabel, request, busy);
    renderRanking();
  }

  function showMessage(message, error) {
    var node = byId('lobby-message');
    node.textContent = message; node.hidden = !message; node.classList.toggle('is-error', !!error);
  }

  function actionStatus(next) {
    busy = next.busy; creationForm.setBusy(busy, next.action);
    showMessage(next.message, next.error);
    HogLobbyParticipation.render(config, state.games, state.joinId, byId, creationForm.variantLabel, request, busy);
  }

  function openPanel(panel) {
    request('panel', { panel: panel });
  }

  function initializeHeader() {
    var soloStyle;
    document.body.classList.toggle('lobby-solo', config.solo === true);
    if (config.solo && !document.getElementById('lobby-solo-style')) { soloStyle = document.createElement('link'); soloStyle.id = 'lobby-solo-style'; soloStyle.rel = 'stylesheet'; soloStyle.href = window.HogAssetUrl ? HogAssetUrl('styles/lobby-solo.css') : 'styles/lobby-solo.css'; document.head.appendChild(soloStyle); }
    Array.prototype.forEach.call(document.querySelectorAll('[data-icon]'), function (node) {
      node.insertBefore(HogIcons.create(node.dataset.icon, 16), node.firstChild);
    });
    text('lobby-title', config.title || 'Spiel');
    text('help-text', config.help && config.help.intro || 'Bereite hier deine nächste Partie vor. Mitspieler und Einladungen findest du unter „Offene Lobbys“.');
    byId('ranking-button').addEventListener('click', function () { openPanel('ranking'); });
    byId('help-button').addEventListener('click', function () { openPanel('help'); });
    byId('close-button').addEventListener('click', function () { request('close'); });
  }

  function init() {
    initializeHeader();
    creationForm = HogLobbyCreationForm.initialize(config, { byId: byId, text: text, request: request });
    window.HogLobbyTransport.onState(render);
    window.HogLobbyTransport.onStatus(actionStatus);
    window.HogLobbyTransport.start();
  }

  init();
}());
