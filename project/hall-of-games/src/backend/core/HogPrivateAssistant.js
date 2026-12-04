// Bindet die fachlich getrennte Erkennung und Antwortpflege an private Nachrichten.
HOG.core.createPrivateAssistant = function () {
  var intents = HOG.core.createPrivateAssistantIntent(), answers = HOG.core.createPrivateAssistantAnswers();
  function managementAllowed(privateMessage) { var user = privateMessage && privateMessage.getAuthor ? privateMessage.getAuthor() : null; return !!(user && ((user.isChannelModerator && user.isChannelModerator()) || (user.isAppManager && user.isAppManager()))); }
  return {
    reply: function (privateMessage) { var intent = intents.detect(privateMessage && privateMessage.getText ? privateMessage.getText() : ''), response = answers.answer(intent, managementAllowed(privateMessage)); if (response && privateMessage && privateMessage.sendReply) { privateMessage.sendReply(response); } return !!response; }
  };
};
