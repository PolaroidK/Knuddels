App._registerUserLeave = function(user) {
  this._finishProfileAttendance(user);
  return { refreshPanels: true };
};
