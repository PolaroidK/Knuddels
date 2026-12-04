// Gemeinsame Redaktion für öffentliche Nachrichten mit eigenen Entwürfen und Versandaktionen.
window.HogAccessChannelMessages = {
  controls: function (tools, data, toggleText) {
    var settings = tools.node('div'), enabled = document.createElement('input'), toggle = tools.node('label', undefined, 'check'), label = tools.node('label', 'Intervall'), interval = document.createElement('select');
    enabled.type = 'checkbox'; enabled.name = 'enabled'; enabled.checked = data.enabled === true; toggle.appendChild(enabled); toggle.appendChild(tools.node('span', toggleText)); settings.appendChild(toggle);
    interval.name = 'interval'; interval.setAttribute('aria-label', 'Intervall'); [15, 30, 60, 90, 120, 180].forEach(function (minutes) { var option = tools.node('option', 'Alle ' + minutes + ' Minuten'); option.value = minutes; option.selected = Number(data.intervalMinutes) === minutes; interval.appendChild(option); }); label.appendChild(interval); settings.appendChild(label);
    return { node: settings, read: function () { return { enabled: enabled.checked, intervalMinutes: Number(interval.value) }; } };
  },
  sendButton: function (data, tools, options) {
    return tools.button(options.sendLabel, function () { tools.confirm(options.confirmTitle, options.confirmDetail, 'Jetzt senden', function () { tools.send(options.sendEvent); }); }, 'secondary', !data.enabled);
  },
  render: function (root, data, tools, options) {
    var controls, form;
    if (!data) { root.appendChild(tools.node('p', options.title + ' wird geladen …', 'loading')); return; }
    form = HogAccessTextEditor.variants(root, tools, { key: options.key, title: options.title, label: options.label, detail: options.detail, min: 12, values: data.templates || [], commandShortcuts: true, tokens: options.tokens, add: options.add, save: options.title + ' speichern', example: options.example, submit: function (templates) { var value = controls.read(); value.templates = templates; tools.send(options.saveEvent, { settings: value }); } });
    controls = HogAccessChannelMessages.controls(tools, data, options.toggle); form.insertBefore(controls.node, form.querySelector('.template-list'));
    form.appendChild(HogAccessChannelMessages.sendButton(data, tools, options));
    if (data.enabled && data.nextAt) { form.appendChild(tools.node('p', 'Nächste Ausgabe frühestens: ' + new Date(data.nextAt).toLocaleString('de-DE') + '.', 'hint')); }
    return form;
  }
};
