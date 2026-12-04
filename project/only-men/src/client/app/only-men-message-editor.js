(function(window, document) {
  function attach(field, tokens) {
    var tools = document.createElement('div'), count = document.createElement('span'), preview = document.createElement('p');
    tools.className = 'message-editor-tools'; preview.className = 'message-preview'; preview.setAttribute('aria-label', 'Vereinfachte Vorschau · Beispieldaten, ohne Chatformatierung');
    var previewLabel = document.createElement('span'); previewLabel.className = 'message-preview-label'; previewLabel.textContent = 'Vereinfachte Vorschau · Beispieldaten, ohne Chatformatierung';
    function refresh() {
      count.textContent = field.value.length + ' / ' + field.maxLength + ' Zeichen';
      preview.textContent = field.value.replace(/\{([^{}]+)\}/g, function(all, token) {
        return token.indexOf('Channel:') === 0 ? token.slice(8) : { Nick: 'Alex', Channel: 'OnlyMen', Sekunden: '30', Datenschutz: 'Datenschutz' }[token] || all;
      }) || 'Vorschau erscheint beim Schreiben.';
    }
    tokens.forEach(function(token) {
      var button = document.createElement('button'); button.type = 'button'; button.textContent = '{' + token + '}';
      button.setAttribute('aria-label', 'Platzhalter ' + token + ' einfügen');
      button.onclick = function() {
        var start = field.selectionStart, end = field.selectionEnd, value = field.value.slice(0, start) + button.textContent + field.value.slice(end);
        if (value.length > field.maxLength) { field.setCustomValidity('Für diesen Platzhalter ist nicht genügend Platz.'); field.reportValidity(); field.focus(); return; }
        field.value = value; field.focus(); field.setSelectionRange(start + button.textContent.length, start + button.textContent.length);
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }; button.onmousedown = function(event) { event.preventDefault(); }; tools.appendChild(button);
    });
    tools.appendChild(count); field.parentNode.insertBefore(tools, field.nextSibling); tools.parentNode.insertBefore(previewLabel, tools.nextSibling); tools.parentNode.insertBefore(preview, previewLabel.nextSibling);
    field.addEventListener('input', function() { field.setCustomValidity(''); });
    field.addEventListener('input', refresh); field.onlyMenRefresh = refresh; refresh();
  }
  function refresh(container) { Array.prototype.forEach.call(container.querySelectorAll('textarea,input'), function(field) { if (field.onlyMenRefresh) { field.onlyMenRefresh(); } }); }
  function pending(form) {
    Array.prototype.forEach.call(form.querySelectorAll('input,textarea,button,select'), function(field) {
      if (!field.disabled) { field.disabled = true; field.setAttribute('data-pending-disabled', 'true'); }
    });
  }
  function release(container) { Array.prototype.forEach.call(container.querySelectorAll('[data-pending-disabled]'), function(field) { field.disabled = false; field.removeAttribute('data-pending-disabled'); }); }
  function variants(form, options) {
    var list = document.createElement('div'), summary = document.createElement('p'), add = document.createElement('button'), fields = [], minimum = options.allowEmpty ? 0 : 1, maximum = options.limit || 12;
    list.className = 'message-variant-list'; summary.className = 'variant-summary'; add.type = 'button'; add.className = 'add-variant'; add.textContent = options.addLabel || 'Variante hinzufügen';
    form.appendChild(summary); form.appendChild(list); form.appendChild(add);
    function read() { return fields.map(function(field) { return field.value; }); }
    function renumber() {
      summary.textContent = fields.length + ' von ' + maximum + ' Varianten'; add.disabled = fields.length >= maximum; add.hidden = maximum === 1;
      Array.prototype.forEach.call(list.children, function(entry, index) { var label = entry.querySelector('label'), remove = entry.querySelector('.remove-variant'); label.firstChild.nodeValue = maximum === 1 ? 'Nachricht' : 'Variante ' + (index + 1); remove.disabled = fields.length <= minimum; remove.hidden = maximum === 1; });
    }
    function append(value) {
      var entry = document.createElement('section'), label = document.createElement('label'), field = document.createElement('textarea'), remove = document.createElement('button');
      entry.className = 'message-variant'; label.appendChild(document.createTextNode('Variante')); field.rows = 3; field.maxLength = 300; field.value = value; field.setAttribute('aria-label', options.label || 'Textvariante'); label.appendChild(field); entry.appendChild(label); list.appendChild(entry); attach(field, options.tokens || []);
      remove.type = 'button'; remove.className = 'remove-variant'; remove.textContent = 'Entfernen'; entry.appendChild(remove); fields.push(field);
      remove.onclick = function() { if (fields.length <= minimum) { return; } fields.splice(fields.indexOf(field), 1); entry.remove(); renumber(); if (options.changed) { options.changed(); } };
    }
    function setValues(values) { if (JSON.stringify(values) === JSON.stringify(read())) { return; } fields = []; list.textContent = ''; (values.length ? values : minimum ? [''] : []).forEach(append); renumber(); }
    add.onclick = function() { if (fields.length >= maximum) { return; } append(''); renumber(); fields[fields.length - 1].focus(); if (options.changed) { options.changed(); } };
    (options.values && options.values.length ? options.values : minimum ? [''] : []).forEach(append); renumber();
    return { read: read, setValues: setValues };
  }
  window.OnlyMenMessageEditor = { attach: attach, refresh: refresh, pending: pending, release: release, variants: variants };
})(window, document);
