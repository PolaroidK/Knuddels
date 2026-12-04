// Drei getrennte Partnerredaktionen mit höchstens vier Varianten je Channel.
window.HogAccessPartners = {
  render: function (root, state, tools) {
    var data = state.partnerAds, settings, controls;
    if (!data) { root.appendChild(tools.node('p', 'Partnerchannel werden geladen …', 'loading')); return; }
    settings = tools.node('form', undefined, 'editor'); settings.dataset.draft = 'partner-settings'; settings.dataset.server = JSON.stringify([data.enabled, data.intervalMinutes]);
    settings.appendChild(tools.node('h2', 'Partnerchannel-Werbung'));
    settings.appendChild(tools.node('p', 'Drei Partnerchannel mit jeweils bis zu vier Werbetexten. Das Intervall gilt gemeinsam für Partnerwerbung und ist unabhängig von Channel-Hinweisen und Newsletter. Pro Ausgabe werden ein aktiver Partnerchannel und einer seiner Texte zufällig gewählt. Deaktiviere einzelne Channel, um sie zu pausieren. Leere Bereiche werden übersprungen.'));
    controls = HogAccessChannelMessages.controls(tools, data, 'Automatische Partnerwerbung aktiv'); settings.appendChild(controls.node);
    settings.appendChild(tools.button('Versandeinstellungen speichern', function () { tools.send('hog:access:save-partner-ads', { settings: controls.read() }); }, 'primary'));
    settings.appendChild(HogAccessChannelMessages.sendButton(data, tools, { sendEvent: 'hog:access:send-partner-ad', sendLabel: 'Jetzt Partnerwerbung senden', confirmTitle: 'Partnerwerbung öffentlich senden?', confirmDetail: 'Ein gespeicherter Werbetext wird im aktuellen Channel gesendet. Offene Entwürfe bleiben ungespeichert. Das nächste automatische Intervall beginnt danach neu.' }));
    if (data.enabled && data.nextAt) { settings.appendChild(tools.node('p', 'Nächste Ausgabe frühestens: ' + new Date(data.nextAt).toLocaleString('de-DE') + '.', 'hint')); }
    root.appendChild(settings);
    [0, 1, 2].forEach(function (index) {
      var channel = (data.channels || [])[index] || { name: '', enabled: false, templates: [] }, name = document.createElement('input'), enabled = document.createElement('input'), enabledLabel = tools.node('label', undefined, 'check'), title = 'Partnerchannel ' + (index + 1), form, heading;
      name.name = 'channel'; name.maxLength = 64; name.value = channel.name; name.className = 'partner-channel-name'; name.setAttribute('aria-label', title + ' – Channelname');
      enabled.type = 'checkbox'; enabled.name = 'enabled'; enabled.checked = channel.enabled !== false && !!channel.name && channel.templates.length > 0; enabled.setAttribute('aria-label', title + ' aktivieren'); enabledLabel.appendChild(enabled); enabledLabel.appendChild(tools.node('span', title + ' aktiv'));
      form = HogAccessTextEditor.variants(root, tools, { key: 'partner-channel-' + index, title: title + (channel.name ? ': ' + channel.name : ' · frei'), label: title + ' – Werbetext', detail: 'Name, Aktivierung und Texte dieses Channels werden separat gespeichert. {Channel} zeigt den Channelnamen als klickbaren Linktext; mit {Channel:Linktext} kannst du einen eigenen Linktext festlegen. Auch nach einer Umbenennung bleibt das Linkziel aktuell.', min: 12, lengthHint: 'Bis zu 260 Zeichen; auch {Channel} allein ist möglich.', limit: 4, allowEmpty: true, values: channel.templates, tokens: ['{Channel}'], preview: function (text) { return text.replace(/\{Channel(?::([^{}|]+))?\}/g, function (token, label) { var target = name.value || 'Channelname'; return '°>' + (label || target) + '|/go ' + target + '<°'; }); }, add: 'Werbetext hinzufügen', save: title + ' speichern', example: '', submit: function (templates) { tools.send('hog:access:save-partner-channel', { index: index, channel: { name: name.value, enabled: enabled.checked, templates: templates } }); } });
      name.addEventListener('input', function () {
        heading.firstChild.textContent = title + (name.value ? ': ' : ' · ');
        name.style.width = Math.min(64, Math.max(22, name.value.length + 2)) + 'ch';
        Array.prototype.forEach.call(form.querySelectorAll('textarea'), function (area, textIndex) {
          var textLabel = area.parentNode.firstChild, channelName = name.value || title, textTitle = channelName + ' – Werbetext ' + (textIndex + 1);
          textLabel.textContent = textTitle; area.setAttribute('aria-label', textTitle); area.dispatchEvent(new Event('input', { bubbles: false }));
        });
      });
      heading = form.querySelector('h2'); heading.className += ' partner-channel-heading'; heading.textContent = title + ': '; heading.appendChild(name);
      form.dataset.server = JSON.stringify(channel); form.insertBefore(enabledLabel, form.querySelector('.template-list'));
      name.dispatchEvent(new Event('input', { bubbles: false }));
    });
  }
};
