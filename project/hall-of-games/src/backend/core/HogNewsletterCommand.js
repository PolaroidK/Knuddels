// Öffnet die Themenauswahl statt ungefragt Newsletter-Themen zu abonnieren.
HOG.core.createNewsletterCommand = function (settings, tell, menu) {
  return function (user, params) {
    var disable = /^(aus|off|stop)$/i.test(String(params || '').replace(/^\s+|\s+$/g, ''));
    if (!disable) { menu.open(user, 'newsletter'); return; }
    settings.save(user, { newsletter: false, newsletterTopics: [] });
    tell(user, 'Du erhältst keine Hall-of-Games-Newsletter mehr. Mit /newsletter öffnest du die Themenauswahl.');
  };
};
