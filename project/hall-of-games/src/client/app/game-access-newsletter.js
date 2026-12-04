// Themenvorlagen und zugehörige Channel-Meldungen, jeweils ein Editor.
window.HogAccessNewsletter = {
  render: function (root, state, tools) {
    var node = tools.node, data = state.newsletter, form = node('form', undefined, 'editor'), group = state.contentArea || 'newsletter';
    if (!data) { root.appendChild(node('p', 'Inhalte werden geladen …', 'loading')); return; }
    function field(options) { var entry = HogAccessTextEditor.field(tools, options); form.appendChild(entry); return entry.querySelector('textarea'); }
    if (group === 'access') {
      form.dataset.draft = 'access'; form.appendChild(node('h2', 'Spielzugang-Texte')); form.appendChild(node('p', 'Sperrung und Freigabe ergänzen die Service-Vorlage im Newsletter. Der Einstiegstext erscheint privat, wenn /games keine Ansicht öffnen kann.'));
      (state.accessMessageTemplates || []).forEach(function (template) { field({ value: template.text, name: template.key, label: template.label, max: 300, min: 16, tokens: template.key === 'entry-unavailable' ? [] : ['{{game}}'] }); });
      form.appendChild(tools.button('Spielzugang-Texte speichern', function () { tools.send('hog:access:save-access-messages', { templates: Array.prototype.map.call(form.querySelectorAll('textarea'), function (area) { return { key: area.name, text: area.value }; }) }); }, 'primary'));
    } else if (group === 'lobby') {
      form.dataset.draft = 'lobby'; form.appendChild(node('h2', 'Neue offene Lobby')); form.appendChild(node('p', 'Öffentliche Lobby-Ankündigung beim Öffnen einer öffentlichen Lobby. {{player}}, {{game}} und {{join}} sind erforderlich. Das Nicklisten-Icon wird automatisch ergänzt.'));
      var lobbyText = field({ value: state.lobbyAnnouncement, name: 'text', label: 'Lobby-Ankündigung', min: 30, max: 300, tokens: ['{{player}}', '{{game}}', '{{join}}'] }); form.appendChild(tools.button('Lobby-Ankündigung speichern', function () { tools.send('hog:access:save-lobby-announcement', { text: lobbyText.value }); }, 'primary'));
    } else {
      var topics = data.topics || [], selected = state.newsletterTopic || (topics[0] && topics[0].id), current = data.templates[selected], tabs = node('nav', undefined, 'newsletter-tabs'), descriptions = { games: 'Sobald ein neues Spiel in der Hall of Games verfügbar wird. {games} nennt die Spiele, {details} ergänzt ihre redaktionellen Spielvorstellungen.', season: 'Beim Start und beim Abschluss einer Saison.', service: 'Wenn ein Spiel gesperrt oder wieder freigegeben wird.', events: 'Sondermeldungen zu Aktionen und Events werden manuell ausgelöst.' }, tokens = { games: ['{games}', '{details}'], season: ['{season}', '{message}'], service: ['{message}'], events: ['{message}'] };
      if (!current) { root.appendChild(node('p', 'Keine Newsletter-Vorlage verfügbar.')); return; }
      topics.forEach(function (topic) { tabs.appendChild(tools.button(topic.title, function () { state.newsletterTopic = topic.id; tools.render(); }, 'period-tab' + (topic.id === selected ? ' active' : ''))); }); root.appendChild(tabs);
      form.dataset.draft = 'newsletter-' + selected; form.appendChild(node('h2', 'Newsletter')); form.appendChild(node('p', (selected === 'events' ? 'Manueller Versand · ' : 'Automatischer Versand aktiv · ') + descriptions[selected]));
      var label = node('label', 'Betreff'), title = node('input'), counter = node('span', '', 'field-meta'); title.name = 'title'; title.maxLength = 70; title.value = current.title; label.appendChild(title); label.appendChild(counter); form.appendChild(label); function titleCount() { counter.textContent = title.value.length + ' / 70 Zeichen · mindestens 4'; } title.addEventListener('input', titleCount); titleCount();
      var text = field({ value: current.text, name: 'text', label: 'Nachricht', min: 4, max: 600, tokens: tokens[selected], rows: 5 });
      form.appendChild(tools.button('Textbaustein speichern', function () { var next = {}; topics.forEach(function (topic) { next[topic.id] = data.templates[topic.id]; }); next[selected] = { title: title.value, text: text.value }; tools.send('hog:access:newsletter-templates', { templates: next }); }, 'primary'));
      form.appendChild(tools.button('Zusatzmeldung jetzt an Abonnenten senden', function () { tools.confirm('Zusatzmeldung versenden?', 'Der sichtbare Betreff und Text werden sofort an die Abonnenten dieses Themas gesendet. Dies speichert die Vorlage nicht und kann nicht zurückgenommen werden. Versand benötigt mindestens 12 Zeichen Nachrichtentext.', 'Jetzt versenden', function () { tools.send('hog:access:newsletter-send', { topic: selected, title: title.value, text: text.value }); }); }, 'secondary'));
      form.appendChild(node('p', 'Die vereinfachte Vorschau löst keinen Versand aus. Automatische Auslöser verwenden die gespeicherte Vorlage.', 'hint'));
      var history = node('details', undefined, 'newsletter-history'); history.appendChild(node('summary', 'Letzte Aussendungen')); (data.history || []).slice(0, 3).forEach(function (entry) { var item = node('article'); item.appendChild(node('strong', entry.title)); item.appendChild(node('p', new Date(entry.at).toLocaleString('de-DE') + ' · ' + entry.delivered + ' Empfänger')); history.appendChild(item); }); if (!(data.history || []).length) { history.appendChild(node('p', 'Noch keine Newsletter versendet.')); } form.appendChild(history);
    }
    root.appendChild(form);
  }
};
