App._loadTodayView = function(user) {
  return { eventType: 'todayView', payload: this._projectTodayView(this._getTodayState(user)) };
};
