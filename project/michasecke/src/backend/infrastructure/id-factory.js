App._newId = function(prefix) {
  this._idCounter = (this._idCounter || 0) + 1;
  return prefix + '-' + new Date().getTime() + '-' + this._idCounter;
};
