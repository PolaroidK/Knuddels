// Unabhängige Nachrichtenreihen prüfen fällige Ausgaben im Minutentakt, ohne Rückstau.
OM.core.createPublicMessageSchedule = function(load, save, canPublish, publish) {
    var active = false, timer = null;
    var scheduleTimer = typeof setTimeout === 'function' ? setTimeout : KnuddelsServer.setTimeout;
    var cancelTimer = typeof clearTimeout === 'function' ? clearTimeout : KnuddelsServer.clearTimeout;
    function cancel() { if (timer !== null) { cancelTimer(timer); timer = null; } }
    function arm(delay) { timer = scheduleTimer(tick, Math.max(1, Math.min(60000, delay))); }
    function plan(reset) {
        var config = load(), now = new Date().getTime(); cancel();
        if (!active || !config.enabled || !canPublish(config)) { return; }
        if (reset || !config.nextAt) { config.nextAt = now + config.intervalMinutes * 60000; save(config); }
        arm(config.nextAt > now ? config.nextAt - now : 60000);
    }
    function tick() {
        var config = load(), now = new Date().getTime(), due = config.nextAt; timer = null;
        if (!active || !config.enabled || !canPublish(config)) { return; }
        if (now >= due) {
            if (KnuddelsServer.getChannel().getOnlineUsers(UserType.Human).length > 0) {
                try {
                    config.nextAt = now + config.intervalMinutes * 60000; save(config);
                    publish(config); config.lastSentAt = now; config.lastError = ''; config.lastOutcome = 'Gesendet'; save(config);
                } catch (error) {
                    KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Öffentliche Botnachricht fehlgeschlagen: ' + error);
                    try { config.nextAt = due; config.lastError = 'Die letzte Nachricht konnte nicht gesendet werden; erneute Prüfung im Minutentakt.'; save(config); } catch (ignored) {}
                }
            } else { config.lastOutcome = 'Wartet auf Personen im Channel'; save(config); }
        }
        arm(config.nextAt > now ? config.nextAt - now : 60000);
    }
    return {
        start: function() { active = KnuddelsServer.getAppAccess().getOwnInstance().isRootInstance(); plan(false); },
        stop: function() { active = false; cancel(); },
        refresh: plan
    };
};
