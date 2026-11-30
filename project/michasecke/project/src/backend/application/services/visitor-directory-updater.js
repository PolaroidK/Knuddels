App._updateVisitorDirectory = function(user, profile) {
  if (!this._isRunningInAllowedChannel()) return false;
  var directory = this._loadVisitorDirectory();
  directory[this._userId(user)] = {
    nick: this._userNick(user), firstVisit: profile.firstVisit, lastVisit: profile.lastVisit,
    visitCount: profile.visitCount, interactions: profile.interactions, regular: profile.visitCount >= 10,
    highlight: this._attendanceHighlightLabel(profile.visitCount)
  };
  if (!this._saveVisitorDirectory(directory)) throw new Error('visitor-directory: write rejected');
  return true;
};
