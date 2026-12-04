App._isGuestbookDeleteAllowed = function(options) {
  options = options || {};
  return !!(options.entry && (String(options.entry.userId) === String(options.actorUserId) || options.actorIsAdmin));
};
