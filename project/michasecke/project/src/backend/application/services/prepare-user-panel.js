App._prepareUserPanel = function(user, view, presentation) {
  if (!this._isHumanUser(user)) return null;
  var selectedView = this._selectPanelView(view, this._isMichaseckeAdmin(user));
  this._panelViews = this._panelViews || {};
  this._panelViews[this._userId(user)] = selectedView;
  return { view: selectedView, pageData: this._projectPanelBootstrap(selectedView, this.settings.greeting, { presentation: presentation, channelTheme: this._getChannelTheme() }) };
};
