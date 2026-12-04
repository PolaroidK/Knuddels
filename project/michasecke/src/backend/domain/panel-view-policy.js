App._selectPanelView = function(view, isAdmin) {
  var selected = this._cleanText(view, 20) || 'living';
  var allowed = { living: true, moments: true, today: true, visitors: true, guestbook: true, achievements: true, admin: !!isAdmin };
  return allowed[selected] ? selected : 'living';
};
