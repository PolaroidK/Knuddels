// Blendet ausschließlich öffentliche Nachrichten des Knuddels-Systemnutzers James aus.
HOG.core.createPublicMessageFilter = function () {
  var JAMES_NICK = 'James';
  function isFromJames(message) {
    var author;
    if (!message || !message.getAuthor) { return false; }
    try {
      author = message.getAuthor();
      return !!(author && author.getNick && String(author.getNick()) === JAMES_NICK);
    } catch (error) { return false; }
  }
  return {
    mayShow: function (message) { return !isFromJames(message); }
  };
};
