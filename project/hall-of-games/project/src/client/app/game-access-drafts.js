// Hält Formulare nur für die Lebensdauer des geöffneten Verwaltungsfensters.
window.HogAccessDrafts = (function () {
  var entries = {};
  function fields(form) { return Array.prototype.slice.call(form.querySelectorAll('input,textarea,select')); }
  function values(form) { return fields(form).map(function (field) { return { name: field.name, type: field.type, value: field.value, checked: field.checked }; }); }
  function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function capture(root) {
    Array.prototype.forEach.call(root.querySelectorAll('form[data-draft]'), function (form) {
      var entry = entries[form.dataset.draft]; if (!entry) { return; }
      entry.values = values(form); entry.dirty = !equal(entry.values, entry.base);
    });
  }
  function mount(root, changed) {
    Array.prototype.forEach.call(root.querySelectorAll('form[data-draft]'), function (form) {
      var key = form.dataset.draft, entry = entries[key], server = values(form), controls = fields(form), label;
      if (!entry) { entry = entries[key] = { base: server, values: server, dirty: false, remote: form.dataset.server }; }
      else if (!entry.dirty && !entry.pending) { entry.base = server; entry.values = server; entry.remote = form.dataset.server; }
      if (entry.dirty || entry.pending) {
        entry.conflict = form.dataset.server ? form.dataset.server !== entry.remote : !equal(server, entry.base);
        controls.forEach(function (field, index) { var saved = entry.values[index]; if (saved && saved.name === field.name) { field.value = saved.value; if (field.type === 'checkbox') { field.checked = saved.checked; } } });
      }
      label = form.querySelector('.draft-status'); if (!label) { label = document.createElement('span'); label.className = 'draft-status'; form.appendChild(label); }
      function status() { label.textContent = entry.pending ? 'Wird gespeichert …' : entry.error || (entry.dirty ? entry.conflict ? 'Lokaler Entwurf · neue Serverdaten vorhanden' : 'Ungespeicherte Änderungen' : entry.saved ? 'Speichern bestätigt' : 'Keine offenen Änderungen'); }
      function update() { entry.values = values(form); entry.dirty = !equal(entry.values, entry.base); entry.error = ''; status(); changed(); }
      form.addEventListener('input', update); form.addEventListener('change', update); form.addEventListener('submit', function (event) { event.preventDefault(); });
      form.addEventListener('draftchange', update); status();
      controls.forEach(function (field) { field.dispatchEvent(new Event('input', { bubbles: false })); });
      form.dispatchEvent(new Event('draftrestored'));
    });
  }
  function templates(key, fallback) { var entry = entries[key]; return entry && (entry.dirty || entry.pending) ? entry.values.filter(function (field) { return field.type === 'textarea'; }).map(function (field) { return field.value; }) : fallback; }
  function begin(key) { var entry = entries[key]; if (!entry) { return null; } entry.pending = true; entry.sent = JSON.parse(JSON.stringify(entry.values)); entry.error = ''; return entry.sent; }
  function finish(key, ok, message) { var entry = entries[key]; if (!entry) { return; } entry.pending = false; entry.error = ok ? '' : message; if (ok) { entry.base = entry.sent; entry.dirty = !equal(entry.values, entry.sent); entry.saved = true; entry.conflict = false; } }
  function dirty() { return Object.keys(entries).some(function (key) { return entries[key].dirty || entries[key].pending; }); }
  return { capture: capture, mount: mount, templates: templates, begin: begin, finish: finish, dirty: dirty };
}());
