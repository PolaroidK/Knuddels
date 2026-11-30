(function(window, document) {
  window.OnlyMenAdministrationAnnouncements = { create: function(notice) {
    var container = document.getElementById('announcementEditors'), settings = window.OnlyMenAdministrationMessageSettings.create('announcement', 'saveBotAnnouncementSettings', notice), manualForm = document.getElementById('manualAnnouncementForm'), manual = document.getElementById('manualAnnouncement'), base = [], latest = [], baseVersion = '', latestVersion = '', dirty = false, editor, manualPending = false;
    var form = document.createElement('form'), title = document.createElement('h3'), detail = document.createElement('p'), save = document.createElement('button'), sendSaved = document.createElement('button'), hint = document.createElement('p'), reload = document.createElement('button'), manualDetails = document.createElement('details'), manualSummary = document.createElement('summary');
    form.id = 'announcementSeriesEditor'; form.className = 'admin-card'; title.textContent = 'Channel-Hinweise'; detail.className = 'hint'; detail.textContent = 'Eine Nachrichtenreihe mit bis zu zwölf Varianten. Speichern ändert die Reihe; Sofortversand wählt einen gespeicherten Hinweis zufällig und speichert keinen offenen Entwurf.'; form.appendChild(title); form.appendChild(detail);
    function changed() { dirty = JSON.stringify(editor.read()) !== JSON.stringify(base); hint.textContent = dirty ? 'Ungespeicherte Änderungen' : 'Keine offenen Änderungen'; window.OnlyMenAdministrationDrafts.set('announcementSeries', dirty); }
    editor = window.OnlyMenMessageEditor.variants(form, { values: [], tokens: ['Channel', 'Datenschutz'], limit: 12, addLabel: 'Hinweis hinzufügen', changed: changed });
    save.type = 'submit'; save.className = 'primary'; save.textContent = 'Hinweisreihe speichern'; form.appendChild(save); sendSaved.type = 'button'; sendSaved.id = 'sendSavedAnnouncement'; sendSaved.textContent = 'Jetzt gespeicherten Hinweis senden'; form.appendChild(sendSaved);
    reload.type = 'button'; reload.className = 'reload-server'; reload.textContent = 'Aktuellen Serverstand laden'; reload.hidden = true; form.appendChild(reload); hint.className = 'editor-hint'; form.appendChild(hint); container.appendChild(form);
    reload.onclick = function() { window.OnlyMenAdministrationConfirmation.open('Entwurf der Hinweisreihe verwerfen?', 'Nur dieser lokale Entwurf wird durch den aktuellen gespeicherten Stand ersetzt.', function() { dirty = false; base = latest; baseVersion = latestVersion; editor.setValues(base); reload.hidden = true; window.OnlyMenAdministrationDrafts.set('announcementSeries', false); notice('Serverstand geladen.'); }); };
    form.oninput = changed;
    form.onsubmit = function(event) { event.preventDefault(); window.OnlyMenMessageEditor.pending(form); if (!window.OnlyMenAdministrationRequests.send('saveBotAnnouncement', { messages: editor.read(), expected: baseVersion })) { window.OnlyMenMessageEditor.release(form); } };
    function send(payload, source, detailText) {
      window.OnlyMenAdministrationConfirmation.open('Öffentliche Nachricht senden?', detailText, function() { manualPending = source === manualForm; payload.confirmed = true; window.OnlyMenMessageEditor.pending(source); if (!window.OnlyMenAdministrationRequests.send('sendBotAnnouncement', payload)) { window.OnlyMenMessageEditor.release(source); } });
    }
    sendSaved.onclick = function() { send({}, form, 'Ein zufälliger Hinweis aus der gespeicherten Reihe wird jetzt öffentlich gesendet. Offene Entwürfe bleiben ungespeichert. Das nächste automatische Intervall beginnt danach neu.'); };
    window.OnlyMenMessageEditor.attach(manual, ['Channel', 'Datenschutz']);
    manualSummary.textContent = 'Einmalige freie Channel-Nachricht'; manualDetails.appendChild(manualSummary); manualForm.parentNode.removeChild(manualForm); manualDetails.appendChild(manualForm); document.getElementById('panel-announcements').appendChild(manualDetails);
    manual.oninput = function() { window.OnlyMenAdministrationDrafts.set('manualAnnouncement', !!manual.value); };
    manualForm.onsubmit = function(event) { event.preventDefault(); if (!manual.value.trim()) { notice('Bitte gib einen Nachrichtentext ein.', true); return; } send({ message: manual.value }, manualForm, 'Der sichtbare Text wird einmalig öffentlich gesendet. Er wird nicht in der Hinweisreihe gespeichert.\n\n' + manual.value); };
    Client.addEventListener('botAnnouncementSettings', function(event) {
      settings.apply(event.data); latestVersion = event.data.revision; if (!dirty) { baseVersion = latestVersion; } sendSaved.disabled = !base.length;
      if (event.data.sent && manualPending && window.OnlyMenAdministrationRequests.matches(event.data)) { manual.value = ''; window.OnlyMenMessageEditor.refresh(manualForm); window.OnlyMenAdministrationDrafts.set('manualAnnouncement', false); manualPending = false; }
    });
    Client.addEventListener('botAnnouncementTemplates', window.OnlyMenListTransfers.create('templates', function(values) {
      latest = values;
      if (!dirty) { base = values; editor.setValues(values); }
      else if (JSON.stringify(base) !== JSON.stringify(values)) { hint.textContent = 'Lokaler Entwurf · neue Serverdaten vorhanden'; reload.hidden = false; }
      sendSaved.disabled = !values.length;
    }));
    Client.addEventListener('botAnnouncementTemplateSaved', function(event) {
      if (!window.OnlyMenAdministrationRequests.matches(event.data)) { return; }
      dirty = false; base = latest = event.data.messages; baseVersion = latestVersion = event.data.revision; editor.setValues(base); reload.hidden = true; hint.textContent = 'Speichern bestätigt'; window.OnlyMenAdministrationDrafts.set('announcementSeries', false); notice(event.data.message);
    });
    return { load: function() { window.OnlyMenAdministrationRequests.send('refreshBotAnnouncements', {}); } };
  } };
})(window, document);
