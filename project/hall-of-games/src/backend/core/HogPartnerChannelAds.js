// Eigene Partnerbereiche mit gemeinsamem Intervall und getrennt bearbeitbaren Texten.
HOG.core.createPartnerChannelAds = function (storage, platform, clock, random, scheduler) {
  var messages = HOG.core.createScheduledChannelMessages({
    key: 'hog:partner-channel-ads-settings', lastKey: 'hog:partner-channel-ads-last',
    defaults: { enabled: false, intervalMinutes: 60, channels: [
      { name: 'MischWerk', enabled: true, templates: [
        "Lust auf deinen nächsten Lieblingssong? 🎶 Entdecke {Channel}: Gute Musik – immer neu, immer anders, immer MischWerk-Radio. Komm rein, dreh auf und lass dich vom nächsten Ohrwurm überraschen!",
        "Die nächste Runde läuft – fehlt nur noch die passende Musik! Bei {Channel} findest du den Soundtrack zum Zocken 🎮🎧 Zwischen Sieg und Revanche: immer neu, immer anders, immer MischWerk-Radio!",
        "Kopf aus, Musik an 🎧 Manchmal braucht ein guter Abend nicht mehr. Schau in {Channel} vorbei und gönn deinen Ohren Abwechslung: immer neu, immer anders, immer MischWerk-Radio. Welcher Song bringt dich heute zum Mitwippen? 🎶"
      ] },
      { name: 'OnlyMen', enabled: true, templates: [
        "Du weißt, was du willst? 😏 Dann entdecke {Channel} – den Channel für Männer, die wissen, was sie von Männern wollen! Neue Kontakte, gute Gespräche und vielleicht genau der Mann, mit dem die Chemie stimmt.",
        "Ein guter Abend beginnt manchmal mit einem einfachen „Hey“. In {Channel} treffen Männer auf Männer – zum Quatschen, Kennenlernen und Flirten 😉 Komm vorbei und schau, mit wem aus einem „Hey“ ein längeres Gespräch wird!",
        "Wer bringt dich heute zum Lächeln – und vielleicht ein bisschen aus dem Konzept? 😏 Finde es in {Channel} heraus! Für Männer, die wissen, was sie von Männern wollen. Dein nächster interessanter Kontakt könnte nur ein „Hallo“ entfernt sein."
      ] },
      { name: '', enabled: false, templates: [] }
    ] },
    content: HOG.core.partnerChannelContent,
    validationError: 'Bitte wähle einen gültigen Zeitabstand und höchstens drei unterschiedliche Channel mit je bis zu vier Texten (12–260 Zeichen). Für aktive Werbung wird mindestens ein Channelname mit Werbetext benötigt.',
    title: 'Partnerchannel-Werbung', inactive: 'Die Partnerchannel-Werbung ist nicht aktiv.',
    disabled: 'Partnerchannel-Werbung ist deaktiviert.', sent: 'Partnerchannel-Werbung wurde öffentlich gesendet.'
  }, storage, platform, clock, random, scheduler);
  function saveChannel(index, channel) {
    var next = messages.settings(), result, enabled;
    if (typeof index !== 'number' || index % 1 !== 0 || index < 0 || index > 2) { return { error: 'Bitte wähle einen der drei Partnerbereiche.' }; }
    while (next.channels.length <= index) { next.channels.push({ name: '', templates: [] }); }
    if (channel && Array.isArray(channel.templates)) { enabled = typeof channel.enabled === 'boolean' ? channel.enabled : next.channels[index].enabled !== false; channel = { name: channel.name, enabled: enabled, templates: channel.templates.map(function (text) { return HOG.core.partnerChannelContent.bind(text, next.channels[index].name); }) }; }
    next.channels[index] = channel; result = messages.save(next);
    if (!result.error) { result.message = 'Partnerchannel ' + (index + 1) + ' gespeichert.'; }
    return result;
  }
  function saveSettings(value) {
    var next = messages.settings();
    next.enabled = value && value.enabled; next.intervalMinutes = value && value.intervalMinutes;
    return messages.save(next);
  }
  messages.saveSettings = saveSettings; messages.saveChannel = saveChannel; return messages;
};
