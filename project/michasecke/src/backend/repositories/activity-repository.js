App._loadActivities = function() {
  var activities = this._getAppObject(this.persistenceKeys.activities, []);
  return Object.prototype.toString.call(activities) === '[object Array]' ? activities : [];
};

App._saveActivities = function(activities) {
  return this._setAppObject(this.persistenceKeys.activities, activities.slice(0, 30));
};
