const net = require('net');
const { jsonCopy } = require('./compatibilityPolicy');

class UserScenarios {
    constructor(runner) {
        this.runner = runner;
        const state = runner.virtualServices.state;
        state.profiles = state.profiles || {};
        state.channel = Object.assign({ topic: 'Emulator Channel', talkMode: 'Everyone', visible: true, videoChannel: false }, state.channel);
    }

    profile(user) {
        return Object.assign({ status: user._isBot ? 'SystemBot' : 'Stammi', age: user._age, gender: user._gender, regDate: '2020-01-01T00:00:00.000Z', readme: '', photo: '', teams: [],
            muted: false, colorMuted: false, locked: false, away: false, streaming: false, profileVerified: false,
            owner: false, eventModerator: false, coreUser: false, likingChannel: false, talkPermission: 'Default',
            ip: '127.0.0.1', onlineMinutes: 1000 }, this.runner.virtualServices.state.profiles[user.getUserId()]);
    }

    validate(changes) {
        if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new TypeError('Das Nutzerprofil muss ein Objekt sein.');
        const profile = jsonCopy(changes, 'Testprofil');
        const booleans = ['muted', 'colorMuted', 'locked', 'away', 'streaming', 'profileVerified', 'owner', 'eventModerator', 'coreUser', 'likingChannel', 'isChannelModerator', 'isAppManager'];
        const names = ['status', 'regDate', 'readme', 'photo', 'teams', 'talkPermission', 'ip', 'onlineMinutes', 'age', 'gender', ...booleans];
        if (Object.keys(profile).some(key => !names.includes(key))) throw new TypeError('Unbekannte Einstellung im Testprofil.');
        booleans.forEach(key => { if (key in profile && typeof profile[key] !== 'boolean') throw new TypeError(key + ' muss wahr oder falsch sein.'); });
        if (profile.status !== undefined && !['Newbie', 'Family', 'Stammi', 'HonoryMember', 'Admin', 'SystemBot', 'Sysadmin'].includes(profile.status)) throw new TypeError('Unbekannter Nutzerstatus.');
        if (profile.regDate !== undefined && (!Number.isFinite(Date.parse(profile.regDate)) || Date.parse(profile.regDate) > Date.now())) throw new TypeError('Registrierungsdatum ist ungültig.');
        if (profile.ip !== undefined && !net.isIP(profile.ip)) throw new TypeError('Die simulierte IP-Adresse ist ungültig.');
        if (profile.teams !== undefined && (!Array.isArray(profile.teams) || profile.teams.some(team => typeof team !== 'string'))) throw new TypeError('Teams müssen eine Liste von Namen sein.');
        ['readme', 'photo'].forEach(key => { if (profile[key] !== undefined && typeof profile[key] !== 'string') throw new TypeError(key + ' muss Text sein.'); });
        if (profile.photo && !/^(?:https?:\/\/|\/app\/)/.test(profile.photo)) throw new TypeError('Profilfoto benötigt eine HTTP(S)-Adresse oder einen /app/-Pfad.');
        if (profile.talkPermission !== undefined && !['NotInChannel', 'Default', 'TalkOnce', 'TalkPermanent', 'VIP', 'Moderator'].includes(profile.talkPermission)) throw new TypeError('Unbekanntes Rederecht.');
        if (profile.age !== undefined && (!Number.isInteger(profile.age) || profile.age < 0 || profile.age > 150)) throw new TypeError('Alter muss eine Ganzzahl zwischen 0 und 150 sein.');
        if (profile.gender !== undefined && !['Male', 'Female', 'Unknown', 'NonBinaryHe', 'NonBinaryShe'].includes(profile.gender)) throw new TypeError('Unbekanntes Geschlecht.');
        if (profile.onlineMinutes !== undefined && (!Number.isInteger(profile.onlineMinutes) || profile.onlineMinutes < 0)) throw new TypeError('Onlineminuten müssen eine nicht negative Ganzzahl sein.');
        return profile;
    }

    apply(user, changes) {
        const value = this.validate(changes);
        const state = this.runner.virtualServices.state;
        state.profiles[user.getUserId()] = Object.assign({}, state.profiles[user.getUserId()], value);
        this.runner.virtualServices.save();
    }

    configureUser(user) {
        const profile = () => this.profile(user);
        const ctx = () => this.runner.vmContext;
        user.getAge = () => profile().age === undefined ? user._age : profile().age;
        user.getGender = () => {
            const gender = profile().gender || user._gender;
            return ctx() ? ctx().Gender[gender] || ctx().Gender.Unknown : { toString: () => gender };
        };
        user.getGenderDetailed = () => { const gender = profile().gender || user._gender; return ctx() ? ctx().GenderDetailed[gender] || ctx().GenderDetailed.Unknown : { toString: () => gender }; };
        user.getUserStatus = () => ctx().UserStatus[profile().status];
        user.getRegDate = () => new Date(profile().regDate);
        user.getReadme = () => profile().readme;
        user.getProfilePhoto = () => profile().photo;
        user.hasProfilePhoto = () => !!profile().photo;
        user.isProfilePhotoVerified = () => !!profile().photo && profile().profileVerified;
        user.getOnlineMinutes = () => profile().onlineMinutes;
        user.isInTeam = team => profile().teams.includes(String(team));
        user.isMuted = () => profile().muted;
        user.isColorMuted = () => profile().colorMuted;
        user.isLocked = () => profile().locked;
        user.isAway = () => profile().away;
        user.isStreamingVideo = () => profile().streaming;
        user.isChannelOwner = () => profile().owner;
        user.isEventModerator = () => profile().eventModerator;
        user.isChannelCoreUser = () => profile().coreUser;
        user.isLikingChannel = () => profile().likingChannel;
        user.isChannelModerator = () => profile().isChannelModerator === undefined ? user._isChannelModerator : profile().isChannelModerator;
        user.isAppManager = () => user._isBot || (profile().isAppManager === undefined ? user._isAppManager : profile().isAppManager);
        user.isAppDeveloper = user.isAppManager;
        user.getChannelTalkPermission = () => ctx().ChannelTalkPermission[user.isOnlineInChannel() ? profile().talkPermission : 'NotInChannel'];
        user.triggerDice = configuration => this.runner.diceRuntime.roll(user, configuration);
        user.exists = () => !this.runner.virtualServices.state.deleted.includes(user.getUserId());
    }

