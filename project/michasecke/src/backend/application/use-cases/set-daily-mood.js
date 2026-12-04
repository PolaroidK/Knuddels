App._setDailyMood = function(user, data) {
  if (!this._isHumanUser(user)) return null;
  var choiceId = this._cleanText(data && data.choice, 20), selectedChoice = null;
  for (var i = 0; i < this.dailyMoodChoices.length; i++) if (this.dailyMoodChoices[i].id === choiceId) selectedChoice = this.dailyMoodChoices[i];
  if (!selectedChoice) return { errorScope: 'today', message: 'Diese Stimmung steht gerade nicht zur Auswahl.' };
  var day = this._dateKey(new Date()), daily = this._loadTodayState(day);
  if (!daily || daily.day !== day) daily = { day: day, visitors: {}, moodVotes: {} };
  daily.visitors = daily.visitors && typeof daily.visitors === 'object' ? daily.visitors : {};
  daily.moodVotes = daily.moodVotes && typeof daily.moodVotes === 'object' ? daily.moodVotes : {};
  var userId = this._userId(user), previous = this._cleanText(daily.moodVotes[userId], 20), first = !previous, changed = previous !== choiceId;
  var now = new Date().getTime(), lastAt = this._loadUserNumber(user, this.persistenceKeys.lastMoodChangeAt);
  var cooldown = this.settings.moodChangeCooldownSeconds * 1000;
  if (changed && !first && lastAt && now - lastAt < cooldown) {
    var seconds = Math.max(1, Math.ceil((cooldown - (now - lastAt)) / 1000));
    return { errorScope: 'today', message: 'Du kannst deine Stimmung in ' + seconds + ' Sekunde' + (seconds === 1 ? '' : 'n') + ' wieder ändern.' };
  }
  daily.moodVotes[userId] = choiceId; this._saveTodayState(daily);
  if (changed) this._saveUserNumber(user, this.persistenceKeys.lastMoodChangeAt, now);
  if (first) this._awardProfilePoints(user, 5);
  return {
    publicMessage: changed ? '🌤️ ' + this._userLabel(user) + (first ? ' fühlt sich heute ' : ' fühlt sich jetzt ') + selectedChoice.label.toLowerCase() + '.' : '',
    refreshPanels: changed,
    shell: { message: first ? 'Deine Tagesstimmung ist eingetragen. Dafür gibt es 5 Michasecke-Punkte.' : changed ? 'Deine Tagesstimmung wurde geändert.' : 'Diese Tagesstimmung hattest du bereits ausgewählt.', statusTarget: 'moodStatus' },
    views: ['today']
  };
};
