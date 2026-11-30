App._startApplication = function() {
  this.settings = this._loadMichaseckeSettings();
  if (!this._isRunningInAllowedChannel()) {
    this._channelStartupBlocked = true;
    return { blocked: true, channelName: this._getRunningChannelName() };
  }
  var users = this._getOnlineHumanUsers(), panels = [];
  this._panelViews = this._panelViews || {};
  for (var i = 0; i < users.length; i++) {
    this._startProfileAttendance(users[i], { resetSession: true });
    this._panelViews[this._userId(users[i])] = 'living';
    panels.push({ user: users[i], panel: { view: 'living', pageData: this._projectPanelBootstrap('living', this.settings.greeting, { channelTheme: this._getChannelTheme() }) } });
  }
  return { blocked: false, panels: panels };
};
