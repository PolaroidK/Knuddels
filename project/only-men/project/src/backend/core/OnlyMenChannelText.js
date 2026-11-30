// Ersetzt ausschließlich bekannte Platzhalter und maskiert redaktionelle Texte für KCode.
OM.core.channelText = {
    revision: function(value) {
        var text = JSON.stringify(value), hash = 2166136261, i;
        for (i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24); }
        return 'v' + (hash >>> 0).toString(16);
    },
    validate: function(text, allowed, maximum) {
        if (typeof text !== 'string' || text.length > maximum) { return false; }
        var tokens = text.match(/\{[^{}]+\}/g) || [];
        return tokens.every(function(token) { var key = token.slice(1, -1); return allowed.indexOf(key) >= 0 || allowed.indexOf('Channel') >= 0 && /^Channel:[^°<>|\r\n{}]{1,80}$/.test(key); });
    },
    render: function(text, values, channelName) {
        var channel = KnuddelsServer.getChannel(), name = channelName || (channel.getChannelName ? channel.getChannelName() : 'OnlyMen');
        var links = { Channel: '°>' + name.escapeKCode() + '|/go ' + name.replace(/[°<>|\r\n]/g, '') + '<°',
            Datenschutz: '°>Datenschutz|/privacy<°' };
        return String(text).escapeKCode().replace(/\{([^{}]+)\}/g, function(all, token) {
            if (/^Channel:[^°<>|\r\n{}]{1,80}$/.test(token)) { return '°>' + token.slice(8).escapeKCode() + '|/go ' + name.replace(/[°<>|\r\n]/g, '') + '<°'; }
            if (Object.prototype.hasOwnProperty.call(links, token)) { return links[token]; }
            return values && Object.prototype.hasOwnProperty.call(values, token) ? String(values[token]).escapeKCode() : all;
        });
    }
};
