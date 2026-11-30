App._completeDailyTask = function(user) {
  if (!this._isHumanUser(user)) return null;
  var day = this._dateKey(new Date()), profile = this._getProfile(user);
  if (profile.dailyTaskCompletedDay === day) return { errorScope: 'task', message: 'Du hast die heutige Tagesaufgabe bereits abgeschlossen.' };
  profile.dailyTaskCompletedDay = day;
  profile.dailyTasksCompleted = Math.max(0, Number(profile.dailyTasksCompleted) || 0) + 1;
  this._saveProfile(user, profile); this._awardProfilePoints(user, 10);
  this._recordActivity(user, 'dailyTask', this._plainUserLabel(user) + ' hat die heutige Tagesaufgabe abgeschlossen.');
  return { refreshPanels: true, shell: { message: 'Tagesaufgabe abgeschlossen – dafür gibt es 10 Michasecke-Punkte.', statusTarget: 'taskStatus' }, views: ['today'] };
};
