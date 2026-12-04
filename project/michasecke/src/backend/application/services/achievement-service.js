App._checkAchievements = function(user, profile) {
  if (!this._isRunningInAllowedChannel()) return [];
  var unlocked = this._loadUnlockedAchievements(user), eligible = this._eligibleAchievements(profile), unlockedNow = [], now = new Date().getTime();
  for (var i = 0; i < eligible.length; i++) if (!unlocked[eligible[i]]) { unlocked[eligible[i]] = now; unlockedNow.push(eligible[i]); }
  if (unlockedNow.length) this._saveUnlockedAchievements(user, unlocked);
  return unlockedNow;
};
