App._projectAdminView = function(model) {
  model = model || {};
  var settings = model.settings || {}, features = {}, key;
  for (key in (settings.features || {})) if (Object.prototype.hasOwnProperty.call(settings.features, key)) features[key] = settings.features[key];
  return {
    settings: {
      greeting: settings.greeting,
      dailyMessage: settings.dailyMessage,
      dailyMood: settings.dailyMood,
      dailyTask: settings.dailyTask,
      dailyEvent: settings.dailyEvent,
      customHints: settings.customHints,
      autoUpdateEnabled: !!settings.autoUpdateEnabled,
      autoUpdateIntervalMinutes: Math.max(5, Math.min(1440, parseInt(settings.autoUpdateIntervalMinutes, 10) || 10)),
      features: features
    },
    autoUpdate: model.autoUpdate || {},
    stats: model.stats || {}
  };
};
