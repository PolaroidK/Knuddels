// Plant die Bereinigung zur nächsten Ablaufzeit und beendet Timer beim Shutdown.
OM.core.createReportRetention = function(reports) {
    var timer = null, active = false;
    var scheduleTimer = typeof setTimeout === 'function' ? setTimeout : KnuddelsServer.setTimeout;
    var cancelTimer = typeof clearTimeout === 'function' ? clearTimeout : KnuddelsServer.clearTimeout;
    function cancel() { if (timer !== null) { cancelTimer(timer); timer = null; } }
    function schedule(entries) {
        var next = Infinity, now = new Date().getTime(), i;
        cancel();
        if (!active) { return; }
        for (i = 0; i < entries.length; i++) { next = Math.min(next, entries[i].createdAt + OM.config.reportLifetimeMs); }
        if (next === Infinity) { return; }
        timer = scheduleTimer(function() { timer = null; reports.current(); }, Math.min(24 * 60 * 60 * 1000, Math.max(1, next - now)));
    }
    reports.setChangeListener(schedule);
    return {
        start: function() { active = true; reports.current(); },
        stop: function() { active = false; cancel(); }
    };
};
