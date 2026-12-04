App._loadTodayState = function(day) {
  return this._getAppObject(this.persistenceKeys.today, { day: day, visitors: {}, moodVotes: {} });
};

App._saveTodayState = function(state) {
  return this._setAppObject(this.persistenceKeys.today, state);
};
