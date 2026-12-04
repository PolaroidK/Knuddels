App._projectPolaroidMoment = function(record, catalog) {
  record = record || {}; catalog = catalog || {};
  var definition = catalog[record.type] || { icon: 'nav-moments', chatIcon: '📸', title: 'Unbekannter Moment', description: '', accent: 'amber' };
  return {
    id: record.id || '', type: record.type || '', icon: definition.icon, chatIcon: definition.chatIcon, title: definition.title,
    description: definition.description, accent: definition.accent, createdAt: Number(record.createdAt) || 0,
    nicks: Object.prototype.toString.call(record.nicks) === '[object Array]' ? record.nicks.slice(0, 7) : []
  };
};