    allUsers() {
        const access = this.runner.vmContext.KnuddelsServer.getUserAccess();
        return Array.from(new Set(Object.values(this.runner.userIdMap))).map(id => access.getUserById(id)).filter(Boolean);
    }

    canTalk(user) {
        if (this.runner._stopped || !user || !user.isOnlineInChannel() || user.isLocked() || user.isMuted()) return false;
        const mode = this.runner.virtualServices.state.channel.talkMode;
        if (mode === 'Everyone') return true;
        if (user.isChannelOwner() || user.isChannelModerator() || user.isEventModerator()) return true;
        return ['TalkOnce', 'TalkPermanent', 'VIP', 'Moderator'].includes(this.profile(user).talkPermission);
    }

    consumeTalk(user) { if (this.profile(user).talkPermission === 'TalkOnce') this.apply(user, { talkPermission: 'Default' }); }

    configureChannel(context) {
        const runner = this.runner;
        const channel = context.KnuddelsServer.getChannel();
        const state = () => runner.virtualServices.state.channel;
        const select = predicate => this.allUsers().filter(predicate);
        channel.getChannelName = () => runner.options.channelName || runner.appConfig.appName || 'Emulator-Channel';
        channel.getRootChannelName = () => runner.options.rootChannelName || channel.getChannelName();
        channel.getOnlineUsers = (...types) => {
            const allowed = types.map(type => type._name || String(type));
            const humans = this.allUsers().filter(user => user.isOnlineInChannel());
            const bot = context.KnuddelsServer.getDefaultBotUser();
            return [...humans, bot].filter(user => !allowed.length || allowed.includes(user._isBot ? 'AppBot' : 'Human'));
        };
        channel.getOnlineUserCount = (...types) => channel.getOnlineUsers(...types).length;
        channel.getTalkMode = () => context.ChannelTalkMode[state().talkMode];
        channel.isVisible = () => state().visible;
        channel.isVideoChannel = () => state().videoChannel;
        channel.getVideoChannelData = () => ({ getStreamingVideoUsers: () => select(user => user.isOnlineInChannel() && user.isStreamingVideo()) });
        channel.getAllUsersWithTalkPermission = () => select(user => this.canTalk(user));
        const information = { getTopic: () => state().topic, setTopic: topic => {
            if (typeof topic !== 'string') throw new TypeError('Channelthema muss Text sein.');
            state().topic = topic; runner.virtualServices.save(); runner._log('info', '[Testchannel] Thema: ' + topic);
        } };
        const rights = { getChannelOwners: () => select(user => user.isChannelOwner()), getChannelModerators: () => select(user => user.isChannelModerator()),
            getEventModerators: () => select(user => user.isEventModerator()) };
        channel.getChannelConfiguration = () => ({ getChannelInformation: () => information, getChannelRights: () => rights });
        channel.getChannelRestrictions = () => ({ getMutedUsers: () => select(user => user.isMuted()), getColorMutedUsers: () => select(user => user.isColorMuted()), getLockedUsers: () => select(user => user.isLocked()) });
    }

    message(user, text, functionName) {
        const bot = this.runner.vmContext.KnuddelsServer.getDefaultBotUser();
        const created = new Date();
        return { getAuthor: () => user, getText: () => text, getRawText: () => text, getCreationDate: () => created,
            getFunctionName: () => functionName || '', getReceivingUser: () => bot,
            sendReply: reply => bot.sendPrivateMessage(reply, user) };
    }

    receive(nick, text, type) {
        if (this.runner._stopped) return false;
        const user = this.runner.onlineUsers.get(nick);
        if (!user || !user.isOnlineInChannel() || user.isLocked()) return false;
        if (type !== 'Private' && !this.canTalk(user)) { user.sendPrivateMessage('Die Nachricht ist wegen der simulierten Channelrechte nicht erlaubt.'); return false; }
        const message = this.message(user, String(text), type === 'Private' ? 'p' : 'event');
        const app = this.runner.appInstance;
        const filter = app && app['mayShow' + type + 'Message'];
        if (filter && filter.call(app, message) === false) return false;
        this.runner.virtualServices.hook('on' + type + 'Message', message);
        if (type !== 'Private') this.consumeTalk(user);
        return true;
    }
}

module.exports = { UserScenarios };
