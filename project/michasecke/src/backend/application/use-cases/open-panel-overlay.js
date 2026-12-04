App._openPanelOverlay = function(user, view) {
  var prepared = this._preparePanelOverlay(user, view);
  return prepared ? { overlay: prepared } : null;
};
