const { jsonCopy } = require('./compatibilityPolicy');

function finite(value, name) {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(name + ' muss eine endliche Zahl sein.');
    return value;
}

class PersistenceQueries {
    constructor(runner) { this.runner = runner; }

    users() {
        return Array.from(new Set(Object.values(this.runner.userIdMap))).map(id => ({ id, store: this.runner._getUserPersistence(id) }));
    }

    entries(field, key, parameters = {}) {
        if (parameters.minimumValue !== undefined) finite(parameters.minimumValue, 'minimumValue');
        if (parameters.maximumValue !== undefined) finite(parameters.maximumValue, 'maximumValue');
        const targets = parameters.targetUsers && new Set(parameters.targetUsers.map(user => user.getUserId()));
        return this.users().filter(entry => {
            if (!Object.hasOwn(entry.store[field], key) || (targets && !targets.has(entry.id))) return false;
            const value = entry.store[field][key];
            if (field === 'numbers' && ((parameters.minimumValue !== undefined && value < parameters.minimumValue) ||
                (parameters.maximumValue !== undefined && value > parameters.maximumValue))) return false;
            if (parameters.online !== undefined && this.user(entry.id).isOnline() !== parameters.online) return false;
            return true;
        }).map(entry => ({ ...entry, value: jsonCopy(entry.store[field][key], 'Persistence-Abfrage') }));
    }

    user(id) { return this.runner.vmContext.KnuddelsServer.getUserAccess().getUserById(id); }

    sorted(key, parameters = {}) {
        const ascending = parameters.ascending !== false;
        const order = this.runner.virtualServices.state.numberOrder || {};
        const entries = this.entries('numbers', key, parameters);
        entries.sort((a, b) => (ascending ? a.value - b.value : b.value - a.value) ||
            ((order[key] || {})[a.id] || a.id) - ((order[key] || {})[b.id] || b.id));
        let rank = 0;
        return entries.map((entry, index) => {
            if (!index || entry.value !== entries[index - 1].value) rank = index + 1;
            const currentRank = rank;
            return { _userId: entry.id, getUser: () => this.user(entry.id), getValue: () => entry.value,
                getPosition: () => index + 1, getRank: () => currentRank };
        });
    }

    count(parameters = {}) {
        const count = parameters.count === undefined ? 25 : parameters.count;
        if (!Number.isInteger(count) || count < 1 || count > 100) throw new RangeError('count muss zwischen 1 und 100 liegen.');
        return count;
    }

    transaction(changes) {
        const originals = new Map(changes.map(change => [change.id, jsonCopy(change.store, 'Persistence-Sicherung')]));
        const prepared = changes.map(change => ({ id: change.id, data: jsonCopy(change.store, 'Persistence-Sicherung') }));
        changes.forEach((change, index) => change.apply(prepared[index].data));
        this.runner._checkDatabaseQuota(new Map(prepared.map(entry => ['user_' + entry.id, entry.data])));
        const saved = [];
        try {
            prepared.forEach(entry => { this.runner._writePersistenceFile('user_' + entry.id, entry.data); saved.push(entry.id); });
        } catch (error) {
            saved.forEach(id => this.runner._writePersistenceFile('user_' + id, originals.get(id)));
            throw error;
        }
        prepared.forEach(entry => {
            const store = this.runner._getUserPersistence(entry.id);
            store.numbers = entry.data.numbers; store.strings = entry.data.strings; store.objects = entry.data.objects;
        });
        return prepared.length;
    }

