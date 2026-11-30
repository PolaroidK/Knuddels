App._resolveMichaseckeSettings = function(defaults, stored, allowedNames) {
  function copy(value) { var result = {}, name; for (name in value) if (Object.prototype.hasOwnProperty.call(value, name)) result[name] = value[name]; return result; }
  var merged = copy(defaults || {}), key;
  for (key in stored) if (Object.prototype.hasOwnProperty.call(stored, key)) merged[key] = stored[key];
  merged.features = copy((defaults && defaults.features) || {});
  var features = stored.features || {};
  for (key in features) if (Object.prototype.hasOwnProperty.call(features, key)) merged.features[key] = !!features[key];
  merged.brandName = 'Michasecke'; merged.channelName = 'michasecke'; merged.allowedChannelNames = allowedNames;
  merged.developerName = 'Polaroid'; merged.hostNick = 'Michaderbeste';
  merged.interactionCooldownSeconds = Math.max(5, Math.min(10, Number(merged.interactionCooldownSeconds) || 10));
  merged.moodChangeCooldownSeconds = Math.max(5, Math.min(30, Number(merged.moodChangeCooldownSeconds) || 10));
  return merged;
};
