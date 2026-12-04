App._removeVisitorFromDeletedAccount = function(userId) {
  try {
    return this._removeDeletedVisitor(userId);
  } catch (error) { return false; }
};
