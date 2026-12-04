// Verwaltet die Wortliste und unterdrückt öffentliche Nachrichten mit gesperrten Wörtern.
OM.service.createWordFilterService = function(state) {
    var MAX_WORDS = 200, MAX_WORD_LENGTH = 32, cachedWords = null;
    var transfer = OM.core.createListTransfer('wordFilterUpdated', 'words');
    function reply(session, words, message) {
        transfer.send(session, words, message);
    }
    function normalize(value) {
        return OM.util.clean(value, MAX_WORD_LENGTH).toLowerCase();
    }
    function valid(word) {
        return word && !/\s/.test(word);
    }
    function loadWords() {
        var stored = state.loadBlockedWords(), result = [], known = {}, i, word;
        if (Object.prototype.toString.call(stored) !== '[object Array]') { return result; }
        for (i = 0; i < stored.length; i++) {
            word = normalize(stored[i]);
            if (valid(word) && !Object.prototype.hasOwnProperty.call(known, '$' + word)) { known['$' + word] = true; result.push(word); }
        }
        return result.sort();
    }
    function current() {
        if (cachedWords === null) { cachedWords = loadWords(); }
        return cachedWords.slice();
    }
    function compact(value) {
        return String(value || '').toLowerCase()
            .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
            .replace(/[@4]/g, 'a').replace(/[38]/g, 'b').replace(/[0]/g, 'o')
            .replace(/[1!|]/g, 'i').replace(/[5$]/g, 's').replace(/[7+]/g, 't')
            .replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');
    }
    function contains(text, word) {
        var source = compact(text), blocked = compact(word);
        return blocked && source.indexOf(blocked) !== -1;
    }
    function blockedWord(text) {
        var words = current(), i;
        for (i = 0; i < words.length; i++) { if (contains(text, words[i])) { return words[i]; } }
        return '';
    }
    function mayShow(message) {
        var word = blockedWord(message.getText()), author;
        if (!word) { return true; }
        author = message.getAuthor();
        author.sendPrivateMessage('[OnlyMen] Deine Nachricht wurde nicht veröffentlicht. Das Wort „' + word + '“ ist hier nicht erlaubt.');
        return false;
    }
    function allowed(user, session) {
        if (OM.util.mayManageApp(user)) { return true; }
        reply(session, [], 'Diese Verwaltung ist nur für AppManager und Channelinhaber erreichbar.');
        return false;
    }
    return {
        current: current,
        refresh: function(user, session) { if (allowed(user, session)) { reply(session, current(), ''); } },
        add: function(user, value, session) {
            var word = normalize(value), words, i;
            if (!allowed(user, session)) { return; }
            words = current();
            if (!valid(word)) { reply(session, words, 'Bitte gib genau ein Wort ohne Leerzeichen ein.'); return; }
            for (i = 0; i < words.length; i++) { if (words[i] === word) { reply(session, words, '„' + word + '“ ist bereits gesperrt.'); return; } }
            if (words.length >= MAX_WORDS) { reply(session, words, 'Die Wortliste kann höchstens ' + MAX_WORDS + ' Einträge enthalten.'); return; }
            words.push(word); words.sort(); state.saveBlockedWords(words); cachedWords = words.slice();
            reply(session, words, '„' + word + '“ wurde gesperrt.');
        },
        remove: function(user, value, session) {
            var word = normalize(value), words, next, i;
            if (!allowed(user, session)) { return; }
            words = current(); next = [];
            for (i = 0; i < words.length; i++) { if (words[i] !== word) { next.push(words[i]); } }
            if (next.length === words.length) { reply(session, words, '„' + word + '“ ist nicht in der Wortliste.'); return; }
            state.saveBlockedWords(next); cachedWords = next.slice(); reply(session, next, '„' + word + '“ ist wieder erlaubt.');
        },
        blockedWord: blockedWord,
        mayShowPublicActionMessage: mayShow,
        mayShowPublicMessage: mayShow
    };
};
