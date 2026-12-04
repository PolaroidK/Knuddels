App._getRunningChannelName = function() {
  try {
    if (KnuddelsServer.getAppAccess) {
      var ownInstance = KnuddelsServer.getAppAccess().getOwnInstance();
      if (ownInstance && ownInstance.getChannelName) return String(ownInstance.getChannelName() || '');
    }
    if (KnuddelsServer.getChannel) {
      var channel = KnuddelsServer.getChannel();
      if (channel && channel.getChannelName) return String(channel.getChannelName() || '');
    }
  } catch (error) { return ''; }
  return '';
};
