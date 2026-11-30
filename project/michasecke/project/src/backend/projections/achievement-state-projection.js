App._buildAchievementState = function(catalog, unlocked, profile) {
  var result = [];
  for (var i = 0; i < catalog.length; i++) {
    var source = catalog[i], item = { id: source.id, icon: source.icon, title: source.title, description: source.description };
    item.unlockedAt = unlocked && unlocked[item.id] ? unlocked[item.id] : 0;
    item.progress = this._achievementProgress(profile, item.id); result.push(item);
  }
  return result;
};
