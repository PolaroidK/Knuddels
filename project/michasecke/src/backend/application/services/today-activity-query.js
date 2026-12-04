App._getTodayActivities = function(day) {
  var stored = this._loadActivities(), result = [];
  for (var i = 0; i < stored.length && result.length < 8; i++) {
    var createdAt = Math.max(0, Number(stored[i] && stored[i].createdAt) || 0);
    if (createdAt && this._dateKey(new Date(createdAt)) === day) result.push(stored[i]);
  }
  return result;
};
