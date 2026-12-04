App._prepareAdminPopup = function(user) {
  if (!this._isHumanUser(user) || !this._isMichaseckeAdmin(user)) return null;
  this._panelViews = this._panelViews || {};
  this._panelViews[this._userId(user)] = 'admin';
  return { view: 'admin', pageData: this._projectPanelBootstrap('admin', this.settings.greeting, { presentation: 'popup', channelTheme: this._getChannelTheme() }) };
};
