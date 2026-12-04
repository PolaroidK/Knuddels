App._normalizeChannelName = function(channelName) {
  if (channelName === null || channelName === undefined) return '';
  var normalized = String(channelName).replace(/^\s+|\s+$/g, '').toLowerCase();
  return normalized.charAt(0) === '/' ? normalized.substring(1) : normalized;
};

App._isAllowedChannelName = function(channelName, allowedNames) {
  var actual = this._normalizeChannelName(channelName);
  if (!actual || Object.prototype.toString.call(allowedNames) !== '[object Array]') return false;
  for (var i = 0; i < allowedNames.length; i++) if (actual === this._normalizeChannelName(allowedNames[i])) return true;
  return false;
};
