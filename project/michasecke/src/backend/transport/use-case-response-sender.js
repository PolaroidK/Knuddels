App.clientErrorEvents = { action: 'actionError', moment: 'polaroidError', today: 'todayError', task: 'taskError', guestbook: 'guestbookError', admin: 'adminError' };

App._sendUseCaseResponse = function(session, result) {
  var sendEvent = this._sendSessionEvent, errors = this.clientErrorEvents;
  function send(item) {
    if (Object.prototype.toString.call(item) === '[object Array]') {
      for (var index = 0; index < item.length; index++) send(item[index]);
      return true;
    }
    if (!item) return false;
    if (item.errorScope) return sendEvent(session, errors[item.errorScope] || 'actionError', { message: item.message });
    return sendEvent(session, item.eventType, item.payload || {});
  }
  return send(result);
};
