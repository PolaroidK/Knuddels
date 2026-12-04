// Teilt das öffentliche Nachrichtenlimit zwischen Momenten, Hinweisen, Werbung und Begrüßungen.
OM.core.reservePublicMessage = function(now) {
    var persistence = KnuddelsServer.getPersistence(), key = 'onlyMenPublicMomentWindowV1', values = persistence.getObject(key, []);
    if (Object.prototype.toString.call(values) !== '[object Array]') { values = []; }
    values = values.filter(function(time) { return Number(time) > now - 15000; });
    if (values.length >= 30) { return false; }
    values.push(now); persistence.setObject(key, values); return true;
};
