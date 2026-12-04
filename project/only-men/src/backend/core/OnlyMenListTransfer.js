// Überträgt vollständige Listen in begrenzten Ereignispaketen.
OM.core.listTransferSequence = 0;
OM.core.createListTransfer = function(eventType, field) {
    function packets(items, message) {
        var id = new Date().getTime() + ':' + (++OM.core.listTransferSequence), parts = [], part = [], i, candidate;
        function frame(values, index, count) {
            var result = { transferId: id, chunkIndex: index, chunkCount: count, message: message || '' };
            result[field] = values;
            return result;
        }
        for (i = 0; i < items.length; i++) {
            candidate = part.concat([items[i]]);
            if (JSON.stringify(frame(candidate, items.length, items.length)).length > 9000) {
                if (!part.length) { throw new Error('Ein Listeneintrag überschreitet die Übertragungsgrenze.'); }
                parts.push(part); part = [items[i]];
                if (JSON.stringify(frame(part, items.length, items.length)).length > 9000) { throw new Error('Ein Listeneintrag überschreitet die Übertragungsgrenze.'); }
            } else { part = candidate; }
        }
        parts.push(part);
        return parts.map(function(values, index) { return frame(values, index, parts.length); });
    }
    return {
        send: function(target, items, message) {
            var frames, i;
            if (!target) { return false; }
            try {
                frames = packets(items, message);
                for (i = 0; i < frames.length; i++) { target.sendEvent(eventType, frames[i]); }
                return true;
            } catch (error) {
                KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Listenübertragung fehlgeschlagen: ' + eventType);
                return false;
            }
        }
    };
};
