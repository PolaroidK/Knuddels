// Sichere Textvorschau und exakte Platzhalter an der aktuellen Cursorposition.
window.HogAccessTextEditor = (function () {
  var examples = { '{{game}}': 'Knuno', '{{winner}}': 'Alex', '{{score}}': ' mit 42 Punkten', '{nick}': 'Alex', '{{player}}': 'Alex', '{{join}}': '[Beitreten]', '{{supporter}}': 'Alex', '{{amount}}': '5', '{games}': 'Knuddelkatapult', '{details}': 'Befreie die Knuddel in 24 Leveln mit gezielten Würfen und Kettenreaktionen. Fortschritt und Bestwerte bleiben gespeichert.', '{season}': 'Herbstsaison', '{message}': 'Neuigkeiten aus der Hall of Games', '{Games}': '[Spiele]', '{Newsletter}': '[Newsletter]', '{Newsletter aus}': '[Newsletter aus]', '{Bug}': '[Bug melden]' };
  function insert(area, token) {
    var start = typeof area.selectionStart === 'number' ? area.selectionStart : area.value.length, end = typeof area.selectionEnd === 'number' ? area.selectionEnd : start;
    if (area.value.length - (end - start) + token.length > area.maxLength) { area.focus(); area.setCustomValidity('Für diesen Platzhalter ist nicht genügend Platz.'); area.reportValidity(); return; }
    area.value = area.value.slice(0, start) + token + area.value.slice(end); area.focus(); area.selectionStart = area.selectionEnd = start + token.length; area.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function placeholderControls(tools, area, tokens) {
    var controls = tools.node('div', undefined, 'template-actions');
    (tokens || []).forEach(function (token) { var control = tools.button(token, function () { insert(area, token); }, 'placeholder'); control.setAttribute('aria-label', token + ' einfügen'); control.addEventListener('mousedown', function (event) { event.preventDefault(); }); controls.appendChild(control); }); return controls;
  }
  function commandShortcuts(tools) {
    var commands = ['/games', '/join <Spiel-ID> <Lobby-ID>', '/newsletter', '/newsletter aus', '/bug'], controls = tools.node('div', undefined, 'template-actions');
    commands.forEach(function (command) { controls.appendChild(tools.button(command, function () { if (navigator.clipboard) { navigator.clipboard.writeText(command); } }, 'placeholder')); }); return controls;
  }
  function field(tools, options) {
    var entry = tools.node('section', undefined, 'template-entry'), area = document.createElement('textarea'), meta = tools.node('div', undefined, 'field-meta'), count = tools.node('span'), preview = tools.node('div', undefined, 'preview'), output = tools.node('div', undefined, 'preview-output'), label = tools.node('label', options.label);
    if (options.heading) { entry.appendChild(tools.node('h3', options.heading, 'template-entry-heading')); }
    area.name = options.name; area.maxLength = options.max || 260; area.value = options.value || ''; area.rows = options.rows || 3; area.setAttribute('aria-label', options.label); label.appendChild(area);
    var actions = placeholderControls(tools, area, options.tokens); if (options.commandShortcuts) { actions.appendChild(commandShortcuts(tools)); }
    if (options.remove) { actions.appendChild(tools.button('Entfernen', options.remove, 'remove-template')); }
    meta.appendChild(tools.node('span', options.lengthHint || (options.min || 0) + '–' + area.maxLength + ' Zeichen')); meta.appendChild(count); preview.appendChild(tools.node('span', 'Vereinfachte Vorschau · Beispieldaten, ohne Chatformatierung', 'preview-label')); preview.appendChild(output);
    function update() { area.setCustomValidity(''); count.textContent = area.value.length + ' / ' + area.maxLength; output.textContent = options.preview ? options.preview(area.value) : area.value.replace(/\{\{[^{}]+\}\}|\{[^{}]+\}/g, function (token) { return examples[token] || token; }); }
    area.addEventListener('input', update); entry.appendChild(actions); entry.appendChild(label); entry.appendChild(meta); entry.appendChild(preview); update(); return entry;
  }
  function variants(root, tools, options) {
    var form = tools.node('form', undefined, 'editor'), list = tools.node('div', undefined, 'template-list'), count = tools.node('span'), actions = tools.node('div', undefined, 'editor-actions'), add, maximum = options.limit || 12, minimum = options.allowEmpty ? 0 : 1;
    form.dataset.draft = options.key; form.dataset.server = JSON.stringify(options.values); form.appendChild(tools.node('h2', options.title)); form.appendChild(tools.node('p', options.detail)); if (options.tabs) { form.appendChild(options.tabs); } form.appendChild(count); form.appendChild(list);
    function renumber() {
      count.textContent = list.children.length + ' von ' + maximum + ' Varianten'; add.disabled = list.children.length >= maximum;
      Array.prototype.forEach.call(list.children, function (entry, index) { var area = entry.querySelector('textarea'), label = options.label + ' ' + (index + 1); entry.querySelector('label').firstChild.textContent = label; area.setAttribute('aria-label', label); entry.querySelector('.remove-template').disabled = list.children.length <= minimum; });
    }
    function append(value) { list.appendChild(field(tools, { value: value, name: 'template', label: options.label, min: options.min, lengthHint: options.lengthHint, tokens: options.tokens, preview: options.preview, commandShortcuts: options.commandShortcuts, remove: function () { if (list.children.length > minimum) { this.closest('.template-entry').remove(); renumber(); form.dispatchEvent(new Event('draftchange')); } } })); }
    HogAccessDrafts.templates(options.key, options.values).forEach(append);
    add = tools.button(options.add, function () { if (list.children.length < maximum) { append(options.example); renumber(); form.dispatchEvent(new Event('draftchange')); } }, 'secondary'); actions.appendChild(add);
    actions.appendChild(tools.button(options.save, function () { options.submit(Array.prototype.map.call(list.querySelectorAll('textarea'), function (area) { return area.value; })); }, 'primary')); form.appendChild(actions); renumber(); root.appendChild(form); return form;
  }
  return { field: field, variants: variants, placeholderControls: placeholderControls };
}());
