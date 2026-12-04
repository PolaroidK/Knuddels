App._registerUserJoin = function(user) {
  this._recordVisit(user);
  this._startProfileAttendance(user);
  this._panelViews = this._panelViews || {};
  this._panelViews[this._userId(user)] = 'living';
  return { panel: { view: 'living', pageData: this._projectPanelBootstrap('living', this.settings.greeting, { channelTheme: this._getChannelTheme() }) }, refreshPanels: true };
};
