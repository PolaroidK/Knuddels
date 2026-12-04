App._getAllowedChannelNames = function() {
  var names = typeof config !== 'undefined' ? config.allowedChannelNames : null;
  return Object.prototype.toString.call(names) === '[object Array]' ? names.slice(0) : [];
};

App._isRunningInAllowedChannel = function() {
  return this._isAllowedChannelName(this._getRunningChannelName(), this._getAllowedChannelNames());
};

App._getChannelAccessStatus = function() {
  return {
    actualChannelName: this._getRunningChannelName(), allowedChannelNames: this._getAllowedChannelNames(),
    allowed: this._isRunningInAllowedChannel(), startupBlocked: !!this._channelStartupBlocked
  };
};
