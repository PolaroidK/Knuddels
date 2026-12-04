App.publicMessageIntervalMilliseconds = 510;
App.publicMessageQueueLimit = 30;
App.publicMessageQueue = App.publicMessageQueue || [];
App.publicMessageNextSendAt = 0;
App.publicMessageDrainTimer = null;
App.publicMessageQueueOverflowLogged = false;

function deliverPublicMessage(message) {
  var bot = KnuddelsServer.getDefaultBotUser();
  if (!bot || !bot.sendPublicMessage) return false;
  bot.sendPublicMessage(message);
  return true;
}

function schedulePublicMessageDrain(app) {
  if (app.publicMessageDrainTimer || !app.publicMessageQueue.length) return;
  var delay = Math.max(0, app.publicMessageNextSendAt - new Date().getTime());
  app.publicMessageDrainTimer = setTimeout(function() {
    app.publicMessageDrainTimer = null;
    if (!app.publicMessageQueue.length) {
      app.publicMessageQueueOverflowLogged = false;
      return;
    }
    var now = new Date().getTime(), message = app.publicMessageQueue.shift();
    deliverPublicMessage(message);
    app.publicMessageNextSendAt = now + app.publicMessageIntervalMilliseconds;
    if (app.publicMessageQueue.length) schedulePublicMessageDrain(app);
    else app.publicMessageQueueOverflowLogged = false;
  }, delay);
}

App._sendPublicMessage = function(message) {
  if (!this._isTextWithinLimit(message, this.chatMessageLimit) || !KnuddelsServer.getDefaultBotUser) return false;
  var now = new Date().getTime();
  if (!this.publicMessageQueue.length && now >= this.publicMessageNextSendAt) {
    if (!deliverPublicMessage(message)) return false;
    this.publicMessageNextSendAt = now + this.publicMessageIntervalMilliseconds;
    return true;
  }
  if (this.publicMessageQueue.length >= this.publicMessageQueueLimit) {
    if (!this.publicMessageQueueOverflowLogged && KnuddelsServer.getDefaultLogger) {
      KnuddelsServer.getDefaultLogger().warn('Michasecke: Warteschlange für öffentliche Nachrichten ist voll; weitere Nachrichten werden verworfen.');
    }
    this.publicMessageQueueOverflowLogged = true;
    return false;
  }
  this.publicMessageQueue.push(String(message));
  schedulePublicMessageDrain(this);
  return true;
};

App._stopPublicMessageDrain = function() {
  if (this.publicMessageDrainTimer) clearTimeout(this.publicMessageDrainTimer);
  this.publicMessageDrainTimer = null;
  this.publicMessageQueue = [];
  this.publicMessageNextSendAt = 0;
  this.publicMessageQueueOverflowLogged = false;
};
