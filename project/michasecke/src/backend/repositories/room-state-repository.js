App._loadRoomState = function() {
  var fallback = { day: '', catMood: 'sleepy', catLocation: 'sofa', eventId: '', eventUntil: 0, recent: [], totals: {}, participants: {}, updatedAt: 0 };
  var state = this._getAppObject(this.persistenceKeys.roomState, fallback);
  return state && typeof state === 'object' ? state : fallback;
};

App._saveRoomState = function(state) {
  return this._setAppObject(this.persistenceKeys.roomState, state);
};
