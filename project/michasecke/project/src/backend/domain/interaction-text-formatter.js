App._formatInteractionText = function(options) {
  options = options || {};
  return String(options.template || '').replace(/\{nick\}/g, options.actorLabel || '').replace(/\{target\}/g, options.targetLabel || '');
};
