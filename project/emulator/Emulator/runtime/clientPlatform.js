const CLIENT_TYPES = new Set(['Applet', 'Browser', 'Android', 'IOS', 'Offline', 'Web', 'MobileWeb']);

function normalizeClientType(value) {
    // The Knuddels enum spells this IOS, while tools commonly send iOS.
    if (value === 'iOS') return 'IOS';
    return CLIENT_TYPES.has(value) ? value : 'Browser';
}

module.exports = { CLIENT_TYPES, normalizeClientType };
