App._showAdminPopup = function(user, result) {
  var prepared = result && result.popup;
  if (!prepared || !prepared.pageData || !AppContent.popupContent) return false;
  var popup = this.adminPopupConfiguration;
  if (!popup || popup.width < 50 || popup.width > 1000 || popup.height < 50 || popup.height > 1000) return false;
  if (user.canShowAppViewMode && !user.canShowAppViewMode(AppViewMode.Popup)) return false;
  var content = AppContent.popupContent(new HTMLFile(popup.assetPath, prepared.pageData), popup.width, popup.height);
  if (content.setResponsive) content.setResponsive(true);
  if (!user.canSendAppContent || !user.canSendAppContent(content)) return false;
  var session = user.sendAppContent(content);
  if (!session) return false;
  return true;
};
