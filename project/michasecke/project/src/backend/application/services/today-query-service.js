App._getTodayState = function(user) {
  var moods = ['Kuschelig und kaffeebereit', 'Entspannt mit Aussicht auf gute Gespräche', 'Leicht albern, sehr gemütlich', 'Ruhig, warm und offen für Besuch'];
  var tasks = ['Begrüße heute jemanden, den du noch nicht kennst.', 'Gönn dir einen Kaffee und lass einen netten Satz da.', 'Mach es dir auf dem Sofa bequem und bring ein Thema mit.', 'Teile heute eine kleine Sache, die dich zum Lächeln gebracht hat.'];
  var index = Math.abs(this._dayNumber(new Date())) % moods.length, day = this._dateKey(new Date());
  var daily = this._loadTodayState(day);
  if (!daily || daily.day !== day) daily = { day: day, visitors: {}, moodVotes: {} };
  var moodCheckIn = this._getDailyMoodState(this._userId(user), daily);
  var profile = user ? this._getProfile(user) : {};
  return {
    visitorCount: Object.keys(daily.visitors || {}).length,
    mood: this.settings.dailyMood || moodCheckIn.leadingLabel || moods[index],
    moodCheckIn: moodCheckIn,
    task: this.settings.dailyTask || tasks[index],
    taskCompleted: profile.dailyTaskCompletedDay === day,
    event: this.settings.dailyEvent || '',
    hostMessage: this.settings.dailyMessage || '',
    activities: this._getTodayActivities(day)
  };
};
