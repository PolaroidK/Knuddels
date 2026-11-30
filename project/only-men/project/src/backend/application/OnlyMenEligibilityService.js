// Prüft zentral, ob ein Nutzer die OnlyMen-Funktionen verwenden darf.
OM.service.createEligibilityService = function() {
    function reason(user) {
        if (user.getAge() < 18 || !user.isAgeVerified()) { return 'Dieser Channel ist ausschließlich für altersverifizierte volljährige Nutzer (18+).'; }
        if (user.getGender() !== Gender.Male) { return 'Dieser Channel ist als Raum für Männer eingerichtet.'; }
        return '';
    }
    return {
        isAllowed: function(user) { return !reason(user); },
        reason: reason
    };
};
