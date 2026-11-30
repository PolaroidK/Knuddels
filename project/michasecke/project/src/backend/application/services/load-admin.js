App._loadAdminView = function(user) {
  if (!this._isMichaseckeAdmin(user)) return { errorScope: 'admin', message: 'Dieser Bereich ist nur für berechtigte AppManager zugänglich.' };
  var activities = this._loadActivities();
  var model = {
    settings: this.settings,
    autoUpdate: this._getAutoUpdateStatus(),
    stats: {
      knownVisitors: this._getVisitorCount(),
      guestbookEntries: this._getGuestbook().length,
      activitiesStored: Object.prototype.toString.call(activities) === '[object Array]' ? activities.length : 0
    }
  };
  return { eventType: 'adminView', payload: this._projectAdminView(model) };
};
