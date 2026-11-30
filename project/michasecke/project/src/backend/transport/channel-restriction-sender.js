App.channelRestrictionMessage = 'Diese App ist ausschließlich für den Channel michasecke vorgesehen.';

App._sendChannelRestrictionNotice = function(user) {
  if (!user || !user.sendPrivateMessage) return false;
  user.sendPrivateMessage(this.channelRestrictionMessage);
  return true;
};
