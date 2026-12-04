App._loadUnlockedAchievements = function(user) {
  var unlocked = this._getUserObject(user, this.persistenceKeys.achievements, {});
  return unlocked && typeof unlocked === 'object' ? unlocked : {};
};

App._saveUnlockedAchievements = function(user, unlocked) {
  return this._setUserObject(user, this.persistenceKeys.achievements, unlocked);
};
