App._openAdminPopup = function(user) {
  var prepared = this._prepareAdminPopup(user);
  return prepared ? { popup: prepared } : null;
};
