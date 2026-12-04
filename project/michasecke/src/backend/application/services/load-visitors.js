App._loadVisitorsView = function(user) {
  return { eventType: 'visitorsView', payload: this._projectVisitorsView(this._getVisitorList(), this._getVisitorCount()) };
};
