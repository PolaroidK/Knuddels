App._projectAutoUpdateStatus = function(stored, settings, version) {
  stored = stored || {}; settings = settings || {};
  return {
    enabled: !!settings.autoUpdateEnabled,
    intervalMinutes: Math.max(5, Math.min(1440, parseInt(settings.autoUpdateIntervalMinutes, 10) || 10)),
    version: version || '', state: this._cleanText(stored.state, 30) || 'waiting',
    message: this._cleanText(stored.message, 240) || 'Noch keine Updateprüfung durchgeführt.',
    lastCheckedAt: Math.max(0, Number(stored.lastCheckedAt) || 0),
    changedFileCount: Math.max(0, Number(stored.changedFileCount) || (stored.changedFiles && stored.changedFiles.length) || 0),
    scheduledInSeconds: Math.max(0, Number(stored.scheduledInSeconds) || 0)
  };
};
