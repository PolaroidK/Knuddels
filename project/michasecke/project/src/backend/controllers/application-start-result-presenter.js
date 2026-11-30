App._presentApplicationStart = function(result) {
  if (!result || result.blocked) return false;
  this._setupAttendanceProfileHighlight();
  this._startProfileAttendanceMonitor();
  this._startAutoUpdateMonitor();
  var panels = result.panels || [];
  for (var i = 0; i < panels.length; i++) this._showUserPanel(panels[i].user, panels[i].panel);
  return true;
};
