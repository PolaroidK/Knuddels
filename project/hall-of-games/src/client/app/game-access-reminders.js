// Redaktion für zeitversetzte öffentliche Channel-Hinweise.
window.HogAccessReminders = {
  render: function (root, state, tools) {
    return HogAccessChannelMessages.render(root, state.reminder, tools, {
      key: 'reminders', title: 'Channel-Hinweise', label: 'Hinweis',
      detail: 'Zufällige Ausgabe nur in belegten Channels. {Games} und weitere Platzhalter werden beim Senden zu anklickbaren Befehlen. Für eigene Befehle: {Anzeigetext|/befehl}.',
      tokens: ['{Games}', '{Beitreten:Spiel-ID:Lobby-ID}', '{Newsletter}', '{Newsletter aus}', '{Bug}'],
      add: 'Hinweis hinzufügen', example: '📬 Hall of Games: Abonniere Neuigkeiten über {Newsletter}.', toggle: 'Automatische Hinweise aktiv',
      saveEvent: 'hog:access:save-reminders', sendEvent: 'hog:access:send-reminder', sendLabel: 'Jetzt öffentlichen Hinweis senden',
      confirmTitle: 'Hinweis öffentlich senden?', confirmDetail: 'Ein zufällig ausgewählter gespeicherter Hinweis wird sofort öffentlich im Channel gesendet. Offene Entwürfe werden dabei nicht gespeichert.'
    });
  }
};
