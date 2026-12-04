App._loadMichaseckeSettings = function() {
  var defaults = typeof config === 'undefined' ? {} : config;
  return this._resolveMichaseckeSettings(defaults, this._loadStoredSettings(), this._getAllowedChannelNames());
};
