App._evolveLivingRoom = function(options) {
  options = options || {};
  var state = this._transitionRoomState({
    state: this._loadRoomState(), actionId: options.actionId, userId: options.userId,
    nick: options.nick, now: options.now, day: options.day
  });
  this._saveRoomState(state);
  var existing = this._loadPolaroidMoments(), unlocked = [];
  var eligible = this._eligiblePolaroidMoments({ state: state, actionId: options.actionId, nick: options.nick, now: options.now, hour: options.hour });
  for (var i = 0; i < eligible.length; i++) {
    var duplicate = existing.some(function(record) { return record.type === eligible[i].type && record.day === options.day; });
    if (!duplicate) {
      var record = { id: this._newId('moment'), type: eligible[i].type, day: options.day, createdAt: options.now, nicks: eligible[i].nicks };
      existing.unshift(record); unlocked.push(record);
    }
  }
  if (unlocked.length) this._savePolaroidMoments(existing);
  return { room: state, unlocked: unlocked };
};
