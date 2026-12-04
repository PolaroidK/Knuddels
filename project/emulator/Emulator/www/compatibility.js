(function(root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.EmulatorCompatibility = factory();
})(typeof window === 'undefined' ? globalThis : window, function() {
    'use strict';
    const limits = Object.freeze({ eventCharacters: 10000, directConnectionBytes: 1000000, eventTypeCharacters: 100,
        persistenceCharacters: 102400, publicMessages: 30, publicWindowMs: 15000,
        requestBytes: 10000, responseBytes: 50000, concurrentRequests: 50,
        requestsPerWindow: 100, networkWindowMs: 600000, networkBytesPerWindow: 50000000 });

    function jsonCopy(value, label, maxCharacters) {
        const seen = new Set();
        function check(item) {
            if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
            if (typeof item === 'number' && Number.isFinite(item)) return;
            if (typeof item !== 'object') throw new TypeError(label + ': nur JSON-Daten sind erlaubt.');
            if (seen.has(item)) throw new TypeError(label + ': zyklische Daten sind nicht erlaubt.');
            seen.add(item);
            Object.keys(item).forEach(function(key) { check(item[key]); });
            seen.delete(item);
        }
        check(value);
        const serialized = JSON.stringify(value);
        if (serialized === undefined) throw new TypeError(label + ': keine JSON-Daten.');
        if (maxCharacters !== undefined && serialized.length > maxCharacters) {
            throw new RangeError(label + ': maximal ' + maxCharacters + ' Zeichen.');
        }
        return JSON.parse(serialized);
    }

    function eventData(type, data) {
        if (typeof type !== 'string' || !type.length || type.length > limits.eventTypeCharacters || type === '*') {
            throw new TypeError('Event-Typ: 1–100 Zeichen; der einzelne Stern ist nicht erlaubt.');
        }
        return jsonCopy(data === undefined ? {} : data, 'Event-Daten', limits.eventCharacters);
    }

    function dimension(value, minimum, maximum, label) {
        if (!Number.isInteger(value) || value < minimum || value > maximum) {
            throw new RangeError(label + ': eine Ganzzahl zwischen ' + minimum + ' und ' + maximum + ' ist erforderlich.');
        }
        return value;
    }

    function cents(value) {
        if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isSafeInteger(Math.round(value * 100)) ||
            Math.abs(value * 100 - Math.round(value * 100)) > 0.0000001) {
            throw new TypeError('KnuddelAmount: eine endliche Zahl mit höchstens zwei Dezimalstellen ist erforderlich.');
        }
        return Math.round(value * 100);
    }

    function matchesPattern(key, pattern) {
        if (pattern === undefined || pattern === null) return true;
        const escaped = String(pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
        return new RegExp('^' + escaped + '$', 's').test(key);
    }

    return { limits: limits, jsonCopy: jsonCopy, eventData: eventData, dimension: dimension, cents: cents, matchesPattern: matchesPattern };
});
