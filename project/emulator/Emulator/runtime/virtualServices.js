const fs = require('fs');
const path = require('path');
const { cents, jsonCopy } = require('./compatibilityPolicy');

class VirtualServices {
    constructor(runner) {
        this.runner = runner;
        this.file = path.join(runner.persistenceDir, '_emulation.json');
        this.state = { balances: {}, quests: {}, deleted: [], views: {} };
        if (fs.existsSync(this.file)) this.state = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        this.state.views = this.state.views || {};
        this.state.settings = Object.assign({ databaseFileSizeLimit: 10000000, taxRate: 0 }, this.state.settings);
        this.state.dailyLimits = this.state.dailyLimits || {};
        this.state.dailySpend = this.state.dailySpend || {};
        this.state.totals = this.state.totals || {};
        this.state.taxCents = this.state.taxCents || 0;
    }

    save() { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.state, null, 2), 'utf8'); fs.renameSync(this.file + '.tmp', this.file); }
    commit(action) {
        const previous = jsonCopy(this.state, 'Testzustand-Sicherung');
        try { const result = action(); this.save(); return result; }
        catch (error) { Object.keys(this.state).forEach(key => { delete this.state[key]; }); Object.assign(this.state, previous); throw error; }
    }
    day() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date((this.runner.options.now || Date.now)())); }
    spent(user) { const entry = this.state.dailySpend[user.getUserId()]; return entry && entry.day === this.day() ? entry.cents : 0; }
    maximum(user) {
        const limit = this.state.dailyLimits[user.getUserId()];
        return Math.min(this.balance(user), limit === undefined || limit === null ? Infinity : Math.max(0, limit - this.spent(user)));
    }
    balance(user) {
        const key = user.getUserId();
        if (this.state.deleted.includes(key)) throw new Error('Dieser Testnutzer wurde gelöscht.');
        if (!Object.hasOwn(this.state.balances, key)) { this.state.balances[key] = 10000; this.save(); }
        return this.state.balances[key];
    }

    hook(name, ...args) {
        if (this.runner._stopped) return;
        const app = this.runner.appInstance;
        if (app && typeof app[name] === 'function') {
            try { app[name](...args); }
            catch (error) { this.runner._log('error', 'Fehler in ' + name + ': ' + error.message); }
        }
    }

    callback(callback, ...args) {
        if (typeof callback !== 'function') return;
        try { callback(...args); }
        catch (error) { this.runner._log('error', 'Fehler im Transfer-Callback: ' + error.message); }
    }

    transfer(sender, receiver, amount, reason, options = {}, toApp = false, destroy = false) {
        const amountCents = cents(amount.asNumber());
        if (amountCents < 1) throw new RangeError('Ein Transfer muss mindestens 0,01 Knuddel betragen.');
        if (String(reason || '').length > 2000 || String(options.transferReason || '').length > 200) throw new RangeError('Transfergrund ist zu lang.');
        const fail = message => { this.callback(options.onError, message); this.runner._log('warn', '[Testkonto] ' + message); };
        if (!receiver || typeof receiver.getUserId !== 'function') throw new TypeError('Empfänger muss ein User sein.');
        if (toApp && !sender.isOnlineInChannel() && !sender._sessions.some(s => s._viewModeName === 'Global')) {
            fail('Nutzer ist weder im Channel noch in einer globalen App.'); return;
        }
        const oldSender = this.balance(sender);
        this.balance(receiver);
        if (oldSender < amountCents) { fail('Nicht genügend Knuddel auf dem Testkonto.'); return; }
        if (toApp && this.maximum(sender) < amountCents) { fail('Das simulierte Tageslimit ist erreicht.'); return; }
        const commit = () => {
            // Kontostände nach dem Hook erneut lesen: dessen Code darf weitere Transfers auslösen.
            const available = this.balance(sender);
            if (available < amountCents || (toApp && this.maximum(sender) < amountCents)) { fail('Guthaben oder Tageslimit reicht nicht aus.'); return; }
            const tax = toApp ? Math.floor(amountCents * this.state.settings.taxRate / 100) : 0;
            const receiverBefore = this.balance(receiver);
            this.commit(() => {
                this.state.balances[sender.getUserId()] = available - amountCents;
                if (!destroy) this.state.balances[receiver.getUserId()] = this.balance(receiver) + amountCents - tax;
                if (toApp) {
                    this.state.dailySpend[sender.getUserId()] = { day: this.day(), cents: this.spent(sender) + amountCents };
                    this.state.taxCents += tax;
                }
                const totalUser = toApp ? sender : receiver;
                if (!destroy) {
                    const totals = this.state.totals[totalUser.getUserId()] || (this.state.totals[totalUser.getUserId()] = { toApp: 0, fromApp: 0 });
                    totals[toApp ? 'toApp' : 'fromApp'] += amountCents;
                }
            });
            this.hook('onKnuddelAmountChanged', sender, this.runner._createKnuddelAmount(available / 100), sender.getKnuddelAmount());
            if (!destroy) this.hook('onKnuddelAmountChanged', receiver, this.runner._createKnuddelAmount(receiverBefore / 100), receiver.getKnuddelAmount());
            if (toApp) this.hook('onKnuddelReceived', sender, receiver, this.runner._createKnuddelAmount((amountCents - tax) / 100), options.transferReason || '');
            this.callback(options.onSuccess);
            this.runner._log('info', '[Testkonto] ' + sender.getNick() + ' → ' + receiver.getNick() + ': ' + amount.asNumber() + ' Knuddel');
            const display = options.transferDisplayType && (options.transferDisplayType._name || String(options.transferDisplayType));
            const message = sender.getNick() + ' überweist ' + amount.asNumber() + ' Testknuddel an ' + receiver.getNick() + (reason ? ': ' + reason : '');
            try {
                if (display === 'Private') receiver.sendPrivateMessage(message);
                else if (display === 'Post') receiver.sendPostMessage('Testüberweisung', message);
                else if (!display || display === 'Public') this.runner.vmContext.KnuddelsServer.getDefaultBotUser().sendPublicMessage(message);
            } catch (error) { this.runner._log('error', 'Transferanzeige: ' + error.message); }
        };
        const app = this.runner.appInstance;
        if (toApp && app && typeof app.onBeforeKnuddelReceived === 'function') {
            let processed = false;
            let inHook = true;
            let accepted = false;
            let rejection = 'Transfer wurde von der App nicht angenommen.';
            const process = decision => {
                if (!inHook || processed) throw new Error('KnuddelTransfer darf nur einmal innerhalb von onBeforeKnuddelReceived verarbeitet werden.');
                processed = true; accepted = decision;
            };
            const transfer = {
                getSender: () => sender, getReceiver: () => receiver, getKnuddelAmount: () => amount,
                getTransferReason: () => options.transferReason || '', isProcessed: () => processed,
                accept: () => process(true), reject: message => { process(false); rejection = message || rejection; }
            };
            try { app.onBeforeKnuddelReceived(transfer); }
            catch (error) {
                this.runner._log('error', 'Fehler in onBeforeKnuddelReceived: ' + error.message);
                accepted = false; rejection = 'Fehler in onBeforeKnuddelReceived: ' + error.message;
            }
            finally { inHook = false; }
            if (!accepted) { fail(rejection); return; }
        }
        commit();
    }

    questAccess(user) {
        const key = user.getUserId();
        const open = questKey => {
            const quest = (this.state.quests[key] || {})[questKey];
            return quest && quest.progress < quest.goal ? quest : null;
        };
        const getQuest = questKey => {
            if (!open(questKey)) return null;
            return { getQuestKey: () => questKey, setSolved: () => {
                const quest = open(questKey);
                if (!quest) return;
                quest.progress += 1; this.save();
                this.runner._log('info', '[Testquest] ' + user.getNick() + ': ' + questKey + ' ' + quest.progress + '/' + quest.goal);
            } };
        };
        return { getUser: () => user, getQuest, hasQuest: questKey => !!open(questKey),
            getQuests: () => Object.keys(this.state.quests[key] || {}).filter(open).map(getQuest),
            solvedQuest: questKey => { const quest = getQuest(questKey); if (quest) quest.setSolved(); } };
    }

    scenario(user, changes) {
        const profile = changes.profile === undefined ? undefined : this.runner.userScenarios.validate(changes.profile);
        const balance = changes.balance === undefined ? undefined : cents(changes.balance);
        const dailyLimit = changes.dailyLimit === undefined ? undefined : (changes.dailyLimit === null ? null : cents(changes.dailyLimit));
        if (dailyLimit !== undefined && dailyLimit !== null && dailyLimit < 0) throw new RangeError('Tageslimit darf nicht negativ sein.');
        if (changes.paymentResult !== undefined && !['success', 'timeout'].includes(changes.paymentResult)) throw new TypeError('Shopantwort muss success oder timeout sein.');
        if (changes.loyaltyPoints !== undefined && (!Number.isSafeInteger(changes.loyaltyPoints) || changes.loyaltyPoints < 0)) throw new TypeError('Treuepunkte müssen eine nicht negative Ganzzahl sein.');
        if (balance !== undefined && balance < 0) throw new RangeError('Testkontostand darf nicht negativ sein.');
        let quests;
        if (changes.viewModes !== undefined && (!Array.isArray(changes.viewModes) || changes.viewModes.some(mode => !['Popup', 'Overlay', 'Headerbar', 'Global'].includes(mode)))) {
            throw new TypeError('Ungültige Ansichten.');
        }
        if (changes.quests !== undefined) {
            if (!Array.isArray(changes.quests)) throw new TypeError('Quests müssen als Liste angegeben werden.');
            quests = {};
            changes.quests.forEach(quest => {
                if (!quest || typeof quest.key !== 'string' || !quest.key.trim() || !Number.isInteger(quest.goal) || quest.goal < 1 ||
                    !Number.isInteger(quest.progress || 0) || (quest.progress || 0) < 0 || (quest.progress || 0) > quest.goal) throw new TypeError('Ungültiges Quest-Szenario.');
                Object.defineProperty(quests, quest.key, { value: { goal: quest.goal, progress: quest.progress || 0 }, enumerable: true, writable: true, configurable: true });
            });
        }
        this.commit(() => {
        if (balance !== undefined) this.state.balances[user.getUserId()] = balance;
        if (dailyLimit !== undefined) this.state.dailyLimits[user.getUserId()] = dailyLimit;
        if (changes.resetDailySpend === true) delete this.state.dailySpend[user.getUserId()];
        if (quests) this.state.quests[user.getUserId()] = quests;
        if (profile) this.state.profiles[user.getUserId()] = Object.assign({}, this.state.profiles[user.getUserId()], profile);
        if (changes.paymentResult !== undefined) this.state.paymentResults[user.getUserId()] = changes.paymentResult;
        if (changes.loyaltyPoints !== undefined) {
            const loyalty = this.state.loyalty[user.getUserId()] || (this.state.loyalty[user.getUserId()] = { points: 0, endangeredPoints: 0, nextDeductionTimestamp: 0, levels: [] });
            loyalty.points = changes.loyaltyPoints;
        }
        if (changes.viewModes !== undefined) {
            this.state.views[user.getUserId()] = changes.viewModes.slice();
        }
        });
        if (changes.viewModes !== undefined) user._supportedViewModes = changes.viewModes.slice();
        if (profile && profile.locked && user.isOnlineInChannel()) this.runner.userLeave(user.getNick());
    }

    snapshot(users) {
        return users.map(user => ({ nick: user.getNick(), userId: user.getUserId(), clientType: user._clientType,
            online: user.isOnlineInChannel(), balance: this.balance(user) / 100,
            dailyLimit: this.state.dailyLimits[user.getUserId()] === undefined || this.state.dailyLimits[user.getUserId()] === null ? null : this.state.dailyLimits[user.getUserId()] / 100,
            dailySpent: this.spent(user) / 100, maximumToApp: this.maximum(user) / 100,
            paymentResult: this.state.paymentResults[user.getUserId()] || 'success',
            loyaltyPoints: (this.state.loyalty[user.getUserId()] || {}).points || 0,
            quests: jsonCopy(this.state.quests[user.getUserId()] || {}, 'Testquests'),
            profile: this.runner.userScenarios.profile(user),
            viewModes: user._supportedViewModes || ['Popup', 'Overlay', 'Headerbar', 'Global'] }));
    }
}

module.exports = { VirtualServices };
