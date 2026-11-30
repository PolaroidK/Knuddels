// Rendert die Rangliste oder Hilfe in einem eigenständigen Spiele-Popup.
(function () {
  var data = window.Client && Client.pageData || {}, panel = data.panel || {};
  function byId(id) { return document.getElementById(id); }
  function close() { if (window.HogClientTransport) { HogClientTransport.send((data.eventPrefix || '') + 'panel-close', {}); } }
  function ranking() {
    var list = byId('panel-ranking-list'), empty = byId('panel-ranking-empty');
    byId('panel-ranking').hidden = false;
    (panel.ranking || []).forEach(function (entry) { var row = document.createElement('li'), wins = Number(entry.wins) || 0; row.textContent = entry.nick + ' · ' + wins + (wins === 1 ? ' Sieg' : ' Siege'); list.appendChild(row); });
    empty.hidden = !!(panel.ranking || []).length;
  }
  function help() {
    var guide = panel.help || {}, steps = byId('panel-help-steps');
    byId('panel-help').hidden = false;
    byId('panel-help-intro').textContent = guide.intro || 'Keine Hilfe verfügbar.';
    (guide.sections || []).forEach(function (section) {
      var item = document.createElement('li'), number = document.createElement('span'), copy = document.createElement('div'), title = document.createElement('strong'), text = document.createElement('p');
      number.className = 'help-step-number'; number.textContent = ('0' + section.number).slice(-2);
      title.textContent = section.title; text.textContent = section.text;
      copy.appendChild(title); copy.appendChild(text); item.appendChild(number); item.appendChild(copy); steps.appendChild(item);
    });
  }
  byId('panel-title').textContent = panel.title || 'Hall of Games';
  if (panel.ranking) { ranking(); } else { help(); }
  byId('panel-close').addEventListener('click', close);
}());
