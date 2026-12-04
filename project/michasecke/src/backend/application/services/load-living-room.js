App._loadLivingRoomView = function(user) {
  var now = new Date();
  return { eventType: 'livingView', payload: this._projectLivingView({
    actions: this.livingRoomActions, interactionTargets: this._getOnlineInteractionTargets(user),
    today: this._getTodayState(user), room: this._loadRoomState(), hour: now.getHours(), now: now.getTime()
  }) };
};
