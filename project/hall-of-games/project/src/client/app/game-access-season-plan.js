// Saisonentwurf mit Feldprüfung; Zeitwerte bleiben im bestehenden lokalen Zeitvertrag.
window.HogAccessSeasonPlan = {
  render: function (root, state, tools) {
    var node = tools.node, form = node('form', undefined, 'editor'), fields = {}, errors = {}, summary = node('p', '', 'hint'), selectedCount = node('span'), choices = node('div', undefined, 'season-games');
    function localValue(timestamp) { var date = new Date(timestamp), offset = date.getTimezoneOffset() * 60000; return new Date(timestamp - offset).toISOString().slice(0, 16); }
    state.seasonPlanDefaults = state.seasonPlanDefaults || { start: localValue(Date.now() + 86400000), end: localValue(Date.now() + 8 * 86400000) };
    form.dataset.draft = 'season-plan'; form.appendChild(node('h2', 'Neue Saison planen')); form.appendChild(node('p', 'Anmeldung bis zum festen Start. Nur Duelle angemeldeter Spieler zählen; Solo-Partien sind ausgeschlossen. Vom Topf gehen 80 % an die Top 3 (70/20/10), 20 % in die nächste Saison.'));
    function section(title) { var part = node('section', undefined, 'form-section'); part.appendChild(node('h3', title)); form.appendChild(part); return part; }
    function field(part, name, labelText, type, value, max) { var label = node('label', labelText), input = node(type === 'textarea' ? 'textarea' : 'input'), error = node('span', '', 'field-error'); input.name = name; if (type !== 'textarea') { input.type = type; } input.value = value || ''; if (max) { input.maxLength = max; } error.id = 'season-error-' + name; input.setAttribute('aria-describedby', error.id); label.appendChild(input); label.appendChild(error); part.appendChild(label); fields[name] = input; errors[name] = error; return input; }
    var basics = section('Name und Beschreibung'); field(basics, 'name', 'Saisonname · optional, maximal 50 Zeichen', 'text', '', 50); field(basics, 'description', 'Beschreibung · maximal 240 Zeichen', 'textarea', '', 240);
    var period = section('Zeitraum'), dates = node('div', undefined, 'date-grid'); period.appendChild(dates); field(dates, 'startAt', 'Start · lokale Zeit', 'datetime-local', state.seasonPlanDefaults.start); field(dates, 'endAt', 'Ende · lokale Zeit', 'datetime-local', state.seasonPlanDefaults.end);
    var feePart = section('Teilnahme-Einsatz'), fee = field(feePart, 'entryFee', 'Knuddel pro Teilnahme · 0 = kostenlos', 'number', '0'); fee.min = '0'; fee.step = '0.01';
    var games = section('Spielauswahl'); games.appendChild(selectedCount); (state.seasonGames || []).forEach(function (game) { var label = node('label', undefined, 'check'), input = node('input'); input.type = 'checkbox'; input.name = 'game'; input.value = game.id; input.checked = true; label.appendChild(input); label.appendChild(node('span', game.title)); choices.appendChild(label); }); games.appendChild(choices); errors.games = node('span', '', 'field-error'); errors.games.id = 'season-error-games'; choices.setAttribute('aria-describedby', errors.games.id); games.appendChild(errors.games);
    function current() { return { name: fields.name.value, description: fields.description.value, startAt: new Date(fields.startAt.value).getTime(), endAt: new Date(fields.endAt.value).getTime(), entryFeeCents: Math.round(Number(fee.value) * 100), games: Array.prototype.filter.call(choices.querySelectorAll('input'), function (input) { return input.checked; }).map(function (input) { return input.value; }) }; }
    function update() { var value = current(); selectedCount.textContent = value.games.length + ' von ' + (state.seasonGames || []).length + ' Spielen ausgewählt'; summary.textContent = (value.name || 'Neue Saison') + ' · ' + value.games.length + ' Spiele · ' + (value.entryFeeCents / 100).toLocaleString('de-DE') + ' Knuddel pro Teilnahme. Anmeldung ab Freigabe; gewertet wird ab dem Start.'; }
    var review = section('Zusammenfassung und Freigabe'); review.appendChild(summary); review.appendChild(tools.button('Saison zur Anmeldung öffnen', function () {
      var value = current(), messages = {};

      if (!Number.isFinite(value.startAt) || value.startAt <= Date.now()) { messages.startAt = 'Der Start muss in der Zukunft liegen.'; }
      if (!Number.isFinite(value.endAt) || value.endAt <= value.startAt) { messages.endAt = 'Das Ende muss nach dem Start liegen.'; }
      if (!fee.value || !Number.isFinite(value.entryFeeCents) || value.entryFeeCents < 0 || !fee.validity.valid) { messages.entryFee = 'Bitte gib einen gültigen, nicht negativen Betrag mit höchstens zwei Nachkommastellen ein.'; }
      if (!value.games.length) { messages.games = 'Bitte wähle mindestens ein Spiel.'; }
      Object.keys(errors).forEach(function (name) { errors[name].textContent = messages[name] || ''; if (fields[name]) { fields[name].setAttribute('aria-invalid', String(!!messages[name])); } });
      if (Object.keys(messages).length) { var first = Object.keys(messages)[0]; if (fields[first]) { fields[first].focus(); } else { choices.querySelector('input').focus(); } return; }
      tools.confirm('Saison freigeben?', (value.name || 'Die neue Saison') + ' wird mit ' + value.games.length + ' Spielen zur Anmeldung geöffnet. Einsatz: ' + (value.entryFeeCents / 100).toLocaleString('de-DE') + ' Knuddel. Der Saison-Newsletter wird versendet.', 'Zur Anmeldung öffnen', function () { tools.send('hog:access:season-start', value); });
    }, 'primary'));
    form.addEventListener('input', update); form.addEventListener('change', update); form.addEventListener('draftrestored', update); root.appendChild(form); update();
  }
};
