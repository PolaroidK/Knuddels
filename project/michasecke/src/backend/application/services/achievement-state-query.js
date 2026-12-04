App._achievementState = function(user) {
  return this._buildAchievementState(this.achievementCatalog, this._loadUnlockedAchievements(user), this._getProfile(user));
};
