// Öffentliche Gewinnmeldungen, getrennt von sonstigen Vorlagen.
window.HogAccessResultTexts = {
  render: function (root, state, tools) {
    if (!state.resultTemplates) { root.appendChild(tools.node('p', 'Gewinntexte werden geladen …', 'loading')); return; }
    HogAccessTextEditor.variants(root, tools, { key: 'results', title: 'Gewinntexte', label: 'Gewinntext', detail: 'Eine bis zwölf Varianten. Alle drei Platzhalter sind erforderlich.', values: state.resultTemplates, min: 18, tokens: ['{{game}}', '{{winner}}', '{{score}}'], add: 'Gewinntext hinzufügen', save: 'Gewinntexte speichern', example: '🏆 {{game}}: {{winner}} gewinnt{{score}}!', submit: function (templates) { tools.send('hog:access:save-results', { templates: templates }); } });
  }
};
