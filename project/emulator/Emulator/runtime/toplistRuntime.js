class ToplistRuntime {
    constructor(runner) { this.runner = runner; }

    label(toplist, value) {
        if (value === undefined) return null;
        if (!toplist._labelMapping) return String(value);
        let result = null;
        Object.keys(toplist._labelMapping).map(Number).sort((a, b) => a - b).forEach(threshold => {
            if (value >= threshold) result = toplist._labelMapping[threshold];
        });
        return result;
    }

    configure(context) {
        const access = context.KnuddelsServer.getToplistAccess();
        access.createOrUpdateToplist = (key, displayName, parameters = {}) => {
            if (typeof key !== 'string' || !key || typeof displayName !== 'string' || displayName.length < 2 || displayName.length > 50) throw new TypeError('Topliste benötigt einen Schlüssel und einen Namen mit 2–50 Zeichen.');
            if (parameters.sortIndex !== undefined && !Number.isInteger(parameters.sortIndex)) throw new TypeError('sortIndex muss eine Ganzzahl sein.');
            const mapping = parameters.labelMapping || null;
            if (mapping && (Object.keys(mapping).length > 250 || Object.entries(mapping).some(([threshold, label]) => !Number.isFinite(Number(threshold)) || typeof label !== 'string' || label.length < 2 || label.length > 50))) {
                throw new TypeError('Label-Mapping benötigt höchstens 250 numerische Schwellen und Texte mit 2–50 Zeichen.');
            }
            const existing = Object.hasOwn(this.runner.toplists, key) ? this.runner.toplists[key] : null;
            const toplist = existing || { _key: key, _rankChangeListeners: [], _labelChangeListeners: [] };
            Object.assign(toplist, { _displayName: displayName, _ascending: parameters.ascending === true, _sortIndex: parameters.sortIndex || 0,
                _labelMapping: mapping && { ...mapping } });
            toplist.getUserPersistenceNumberKey = () => key;
            toplist.getDisplayName = () => toplist._displayName;
            toplist.getChatCommand = user => '/apptop ' + key + (user === undefined ? '' : ':' + (typeof user === 'number' ? user : user.getUserId()));
            toplist.getLabel = user => {
                const id = typeof user === 'number' ? user : user.getUserId();
                return this.label(toplist, this.runner._getUserPersistence(id).numbers[key]);
            };
            for (const type of ['Rank', 'Label']) {
                const listeners = toplist['_' + type.toLowerCase() + 'ChangeListeners'];
                toplist['add' + type + 'ChangeListener'] = listener => {
                    if (typeof listener !== 'function') throw new TypeError('Toplisten-Listener muss eine Funktion sein.');
                    if (!listeners.includes(listener)) listeners.push(listener);
                };
                toplist['remove' + type + 'ChangeListener'] = listener => { const index = listeners.indexOf(listener); if (index >= 0) listeners.splice(index, 1); };
            }
            Object.defineProperty(this.runner.toplists, key, { value: toplist, enumerable: true, writable: true, configurable: true });
            return toplist;
        };
        access.getAllToplists = () => Object.values(this.runner.toplists).sort((a, b) => a._sortIndex - b._sortIndex || a._displayName.localeCompare(b._displayName));
        access.removeToplist = toplist => { delete this.runner.toplists[typeof toplist === 'string' ? toplist : toplist._key]; };
    }

    snapshot(keys) {
        return Object.values(this.runner.toplists).filter(toplist => !keys || keys.includes(toplist._key)).map(toplist => ({ toplist,
            entries: this.runner.persistenceQueries.sorted(toplist._key, { ascending: toplist._ascending }) }));
    }

    wrapUser(user) {
        const persistence = user.getPersistence();
        const runner = this.runner;
        const store = runner._getUserPersistence(user.getUserId());
        // Die alten addNumber-Sonderfälle werden durch einen gemeinsamen Commit-Pfad ersetzt.
        persistence.addNumber = (key, amount) => {
            if (typeof amount !== 'number' || !Number.isFinite(amount)) throw new TypeError('addNumber benötigt eine endliche Zahl.');
            persistence.setNumber(key, persistence.getNumber(key, 0) + amount);
            return persistence.getNumber(key);
        };
        const raw = runner._createPersistenceObject(store, () => runner._saveUserPersistence(user.getUserId()));
        for (const method of ['setNumber', 'deleteNumber', 'deleteAllNumbers', 'deleteAll']) {
            const original = method === 'setNumber' || method === 'deleteNumber' ? raw[method] : persistence[method];
            persistence[method] = (...args) => {
                const keys = method.includes('All') ? undefined : [args[0]];
                const before = this.snapshot(keys);
                const result = original.apply(persistence, args);
                this.recordOrder(user.getUserId(), args[0], method);
                this.notify(before);
                return result;
            };
        }
    }

    recordOrder(id, key, method) {
        const state = this.runner.virtualServices.state;
        state.numberOrder = state.numberOrder || {};
        state.numberOrderCounter = state.numberOrderCounter || 1000000;
        if (method === 'setNumber') {
            if (!Object.hasOwn(state.numberOrder, key)) Object.defineProperty(state.numberOrder, key, { value: {}, enumerable: true, writable: true, configurable: true });
            if (!Object.hasOwn(state.numberOrder[key], id)) {
                // Altbestände erhalten eine stabile Reihenfolge vor neu angelegten Einträgen.
                this.runner.persistenceQueries.entries('numbers', key).filter(entry => entry.id !== id).forEach(entry => {
                    if (!Object.hasOwn(state.numberOrder[key], entry.id)) state.numberOrder[key][entry.id] = ++state.numberOrderCounter;
                });
                state.numberOrder[key][id] = ++state.numberOrderCounter;
            }
        } else if (method === 'deleteNumber') { if (state.numberOrder[key]) delete state.numberOrder[key][id]; }
        else Object.values(state.numberOrder).forEach(order => { delete order[id]; });
        this.runner.virtualServices.save();
    }

    notify(snapshots) {
        const changes = [];
        for (const { toplist, entries: before } of snapshots) {
            const after = this.runner.persistenceQueries.sorted(toplist._key, { ascending: toplist._ascending });
            const old = new Map(before.map(entry => [entry._userId, entry]));
            const next = new Map(after.map(entry => [entry._userId, entry]));
            for (const id of new Set([...old.keys(), ...next.keys()])) {
                const previous = old.get(id); const current = next.get(id);
                const oldValue = previous && previous.getValue(); const newValue = current && current.getValue();
                const oldRank = previous ? previous.getRank() : -1; const newRank = current ? current.getRank() : -1;
                const oldLabel = this.label(toplist, oldValue); const newLabel = this.label(toplist, newValue);
                const overtook = after.filter(entry => entry._userId !== id && old.has(entry._userId) && newRank >= 0 &&
                    entry.getRank() > newRank && (!previous || old.get(entry._userId).getRank() <= oldRank)).slice(0, 10).map(entry => entry.getUser());
                const event = { getUser: () => this.runner.persistenceQueries.user(id), getToplist: () => toplist,
                    getOldValue: () => oldValue === undefined ? 0 : oldValue, getNewValue: () => newValue === undefined ? 0 : newValue,
                    getOldRank: () => oldRank, getNewRank: () => newRank, getOldLabel: () => oldLabel, getNewLabel: () => newLabel,
                    getUsersOvertook: () => overtook.slice() };
                if (oldRank !== newRank) changes.push({ listeners: toplist._rankChangeListeners.slice(), event });
                if (oldLabel !== newLabel) changes.push({ listeners: toplist._labelChangeListeners.slice(), event });
            }
        }
        changes.forEach(change => change.listeners.forEach(listener => {
            try { listener(change.event); } catch (error) { this.runner._log('error', 'Fehler im Toplisten-Listener: ' + error.message); }
        }));
    }
}

module.exports = { ToplistRuntime };
