// Verwaltet die persönlichen Verwaltungsfenster und ihre gültigen Sessions.
OM.ui.createAdministrationPanel = function() {
    var contentByUserId = {};
    function show(user) {
        var content, loading, userId = user.getUserId(), previous;
        if (!OM.util.mayManageApp(user)) {
            user.sendPrivateMessage('Die Verwaltung ist nur für AppManager und Channelinhaber verfügbar.'); return;
        }
        if (!user.canShowAppViewMode(AppViewMode.Popup)) {
            user.sendPrivateMessage('Die Verwaltung kann auf diesem Gerät nicht angezeigt werden.'); return;
        }
        content = AppContent.popupContent(OM.core.htmlFile('only-men-administration.html', {
            version: OM.version, role: user.isAppManager() ? 'AppManager' : 'Channelinhaber'
        }), 850, 720);
        content.setResponsive(true); loading = content.getLoadConfiguration();
        loading.setBackgroundColor(Color.fromHexString('#1a1619'));
        loading.setForegroundColor(Color.fromHexString('#b8b4b2')); loading.setText('');
        previous = contentByUserId[userId];
        content.addCloseListener(function(closedUser, closedContent) {
            if (contentByUserId[closedUser.getUserId()] === closedContent) { delete contentByUserId[closedUser.getUserId()]; }
        });
        if (previous) { previous.replaceWithAppContent(content); } else { user.sendAppContent(content); }
        contentByUserId[userId] = content;
    }
    return {
        open: show,
        ownsSession: function(user, session) {
            return !!(session && contentByUserId[user.getUserId()] && session.getAppContent() === contentByUserId[user.getUserId()]);
        },
        forget: function(user) { delete contentByUserId[user.getUserId()]; },
        forgetById: function(userId) { delete contentByUserId[userId]; }
    };
};
