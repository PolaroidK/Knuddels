// Verwaltet ausschließlich die globale OnlyMen-Headerbar je Nutzer.
OM.ui.createHeaderbar = function(profile, eligibility) {
    var contentByUserId = {};
    function isHeaderbarSession(session) {
        var appContent, htmlFile;
        if (!session || typeof session.getAppContent !== 'function' || typeof session.getAppViewMode !== 'function' || session.getAppViewMode() !== AppViewMode.Headerbar) { return false; }
        appContent = session.getAppContent();
        htmlFile = appContent && typeof appContent.getHTMLFile === 'function' ? appContent.getHTMLFile() : null;
        return !!(htmlFile && typeof htmlFile.getAssetPath === 'function' && htmlFile.getAssetPath() === OM.core.assetPath('only-men-header.html'));
    }
    function isCurrentHeaderbarSession(user, session) {
        var current, currentContent, requestContent, currentOpened, requestOpened;
        if (!isHeaderbarSession(session) || typeof user.getAppContentSession !== 'function') { return false; }
        current = user.getAppContentSession(AppViewMode.Headerbar);
        if (!isHeaderbarSession(current)) { return false; }
        if (current === session) { return true; }
        currentContent = current.getAppContent();
        requestContent = session.getAppContent();
        if (currentContent !== requestContent || typeof current.getOpenTimestamp !== 'function' || typeof session.getOpenTimestamp !== 'function') { return false; }
        currentOpened = current.getOpenTimestamp();
        requestOpened = session.getOpenTimestamp();
        return !!(currentOpened && requestOpened && typeof currentOpened.getTime === 'function' && typeof requestOpened.getTime === 'function' && currentOpened.getTime() === requestOpened.getTime());
    }
    function configure(content) {
        var loading = content.getLoadConfiguration();
        content.setResponsive(true);
        loading.setBackgroundColor(Color.fromHexString('#111719'));
        loading.setForegroundColor(Color.fromHexString('#f7f1ef'));
        loading.setText('');
    }
    function show(user) {
        var userId = user.getUserId(), previous, content;
        if (!eligibility.isAllowed(user) || !user.canShowAppViewMode(AppViewMode.Headerbar)) { return; }
        content = AppContent.headerbarContent(OM.core.htmlFile('only-men-header.html', { profile: profile.get(user) }), 160);
        configure(content);
        previous = contentByUserId[userId];
        content.addCloseListener(function(closedUser, closedContent) {
            if (contentByUserId[closedUser.getUserId()] === closedContent) { delete contentByUserId[closedUser.getUserId()]; }
        });
        if (previous) { previous.replaceWithAppContent(content); } else { user.sendAppContent(content); }
        contentByUserId[userId] = content;
    }
    return {
        keepAlive: function(user, session, data) {
            var requestId = data && data.requestId, present = false;
            if (typeof requestId !== 'string' || requestId.length > 40 || !/^onlymen-header-[0-9]{1,12}$/.test(requestId)) { return false; }
            try {
                present = !!(user.isOnlineInChannel() && isCurrentHeaderbarSession(user, session));
                if (session && typeof session.sendEvent === 'function') { session.sendEvent('onlymen:channel:presence', { requestId: requestId, present: present }); }
                return present;
            } catch (error) { return false; }
        },
        forget: function(user) { delete contentByUserId[user.getUserId()]; },
        forgetById: function(userId) { delete contentByUserId[userId]; },
        show: show,
        showForOnlineUsers: function() {
            var users = KnuddelsServer.getChannel().getOnlineUsers(UserType.Human), i;
            for (i = 0; i < users.length; i++) { show(users[i]); }
        }
    };
};
