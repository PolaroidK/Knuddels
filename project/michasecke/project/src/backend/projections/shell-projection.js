App._projectPanelShell = function(model) {
  model = model || {};
  var profile = model.profile || {}, settings = model.settings || {}, features = {}, key;
  for (key in (settings.features || {})) if (Object.prototype.hasOwnProperty.call(settings.features, key)) features[key] = settings.features[key];
  profile.attendanceHighlight = this._attendanceHighlightLabel(profile.visitCount);
  profile.attendanceProgress = this._attendanceProgress(profile.visitCount);
  profile.points = Math.max(0, Number(model.points) || 0);
  profile.attendanceMinutes = Math.max(0, Number(model.attendanceMinutes) || 0);
  profile.dailyTasksCompleted = Math.max(0, Number(profile.dailyTasksCompleted) || 0);
  var hints = settings.customHints || [];
  return {
    brandName: 'Michasecke',
    channelName: 'michasecke',
    developerName: 'Polaroid',
    hostName: settings.hostNick || 'Michaderbeste',
    greeting: settings.greeting,
    user: {
      nick: model.nick || '',
      userId: String(model.userId || ''),
      profile: profile,
      preferences: {}
    },
    isAdmin: !!model.isAdmin,
    features: features,
    hint: hints.length ? hints[Math.abs(this._dayNumber(new Date())) % hints.length] : ''
  };
};
