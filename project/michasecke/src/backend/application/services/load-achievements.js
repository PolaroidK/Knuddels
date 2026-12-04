App._loadAchievementsView = function(user) {
  return { eventType: 'achievementsView', payload: this._projectAchievementsView(this._achievementState(user)) };
};
