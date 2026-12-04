App._projectLivingView = function(options) {
  options = options || {};
  var today = options.today || { activities: [] };
  return {
    actions: options.actions || [], interactionTargets: options.interactionTargets || [],
    lastActivity: today.activities.length ? today.activities[0] : null,
    room: this._projectRoomScene({ room: options.room, hour: options.hour, now: options.now })
  };
};
