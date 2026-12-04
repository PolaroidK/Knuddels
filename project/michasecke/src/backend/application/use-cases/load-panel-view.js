App._loadPanelView = function(user, view) {
  var selectedView = this._selectPanelView(view, this._isMichaseckeAdmin(user));
  this._panelViews = this._panelViews || {};
  this._panelViews[this._userId(user)] = selectedView;
  return this[this.panelViewLoaders[selectedView]](user);
};
