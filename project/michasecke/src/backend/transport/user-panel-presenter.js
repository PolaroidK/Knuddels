App._showUserPanel = function(user, prepared) {
  if (!prepared) return false;
  if (this._payloadSize(prepared.pageData) > this.panelPayloadLimit) return false;
  var headerbar = this.headerbarConfiguration;
  if (!headerbar || headerbar.height % 1 !== 0 || headerbar.height < headerbar.minimumHeight || headerbar.height > headerbar.maximumHeight) return false;
  if (!AppContent.headerbarContent) {
    user.sendPrivateMessage('Dein Client unterstützt die Michasecke-Headerbar leider nicht.');
    return false;
  }
  var mode = typeof AppViewMode !== 'undefined' && AppViewMode.Headerbar ? AppViewMode.Headerbar : 'Headerbar';
  var current = user.getAppContentSession ? user.getAppContentSession(mode) : null;
  if (current && this._isOwnHeaderbarSession(current)) return true;
  var content = AppContent.headerbarContent(new HTMLFile(headerbar.assetPath, prepared.pageData), headerbar.height);
  if (content.setResponsive) content.setResponsive(true);
  if (user.canSendAppContent && user.canSendAppContent(content)) {
    user.sendAppContent(content);
    return true;
  }
  user.sendPrivateMessage('Die Michasecke-Headerbar kann auf deinem Client gerade nicht geöffnet werden.');
  return false;
};

App._isOwnHeaderbarSession = function(session) {
  var mode = typeof AppViewMode !== 'undefined' && AppViewMode.Headerbar ? AppViewMode.Headerbar : 'Headerbar';
  if (!session || !session.getAppContent || session.getAppViewMode() !== mode) return false;
  var content = session.getAppContent(), file = content && content.getHTMLFile && content.getHTMLFile();
  return !!(file && file.getAssetPath && file.getAssetPath() === this.headerbarConfiguration.assetPath);
};
