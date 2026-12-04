App._saveMichaseckeSettings = function(user, data) {
  if (!this._isMichaseckeAdmin(user)) return { errorScope: 'admin', message: 'Nur Micha oder ein berechtigter AppManager darf diese Einstellungen ändern.' };
  data = data || {};
  var next = {}, storedKey;
  for (storedKey in this.settings) if (Object.prototype.hasOwnProperty.call(this.settings, storedKey)) next[storedKey] = this.settings[storedKey];
  next.greeting = this._cleanText(data.greeting, 220) || next.greeting;
  next.dailyMessage = this._cleanText(data.dailyMessage, 240);
  next.dailyMood = this._cleanText(data.dailyMood, 80);
  next.dailyTask = this._cleanText(data.dailyTask, 180);
  next.dailyEvent = this._cleanText(data.dailyEvent, 160);
  if (Object.prototype.toString.call(data.customHints) === '[object Array]') {
    next.customHints = [];
    for (var i = 0; i < data.customHints.length && next.customHints.length < 12; i++) {
      var hint = this._cleanText(data.customHints[i], 160);
      if (hint) next.customHints.push(hint);
    }
  }
  next.features = {
    interactions: !!(data.features && data.features.interactions),
    guestbook: !!(data.features && data.features.guestbook),
    channelMessages: !!(data.features && data.features.channelMessages)
  };
  if (typeof data.autoUpdateEnabled === 'boolean') next.autoUpdateEnabled = data.autoUpdateEnabled;
  var interval = parseInt(data.autoUpdateIntervalMinutes, 10);
  if (!isNaN(interval)) next.autoUpdateIntervalMinutes = Math.max(5, Math.min(1440, interval));
  next.brandName = 'Michasecke'; next.channelName = 'michasecke'; next.allowedChannelNames = this._getAllowedChannelNames();
  next.developerName = 'Polaroid'; next.hostNick = 'Michaderbeste';
  try {
    if (!this._saveStoredSettings(next)) return { errorScope: 'admin', message: 'Die Einstellungen konnten nicht gespeichert werden. Bitte versuche es erneut.' };
  } catch (error) {
    return { errorScope: 'admin', message: 'Die Einstellungen konnten nicht gespeichert werden. Bitte versuche es erneut.' };
  }
  this.settings = next;
  return { restartAutoUpdate: true, shell: { message: 'Die Michasecke-Einstellungen wurden gespeichert.' }, views: ['admin'] };
};
