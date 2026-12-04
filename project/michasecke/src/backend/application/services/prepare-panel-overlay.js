App._preparePanelOverlay = function(user, view) {
  if (!this._isHumanUser(user)) return null;
  var selected = this._selectPanelView(view, this._isMichaseckeAdmin(user));
  this._panelViews = this._panelViews || {};
  this._panelViews[this._userId(user)] = selected;
  return { view: selected, pageData: this._projectPanelBootstrap(selected, this.settings.greeting, { presentation: 'overlay', channelTheme: this._getChannelTheme() }) };
};
