(function(window, document) {
  window.OnlyMenAdministrationBotTexts = { create: function(notice) {
    var entries = {}, dataByKey = {}, container = document.getElementById('botTextEditors'), settings = document.getElementById('greetingSettingsForm'), enabled = document.getElementById('greetingsEnabled'), settingsDirty = false;
    var label = document.createElement('label'), category = document.createElement('select'), periods = document.createElement('nav'), period = 'morning', active = '', positions = {}, content = document.getElementById('adminContent');
    category.id = 'botTextCategory'; label.textContent = 'Bearbeitungsbereich'; label.appendChild(category);
    [['greetings','Öffentliche Begrüßungen'],['interest','Interesse erhalten · privat'],['report','Neue Meldung ans Team · privat'],['updatePrepare','Öffentliche Update-Ansage'],['updateRestart','Butler-Meldung beim Neustart']].forEach(function(value) { var option = document.createElement('option'); option.value = value[0]; option.textContent = value[1]; category.appendChild(option); });
    periods.className = 'editor-periods'; periods.setAttribute('aria-label', 'Tageszeit wählen');
    [['morning','Morgen'],['day','Tag'],['evening','Abend'],['night','Nacht']].forEach(function(value) { var button = document.createElement('button'); button.type = 'button'; button.textContent = value[1]; button.setAttribute('data-period', value[0]); button.onclick = function() { period = value[0]; show(); }; periods.appendChild(button); });
    settings.parentNode.insertBefore(label, settings); settings.parentNode.insertBefore(periods, settings);
    function editor(data) {
      var form = document.createElement('form'), title = document.createElement('h3'), detail = document.createElement('p'), hint = document.createElement('p'), save = document.createElement('button'), reload = document.createElement('button');
      form.id = 'botText-' + data.key; form.className = 'admin-card bot-text-editor'; title.textContent = data.label; detail.className = 'hint';
      detail.textContent = data.greeting ? 'Eine bis zwölf eigene Begrüßungen. Jede Begrüßung benötigt {Nick}. Gespeichert wird nur diese Tageszeit.' : data.single ? 'Ein Zwecktext mit eigener Speicheraktion. Die Vorschau sendet keine Nachricht.' : 'Nur die tatsächlich benötigten Varianten pflegen. Die Nachricht bleibt privat.';
      form.appendChild(title); form.appendChild(detail);
      var entry = { form: form, dirty: false, base: data.variants, version: data.revision, latest: data, hint: hint };
      function changed() { entry.dirty = JSON.stringify(entry.editor.read()) !== JSON.stringify(entry.base); hint.textContent = entry.dirty ? 'Ungespeicherte Änderungen' : 'Keine offenen Änderungen'; window.OnlyMenAdministrationDrafts.set('botText-' + data.key, entry.dirty); }
      entry.editor = window.OnlyMenMessageEditor.variants(form, { values: data.variants, tokens: data.tokens, limit: data.limit, addLabel: data.greeting ? 'Begrüßung hinzufügen' : 'Variante hinzufügen', changed: changed });
      save.type = 'submit'; save.className = 'primary'; save.textContent = data.greeting ? 'Begrüßungen dieser Tageszeit speichern' : 'Text speichern'; form.appendChild(save);
      reload.type = 'button'; reload.className = 'reload-server'; reload.textContent = 'Aktuellen Serverstand laden'; reload.hidden = true; form.appendChild(reload); hint.className = 'editor-hint'; form.appendChild(hint);
      reload.onclick = function() { window.OnlyMenAdministrationConfirmation.open('Lokalen Entwurf verwerfen?', 'Der aktuelle Serverstand ersetzt ausschließlich den Entwurf dieses Bearbeitungsbereichs.', function() { entry.dirty = false; entry.base = entry.latest.variants; entry.version = entry.latest.revision; entry.editor.setValues(entry.base); window.OnlyMenAdministrationDrafts.set('botText-' + data.key, false); reload.hidden = true; hint.textContent = 'Serverstand geladen.'; notice('Serverstand geladen.'); }); };
      entry.reload = reload; form.oninput = changed;
      form.onsubmit = function(event) { event.preventDefault(); window.OnlyMenMessageEditor.pending(form); if (!window.OnlyMenAdministrationRequests.send('saveBotText', { key: data.key, expected: entry.version, variants: entry.editor.read() })) { window.OnlyMenMessageEditor.release(form); } };
      container.appendChild(form); return entry;
    }
    function show() {
      if (active) { positions[active] = content.scrollTop; }
      var greeting = category.value === 'greetings', key = greeting ? period : category.value, data = dataByKey[key];
      settings.hidden = periods.hidden = !greeting;
      Array.prototype.forEach.call(periods.children, function(button) { button.setAttribute('aria-pressed', String(button.getAttribute('data-period') === period)); });
      if (data && !entries[key]) { entries[key] = editor(data); }
      Object.keys(entries).forEach(function(name) { entries[name].form.hidden = name !== key; }); active = key; content.scrollTop = positions[key] || 0;
    }
    category.onchange = show;
    Client.addEventListener('botTextEntry', function(event) {
      var data = event.data, entry = entries[data.key]; dataByKey[data.key] = data;
      if (entry) {
        entry.latest = data;
        if (data.saved && window.OnlyMenAdministrationRequests.matches(data)) { entry.dirty = false; window.OnlyMenAdministrationDrafts.set('botText-' + data.key, false); }
        if (!entry.dirty) { entry.base = data.variants; entry.version = data.revision; entry.editor.setValues(data.variants); entry.reload.hidden = true; }
        else if (JSON.stringify(entry.base) !== JSON.stringify(data.variants)) { entry.hint.textContent = 'Lokaler Entwurf · neue Serverdaten vorhanden'; entry.reload.hidden = false; }
        if (data.message) { entry.hint.textContent = data.message; notice(data.message, !data.saved); }
      }
      if (!active || active === data.key) { show(); }
    });
    settings.oninput = function() { settingsDirty = true; window.OnlyMenAdministrationDrafts.set('greetings', true); };
    settings.onsubmit = function(event) { event.preventDefault(); window.OnlyMenMessageEditor.pending(settings); if (!window.OnlyMenAdministrationRequests.send('saveGreetingSettings', { enabled: enabled.checked })) { window.OnlyMenMessageEditor.release(settings); } };
    Client.addEventListener('greetingSettings', function(event) { var data = event.data; if (data.saved && window.OnlyMenAdministrationRequests.matches(data)) { settingsDirty = false; window.OnlyMenAdministrationDrafts.set('greetings', false); } if (!settingsDirty) { enabled.checked = data.enabled; } if (data.message) { notice(data.message); } });
    show(); return { load: function() { window.OnlyMenAdministrationRequests.send('refreshBotTexts', {}); } };
  } };
})(window, document);
