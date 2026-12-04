App._pickTextTemplate = function(templates) {
  if (Object.prototype.toString.call(templates) !== '[object Array]' || !templates.length) return '';
  return String(templates[Math.floor(Math.random() * templates.length)] || '');
};
