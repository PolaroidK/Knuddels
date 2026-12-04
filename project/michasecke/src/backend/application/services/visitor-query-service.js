App._getVisitorList = function() {
  var directory = this._loadVisitorDirectory(), visitors = [];
  for (var id in directory) if (Object.prototype.hasOwnProperty.call(directory, id)) visitors.push(directory[id]);
  visitors.sort(function(a, b) { return (b.lastVisit || 0) - (a.lastVisit || 0); });
  for (var i = 0; i < visitors.length; i++) visitors[i].highlight = this._attendanceHighlightLabel(visitors[i].visitCount);
  return visitors.slice(0, 30);
};
