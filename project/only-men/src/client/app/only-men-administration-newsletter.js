(function(window, document) {
  window.OnlyMenAdministrationNewsletter = { create: function(notice) {
    var form = document.getElementById('newsletterForm'), topic = document.getElementById('newsletterTopic'), subject = document.getElementById('newsletterSubject'), text = document.getElementById('newsletterText'), send = document.getElementById('sendNewsletter'), drafts = {}, changed = {}, current = '', stored = {}, bases = {}, versions = {}, remoteVersions = {}, sending = false;
    window.OnlyMenMessageEditor.attach(subject, ['Nick', 'Channel']); window.OnlyMenMessageEditor.attach(text, ['Nick', 'Channel', 'Datenschutz']);
    function remember() { if (current) { drafts[current] = { subject: subject.value, text: text.value }; } }
    function show() { var value = drafts[topic.value] || stored[topic.value] || {}; current = topic.value; subject.value = value.subject || ''; text.value = value.text || ''; window.OnlyMenMessageEditor.refresh(form); send.disabled = sending || !subject.value.trim() || text.value.trim().length < 12; }
    var reload=document.createElement('button');reload.type='button';reload.className='reload-server';reload.textContent='Aktuellen Serverstand laden';form.appendChild(reload);reload.onclick=function(){var selected=current;window.OnlyMenAdministrationConfirmation.open('Themenentwurf verwerfen?','Nur der Entwurf dieses Newsletter-Themas wird durch den aktuellen gespeicherten Stand ersetzt.',function(){delete changed[selected];drafts[selected]=stored[selected]||{subject:'',text:''};bases[selected]=drafts[selected];versions[selected]=remoteVersions[selected];window.OnlyMenAdministrationDrafts.set('newsletter-'+selected,false);show();notice('Serverstand geladen.');});};
    topic.onchange = function() { remember(); show(); };
    form.oninput = function(event) { if (event.target === topic) { return; } remember(); changed[current] = JSON.stringify(drafts[current]) !== JSON.stringify(bases[current] || { subject: '', text: '' }); window.OnlyMenAdministrationDrafts.set('newsletter-' + current, changed[current]); send.disabled = sending || !subject.value.trim() || text.value.trim().length < 12; };
    form.onsubmit = function(event) { event.preventDefault(); remember(); window.OnlyMenMessageEditor.pending(form); window.OnlyMenAdministrationRequests.send('saveNewsletterDraft', { topic: current, subject: subject.value, text: text.value, expected: versions[current] }); };
    send.onclick = function() {
      var selected = current, value = { subject: subject.value, text: text.value };
      window.OnlyMenAdministrationConfirmation.open('Einmalige Zusatzmeldung versenden?', 'Der aktuell sichtbare Betreff und Text werden an die Abonnenten dieses Themas gesendet. Dies speichert oder ändert die Vorlage nicht.\n\n' + value.subject, function() { window.OnlyMenMessageEditor.pending(form); if (!window.OnlyMenAdministrationRequests.send('sendNewsletter', { topic: selected, subject: value.subject, text: value.text, confirmed: true })) { window.OnlyMenMessageEditor.release(form); } });
    };
    Client.addEventListener('newsletterAdministration', function(event) {
      var data = event.data; sending = data.sending;
      if (!topic.options.length) { data.topics.forEach(function(entry) { var option = document.createElement('option'); option.value = entry.id; option.textContent = entry.label; topic.appendChild(option); }); }
      show();
      if (data.message) { notice(data.message); }
    });
    Client.addEventListener('newsletterDraft', function(event) {
      var data = event.data; stored[data.topic] = data.draft; remoteVersions[data.topic] = data.revision;
      if (data.saved && window.OnlyMenAdministrationRequests.matches(data)) { delete changed[data.topic]; window.OnlyMenAdministrationDrafts.set('newsletter-' + data.topic, false); }
      if (!changed[data.topic]) { drafts[data.topic] = data.draft; bases[data.topic] = data.draft; versions[data.topic] = data.revision; } else if (JSON.stringify(bases[data.topic]) !== JSON.stringify(data.draft)) { notice('Lokaler Entwurf · neue Serverdaten vorhanden. Wechsle nicht unbemerkt auf den Serverstand.', true); } show();
    });
    Client.addEventListener('newsletterHistory', window.OnlyMenListTransfers.create('history', function(entries) {
      var history = document.getElementById('newsletterHistory'); history.textContent = entries.length ? '' : 'Noch kein Newsletter versendet.';
      entries.forEach(function(entry) { var row = document.createElement('p'); row.className = 'newsletter-history'; row.textContent = new Date(entry.startedAt).toLocaleString('de-DE') + ' · ' + entry.subject + ' · ' + entry.status + ' · ' + entry.sent + ' versendet (' + entry.privateCount + ' privat, ' + entry.postCount + ' per Post), ' + entry.failed + ' fehlgeschlagen'; history.appendChild(row); });
    }));
    return { load: function() { window.OnlyMenAdministrationRequests.send('refreshNewsletterAdministration', {}); } };
  } };
})(window, document);
