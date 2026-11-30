App._getVisitorCount = function() {
  var directory = this._loadVisitorDirectory();
  return directory && typeof directory === 'object' ? Object.keys(directory).length : 0;
};
