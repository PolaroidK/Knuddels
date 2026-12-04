// Gemeinsamer Namensraum und technische Konstanten der OnlyMen-App.
var OnlyMenReleaseProbe = null;
var OM = {
    version: '1.0',
    buildNumber: 1,
    assetRevision: typeof OM_ASSET_REVISION === 'string' ? OM_ASSET_REVISION : 'development',
    config: {
        profileKey: 'onlyMenProfileV2', presenceKey: 'onlyMenPresenceV2', reportsKey: 'onlyMenReportsV2', blockedWordsKey: 'onlyMenBlockedWordsV1',
        reportCooldownKey: 'onlyMenReportCooldownV2', interestKey: 'onlyMenInterestV2', momentPairCooldownKey: 'onlyMenMomentCooldownByTargetV1', momentHistoryKey: 'onlyMenMomentHistoryV1',
        reportLifetimeMs: 30 * 24 * 60 * 60 * 1000,
        reportCooldownMs: 5 * 60 * 1000, interestCooldownMs: 12 * 60 * 60 * 1000, momentCooldownMs: 45 * 1000,
        activityRefreshMs: 15 * 60 * 1000, interestHourlyLimit: 10, momentHourlyLimit: 10, hourlyLimitMs: 60 * 60 * 1000,
        privacyNoticeVersion: '2026-10-16',
        momentImageWidth: 160,
        statuses: ['Nur schauen', 'Lust auf Nachrichten', 'Offen für Flirt', 'Heute spontan', 'Date erwünscht'],
        styles: ['Flirt & Knistern', 'Heiße Chats', 'Spontanes Date', 'Nähe & Zweisamkeit', 'Diskrete Begegnung'],
        vibes: ['Top', 'Bottom', 'Vers', 'Egal'],
        relationshipStatuses: ['Single', 'Offen', 'Vergeben', 'Keine Angabe'],
        tags: ['Bär', 'Twink', 'Daddy', 'Jock', 'Leather', 'Sauna', 'Party', 'Kuscheln']
    },
    core: {}, repository: {}, service: {}, ui: {}, util: {}
};

OM.util.clean = function(value, length) {
    if (typeof value !== 'string') { return ''; }
    return value.replace(/[<>°]/g, '').replace(/^\s+|\s+$/g, '').substring(0, length);
};

OM.util.mayManageApp = function(user) { return user.isChannelOwner() || user.isAppManager(); };

OM.util.photoUrl = function(user, profile) {
    return profile.showPhoto === true && user.hasProfilePhoto() ? user.getProfilePhoto(160, 160) : '';
};

OM.core.assetPath = function(path) {
    return String(path).replace(/\.html$/, '.' + OM.assetRevision + '.html');
};

OM.core.htmlFile = function(path, pageData) {
    return new HTMLFile(OM.core.assetPath(path), pageData || {});
};
