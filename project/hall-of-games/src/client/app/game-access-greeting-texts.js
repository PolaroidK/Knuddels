// Jeder Tageszeitentwurf bleibt unabhängig erhalten; gespeichert wird nur die Auswahl.
window.HogAccessGreetingTexts = {
  render: function (root, state, tools) {
    var labels = { night: 'Nacht', morning: 'Morgen', day: 'Tag', evening: 'Abend' }, period = state.greetingPeriod || 'day', tabs = tools.node('nav', undefined, 'period-tabs'), values = state.greetingTemplates && state.greetingTemplates[period];
    Object.keys(labels).forEach(function (entry) { var control = tools.button(labels[entry], function () { state.greetingPeriod = entry; tools.render(); }, 'period-tab' + (entry === period ? ' active' : '')); control.setAttribute('aria-pressed', String(entry === period)); tabs.appendChild(control); });
    if (!values) { root.appendChild(tabs); root.appendChild(tools.node('p', 'Begrüßungen werden geladen …', 'loading')); return; }
    HogAccessTextEditor.variants(root, tools, { key: 'greetings-' + period, title: 'Begrüßungen · ' + labels[period], label: labels[period] + ' · Variante', detail: 'Eine bis zwölf Varianten je Tageszeit. {nick} ist erforderlich. Gespeichert wird nur diese Tageszeit.', tabs: tabs, values: values, min: 12, tokens: ['{nick}'], add: 'Begrüßung hinzufügen', save: labels[period] + '-Begrüßungen speichern', example: '{nick}, willkommen in der Hall of Games!', submit: function (values) { tools.send('hog:access:save-greetings', { period: period, templates: values }); } });
  }
};
