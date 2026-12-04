// Bearbeitet die serverseitig gespeicherten Gewinn- und Begrüßungstexte.
(function () {
  var page = window.Client && Client.pageData || {}, state = page;
  var form = document.getElementById('template-form'), templates = document.getElementById('template-list');
  var greetingForm = document.getElementById('greeting-form'), greetings = document.getElementById('greeting-list');
  var previews = document.getElementById('preview-list'), message = document.getElementById('message');
  function element(name, value) { var node = document.createElement(name); if (value) { node.textContent = value; } return node; }
  function collect(root) { return Array.prototype.map.call(root.querySelectorAll('textarea'), function (input) { return input.value; }); }
  function greetingTemplate() {
    var result = {};
    Array.prototype.forEach.call(greetings.querySelectorAll('fieldset'), function (group) { result[group.getAttribute('data-period')] = collect(group); });
    return result;
  }
  function greetingEditor(values) {
    greetings.textContent = '';
    Object.keys(values || {}).forEach(function (period) {
      var group = element('fieldset'), legend = element('legend', ({ night: 'Nacht', morning: 'Morgen', day: 'Tag', evening: 'Abend' })[period] || period);
      group.setAttribute('data-period', period); group.appendChild(legend);
      values[period].forEach(function (template, index) {
        var label = element('label'), title = element('strong', 'Variante ' + (index + 1)), input = document.createElement('textarea');
        input.value = template; input.maxLength = 260; input.required = true; input.setAttribute('aria-label', legend.textContent + ' Variante ' + (index + 1));
        label.appendChild(title); label.appendChild(input); group.appendChild(label);
      });
      greetings.appendChild(group);
    });
  }
  function draw(data) {
    state = data || state; templates.textContent = ''; previews.textContent = '';
    message.textContent = state.message || '';
    (state.templates || []).forEach(function (template, index) {
      var label = element('label'), title = element('strong', 'Variante ' + (index + 1)), input = document.createElement('textarea');
      input.value = template; input.maxLength = 260; input.required = true; input.setAttribute('aria-label', 'Meldung Variante ' + (index + 1));
      label.appendChild(title); label.appendChild(input); templates.appendChild(label);
    });
    (state.previews || []).forEach(function (entry) {
      var card = element('article'), title = element('strong', entry.title), sample = element('code', entry.text);
      card.appendChild(title); card.appendChild(sample); previews.appendChild(card);
    });
    greetingEditor(state.greetings);
  }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (window.HogClientTransport) { HogClientTransport.send('hog:result-announcements:save', { templates: collect(templates) }); }
  });
  greetingForm.addEventListener('submit', function (event) {
    event.preventDefault();
    if (window.HogClientTransport) { HogClientTransport.send('hog:result-announcements:save', { kind: 'greeting', templates: greetingTemplate() }); }
  });
  if (window.HogClientTransport) { HogClientTransport.listen('hog:result-announcements:state', draw); }
  document.getElementById('version').textContent = page.version ? 'v' + page.version : '';
  draw(state);
}());
