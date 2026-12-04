// Konfigurierbare Channel-Hinweise mit unveränderten Speicherschlüsseln und Standardtexten.
HOG.core.createChannelReminder = function (storage, platform, clock, random, scheduler) {
  return HOG.core.createScheduledChannelMessages({
    key: 'hog:channel-reminder-settings', lastKey: 'hog:channel-reminder-last',
    defaults: { enabled: false, intervalMinutes: 60, templates: ['📬 _Hall of Games:_ Mit {Newsletter} abonnierst du alle Neuigkeiten direkt als Nachricht.', '🕹️ _Hall of Games:_ Neue Spiele, Saisons und Aktionen? Mit {Newsletter} bleibst du auf dem Laufenden.', '🐞 _Hall of Games:_ Die App ist neu – Fehler kannst du über das Bug-Fenster oder mit {Bug} melden. Danke fürs Mithelfen!'] },
    title: 'Channel-Hinweise', inactive: 'Die Channel-Hinweise sind nicht aktiv.',
    disabled: 'Channel-Hinweise sind deaktiviert.', sent: 'Channel-Hinweis wurde öffentlich gesendet.'
  }, storage, platform, clock, random, scheduler);
};