    configure(context) {
        for (const [type, field] of [['Numbers', 'numbers'], ['Strings', 'strings'], ['Objects', 'objects']]) {
            const api = context['UserPersistence' + type] = {};
            api.getAllKeys = filter => Array.from(new Set(this.users().flatMap(entry => Object.keys(entry.store[field]))))
                .filter(key => filter === undefined || key.includes(String(filter)));
            api.deleteAll = key => this.transaction(this.entries(field, key).map(entry => ({ ...entry, apply: store => { delete store[field][key]; } })));
            api.getUserIdsByKey = (key, callback) => this.defer(() => callback(this.entries(field, key).map(entry => entry.id)));
            api.getNicksByKey = (key, callback) => this.defer(() => callback(this.entries(field, key).map(entry => this.user(entry.id).getNick())));
            api.each = (key, callback, parameters = {}) => {
                if (typeof callback !== 'function') throw new TypeError('each benötigt einen Callback.');
                if (parameters.maximumCount !== undefined && (!Number.isInteger(parameters.maximumCount) || parameters.maximumCount < 0)) {
                    throw new RangeError('maximumCount muss eine nicht negative Ganzzahl sein.');
                }
                let entries = this.entries(field, key, parameters);
                if (field !== 'objects') entries.sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : a.id - b.id) * (parameters.ascending === false ? -1 : 1));
                if (parameters.maximumCount !== undefined) entries = entries.slice(0, parameters.maximumCount);
                this.defer(() => {
                    const total = entries.length;
                    try {
                        if (parameters.onStart) parameters.onStart(total, key);
                        for (let index = 0; index < total; index++) if (callback(this.user(entries[index].id), entries[index].value, index, total, key) === false) break;
                    } finally { if (parameters.onEnd) parameters.onEnd(total, key); }
                });
            };
        }
        context.UserPersistenceStrings.exists = (key, value, ignoreCase = false) => {
            if (typeof value !== 'string') throw new TypeError('exists benötigt einen String.');
            return this.entries('strings', key).some(entry => ignoreCase ? entry.value.toLowerCase() === value.toLowerCase() : entry.value === value);
        };
        const numbers = context.UserPersistenceNumbers;
        numbers.getCount = (key, parameters) => this.entries('numbers', key, parameters).length;
        numbers.getSum = key => this.entries('numbers', key).reduce((sum, entry) => sum + entry.value, 0);
        numbers.addNumber = (key, value, parameters) => {
            finite(value, 'value');
            return this.transaction(this.entries('numbers', key, parameters).map(entry => ({ ...entry, apply: store => {
                store.numbers[key] = finite(entry.value + value, 'Ergebnis');
            } })));
        };
        numbers.updateValue = (key, oldValue, newValue) => {
            finite(oldValue, 'oldValue'); finite(newValue, 'newValue');
            return this.transaction(this.entries('numbers', key).filter(entry => entry.value === oldValue).map(entry => ({ ...entry, apply: store => { store.numbers[key] = newValue; } })));
        };
        numbers.updateKey = (oldKey, newKey) => {
            if (this.users().some(entry => Object.hasOwn(entry.store.numbers, newKey))) throw new Error('Der Zielschlüssel ist bereits belegt.');
            const result = this.transaction(this.entries('numbers', oldKey).map(entry => ({ ...entry, apply: store => {
                Object.defineProperty(store.numbers, newKey, { value: entry.value, enumerable: true, writable: true, configurable: true }); delete store.numbers[oldKey];
            } })));
            const order = this.runner.virtualServices.state.numberOrder;
            if (order && Object.hasOwn(order, oldKey)) { Object.defineProperty(order, newKey, { value: order[oldKey], enumerable: true, writable: true, configurable: true }); delete order[oldKey]; this.runner.virtualServices.save(); }
            return result;
        };
        numbers.getSortedEntries = (key, parameters = {}) => {
            const count = this.count(parameters); const page = parameters.page === undefined ? 0 : parameters.page;
            if (!Number.isInteger(page) || page < 0) throw new RangeError('page muss eine nicht negative Ganzzahl sein.');
            return this.sorted(key, parameters).slice(page * count, (page + 1) * count);
        };
        const userId = user => typeof user === 'number' ? user : user.getUserId();
        numbers.getPosition = (key, user, parameters) => { const found = this.sorted(key, parameters).find(entry => entry._userId === userId(user)); return found ? found.getPosition() : 0; };
        numbers.getRank = (key, user, parameters) => { const found = this.sorted(key, parameters).find(entry => entry._userId === userId(user)); return found ? found.getRank() : 0; };
        numbers.getSortedEntriesAdjacent = (key, user, parameters = {}) => {
            const count = this.count(parameters); const entries = this.sorted(key, parameters);
            const index = entries.findIndex(entry => entry._userId === userId(user));
            if (index < 0) return [];
            const start = Math.max(0, Math.min(index - Math.floor(count / 2), entries.length - count));
            return entries.slice(start, start + count);
        };
    }

    defer(callback) {
        const server = this.runner.vmContext && this.runner.vmContext.KnuddelsServer;
        if (server) server.setTimeout(callback, 0);
        else setTimeout(callback, 0);
    }
}

module.exports = { PersistenceQueries };
