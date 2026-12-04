// Adapter zwischen dem fachlichen Moment-Ablauf und der sichtbaren Lounge-Benachrichtigung.
OM.core.createMomentPublisher = function(lounge) {
    return {
        reserve: OM.core.reservePublicMessage,
        publish: function(sender, target, moment) { lounge.showMoment(sender, target, moment); }
    };
};
