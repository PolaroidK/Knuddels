(function(window, document) {
  window.OnlyMenAdministrationPartners = { create: function(notice) {
    var entries = {}, values = {}, versions = {}, container = document.getElementById('partnerEditors'), settings = window.OnlyMenAdministrationMessageSettings.create('partner', 'savePartnerAdvertisingSettings', notice), sendButton = document.getElementById('sendPartnerNow'), label = document.createElement('label'), choice = document.createElement('select');
    label.textContent = 'Partnerchannel bearbeiten'; choice.id = 'partnerChoice'; label.appendChild(choice); container.appendChild(label);
    for (var i = 0; i < 3; i++) { var option = document.createElement('option'); option.value = i; option.textContent = 'Partnerchannel ' + (i + 1); choice.appendChild(option); }
    function editor(index, data) {
      var form = document.createElement('form'), title = document.createElement('h3'), nameLabel = document.createElement('label'), name = document.createElement('input'), enabledLabel = document.createElement('label'), enabled = document.createElement('input'), hint = document.createElement('p'), save = document.createElement('button'), reload = document.createElement('button'), entry;
      form.className = 'admin-card partner-editor'; form.id = 'partnerEditor' + index; title.textContent = 'Partnerchannel ' + (index + 1); form.appendChild(title);
      enabled.type = 'checkbox'; enabledLabel.className = 'check-label'; enabledLabel.appendChild(enabled); enabledLabel.appendChild(document.createTextNode('Diesen Partner aktivieren')); form.appendChild(enabledLabel);
      name.type = 'text'; name.maxLength = 50; nameLabel.textContent = 'Channelname'; nameLabel.appendChild(name); form.appendChild(nameLabel);
      var detail = document.createElement('p'); detail.className = 'hint'; detail.textContent = 'Bis zu vier tatsächlich benötigte Texte. {Channel} erzeugt den Beitrittslink; {Channel:Anzeigetext} erlaubt eine eigene Beschriftung. Pausieren erhält Name und Texte.'; form.appendChild(detail);
      entry = { form: form, name: name, enabled: enabled, base: data, index: index, version: versions[index], dirty: false, hint: hint, reload: reload };
      function changed() { entry.dirty = name.value !== entry.base.channel || enabled.checked !== (entry.base.enabled !== false) || JSON.stringify(entry.editor.read()) !== JSON.stringify(entry.base.messages); hint.textContent = entry.dirty ? 'Ungespeicherte Änderungen' : 'Keine offenen Änderungen'; window.OnlyMenAdministrationDrafts.set('partner' + index, entry.dirty); }
      entry.editor = window.OnlyMenMessageEditor.variants(form, { values: data.messages, tokens: ['Channel', 'Channel:Anzeigetext'], limit: 4, allowEmpty: true, addLabel: 'Werbetext hinzufügen', changed: changed });
      save.type = 'submit'; save.className = 'primary'; save.textContent = 'Diesen Partner speichern'; form.appendChild(save); reload.type = 'button'; reload.className = 'reload-server'; reload.textContent = 'Aktuellen Serverstand laden'; reload.hidden = true; form.appendChild(reload); hint.className = 'editor-hint'; form.appendChild(hint);
      reload.onclick = function() { window.OnlyMenAdministrationConfirmation.open('Partnerentwurf verwerfen?', 'Nur der Entwurf dieses Partners wird durch den aktuellen gespeicherten Stand ersetzt.', function() { entry.dirty = false; apply(entry, values[index]); window.OnlyMenAdministrationDrafts.set('partner' + index, false); notice('Serverstand geladen.'); }); };
      form.oninput = changed;
      form.onsubmit = function(event) { event.preventDefault(); window.OnlyMenMessageEditor.pending(form); if (!window.OnlyMenAdministrationRequests.send('savePartnerAdvertising', { index: index, expected: entry.version, enabled: enabled.checked, channel: name.value, messages: entry.editor.read() })) { window.OnlyMenMessageEditor.release(form); } };
      container.appendChild(form); apply(entry, data); return entry;
    }
    function apply(entry, data) { entry.base = data; entry.version = versions[entry.index]; entry.name.value = data.channel; entry.enabled.checked = data.enabled !== false; entry.editor.setValues(data.messages); entry.reload.hidden = true; }
    function show() { var index = Number(choice.value); if (values[index] && !entries[index]) { entries[index] = editor(index, values[index]); } Object.keys(entries).forEach(function(key) { entries[key].form.hidden = Number(key) !== index; }); }
    choice.onchange = show;
    Client.addEventListener('partnerAdvertisingSettings', function(event) { settings.apply(event.data); sendButton.disabled = event.data.activePartners === 0; sendButton.removeAttribute('data-request-pending'); });
    Client.addEventListener('partnerAdvertisingEntry', function(event) {
      var data = event.data, entry = entries[data.index]; values[data.index] = data.partner; versions[data.index] = data.revision;
      choice.options[data.index].textContent = 'Partner ' + (data.index + 1) + (data.partner.channel ? ' · ' + data.partner.channel : ' · frei') + (data.partner.enabled === false ? ' · pausiert' : '');
      if (entry) { if (data.saved && window.OnlyMenAdministrationRequests.matches(data)) { entry.dirty = false; window.OnlyMenAdministrationDrafts.set('partner' + data.index, false); entry.hint.textContent = 'Speichern bestätigt'; } if (!entry.dirty) { apply(entry, data.partner); } else if (JSON.stringify(entry.base) !== JSON.stringify(data.partner)) { entry.hint.textContent = 'Lokaler Entwurf · neue Serverdaten vorhanden'; entry.reload.hidden = false; } }
      if (data.message) { notice(data.message, !data.saved); } show();
    });
    sendButton.onclick = function() { window.OnlyMenAdministrationConfirmation.open('Partnerwerbung öffentlich senden?', 'Ein aktiver Partner und einer seiner gespeicherten Texte werden zufällig ausgewählt. Offene Entwürfe bleiben ungespeichert. Das nächste automatische Intervall beginnt danach neu.', function() { sendButton.disabled = true; sendButton.setAttribute('data-request-pending', 'true'); if (!window.OnlyMenAdministrationRequests.send('sendPartnerAdvertising', { confirmed: true })) { sendButton.disabled = false; } }); };
    return { load: function() { window.OnlyMenAdministrationRequests.send('refreshPartnerAdvertising', {}); } };
  } };
})(window, document);
