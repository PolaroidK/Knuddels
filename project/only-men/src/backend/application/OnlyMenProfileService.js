// Validiert und speichert das sichtbare Profil; die UI erhält nur eine Projektion.
OM.service.createProfileService = function(profiles, presence, wordFilter, interactions) {
    function displayName(user, alias) {
        return user.getNick() + (alias ? ' (' + alias + ')' : '');
    }
    function selectedTags(rawTags) {
        var result = [], i;
        if (Object.prototype.toString.call(rawTags) !== '[object Array]') { return result; }
        for (i = 0; i < rawTags.length && result.length < 3; i++) {
            if (OM.config.tags.indexOf(rawTags[i]) >= 0 && result.indexOf(rawTags[i]) < 0) { result.push(rawTags[i]); }
        }
        return result;
    }
    function selectedCustomTags(value) {
        var parts = Object.prototype.toString.call(value) === '[object Array]' ? value : (typeof value === 'string' ? value.split(',') : []), result = [], i, tag;
        for (i = 0; i < parts.length && result.length < 3; i++) {
            tag = OM.util.clean(parts[i], 20);
            if (tag && result.indexOf(tag) < 0) { result.push(tag); }
        }
        return result;
    }
    function selectedAgeRange(rawMin, rawMax) {
        var min = parseInt(rawMin, 10), max = parseInt(rawMax, 10);
        if (isNaN(min) || min < 18) { min = 18; }
        if (isNaN(max) || max > 99) { max = 99; }
        if (min > 99) { min = 99; }
        if (max < min) { max = min; }
        return { min: min, max: max };
    }
    function storedProfile(user) {
        var stored = profiles.load(user);
        return stored && typeof stored === 'object' ? stored : {};
    }
    function accepted(stored) { return stored.hasAcceptedPrivacy === true && stored.privacyNoticeVersion === OM.config.privacyNoticeVersion; }
    function projection(user) {
        var stored = storedProfile(user), ages = selectedAgeRange(stored.ageMin, stored.ageMax), customTags = selectedCustomTags(stored.customTags), result = {
            nickname: user.getNick(),
            alias: OM.util.clean(stored.alias, 24),
            about: OM.util.clean(stored.about, 240),
            vibe: OM.config.vibes.indexOf(stored.vibe) >= 0 ? stored.vibe : 'Egal',
            relationshipStatus: OM.config.relationshipStatuses.indexOf(stored.relationshipStatus) >= 0 ? stored.relationshipStatus : 'Keine Angabe',
            style: OM.config.styles.indexOf(stored.style) >= 0 ? stored.style : OM.config.styles[0],
            status: OM.config.statuses.indexOf(stored.status) >= 0 ? stored.status : 'Nur schauen',
            tags: selectedTags(stored.tags).concat(customTags), customTags: customTags,
            ageMin: ages.min, ageMax: ages.max, showPhoto: stored.showPhoto === true,
            allowMoments: stored.allowMoments !== false, hasAcceptedPrivacy: accepted(stored)
        };
        result.displayName = displayName(user, result.alias);
        result.photoUrl = OM.util.photoUrl(user, result);
        return result;
    }
    return {
        get: projection,
        save: function(user, data) {
            var existing = storedProfile(user), profile = {
                alias: OM.util.clean(data.alias, 24),
                about: OM.util.clean(data.about, 240),
                vibe: OM.config.vibes.indexOf(data.vibe) >= 0 ? data.vibe : 'Egal',
                relationshipStatus: OM.config.relationshipStatuses.indexOf(data.relationshipStatus) >= 0 ? data.relationshipStatus : 'Keine Angabe',
                style: OM.config.styles.indexOf(data.style) >= 0 ? data.style : OM.config.styles[0],
                status: OM.config.statuses.indexOf(data.status) >= 0 ? data.status : 'Nur schauen',
                tags: selectedTags(data.tags), customTags: selectedCustomTags(data.customTags),
                ageMin: selectedAgeRange(data.ageMin, data.ageMax).min,
                ageMax: selectedAgeRange(data.ageMin, data.ageMax).max,
                showPhoto: data.showPhoto === true,
                allowMoments: data.allowMoments !== false, hasAcceptedPrivacy: existing.hasAcceptedPrivacy === true,
                privacyNoticeVersion: existing.privacyNoticeVersion, privacyAcceptedAt: existing.privacyAcceptedAt
            }, blocked = '';
            if (wordFilter && wordFilter.blockedWord) {
                blocked = wordFilter.blockedWord(profile.alias) || wordFilter.blockedWord(profile.about) || wordFilter.blockedWord(profile.customTags.join(' '));
            }
            if (blocked) {
                return { saved: false, profile: projection(user), message: 'Der Begriff „' + blocked + '“ ist in Kontaktanzeigen nicht erlaubt.' };
            }
            if (profile.status !== 'Nur schauen' && !accepted(profile)) {
                return { saved: false, profile: projection(user), message: 'Bitte bestätige die Datenschutzhinweise, bevor du eine öffentliche Anzeige veröffentlichst.' };
            }
            profiles.save(user, profile);
            profile = projection(user);
            presence.update(user, profile);
            return { saved: true, profile: profile, message: profile.status === 'Nur schauen' || !profile.hasAcceptedPrivacy ? 'Deine Anzeige ist nicht sichtbar.' : 'Deine Kontaktanzeige ist jetzt sichtbar.' };
        },
        remove: function(user) {
            profiles.remove(user);
            if (interactions) { interactions.clear(user); }
            presence.remove(user);
            return { message: 'Dein OnlyMen-Profil und die zugehörigen App-Daten wurden gelöscht.' };
        },
        hasAcceptedPrivacy: function(user) { return accepted(storedProfile(user)); },
        acceptPrivacy: function(user) {
            var stored = storedProfile(user);
            stored.hasAcceptedPrivacy = true;
            stored.privacyAcceptedAt = new Date().getTime();
            stored.privacyNoticeVersion = OM.config.privacyNoticeVersion;
            profiles.save(user, stored);
            presence.update(user, projection(user));
            return projection(user);
        }
    };
};
