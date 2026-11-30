const { cents, jsonCopy } = require('./compatibilityPolicy');

class LocalPayments {
    constructor(runner) {
        this.runner = runner;
        const state = runner.virtualServices.state;
        state.shops = state.shops || [{ name: 'Lokaler Testshop', products: [{ productId: 'test-10', origPriceCents: 999, origKnuddelPayout: 10, loyaltyPoints: 0, loyaltyLevelIncrease: 0 }] }];
        state.paymentResults = state.paymentResults || {};
        state.loyalty = state.loyalty || {};
        state.purchases = state.purchases || [];
        state.purchaseCounter = state.purchaseCounter || 0;
    }

    validateSettings(settings) {
        const result = jsonCopy(settings, 'Plattformszenario');
        const known = ['databaseFileSizeLimit', 'taxRate', 'bonusEndTimestamp', 'shops'];
        if (Object.keys(result).some(key => !known.includes(key))) throw new TypeError('Unbekannte Plattformeinstellung.');
        if (result.databaseFileSizeLimit !== undefined && (!Number.isSafeInteger(result.databaseFileSizeLimit) || result.databaseFileSizeLimit < 1)) throw new RangeError('Datenbanklimit muss eine positive Ganzzahl in Bytes sein.');
        if (result.taxRate !== undefined && (typeof result.taxRate !== 'number' || !Number.isFinite(result.taxRate) || result.taxRate < 0 || result.taxRate > 100)) throw new RangeError('Teststeuer muss zwischen 0 und 100 Prozent liegen.');
        if (result.bonusEndTimestamp !== undefined && (!Number.isSafeInteger(result.bonusEndTimestamp) || result.bonusEndTimestamp < 0)) throw new TypeError('Bonusende benötigt einen Unix-Zeitstempel in Millisekunden.');
        if (result.shops !== undefined) {
            if (!Array.isArray(result.shops)) throw new TypeError('Testshops müssen eine Liste sein.');
            const ids = new Set();
            result.shops.forEach(shop => {
                if (!shop || typeof shop.name !== 'string' || !shop.name || !Array.isArray(shop.products)) throw new TypeError('Testshop benötigt einen Namen und Produkte.');
                shop.products.forEach(product => {
                    if (!product || typeof product.productId !== 'string' || !product.productId || ids.has(product.productId)) throw new TypeError('Produkt-IDs müssen eindeutig und nicht leer sein.');
                    ids.add(product.productId);
                    for (const key of ['origPriceCents', 'loyaltyPoints', 'loyaltyLevelIncrease']) if (product[key] !== undefined && (!Number.isSafeInteger(product[key]) || product[key] < 0)) throw new TypeError(key + ' muss eine nicht negative Ganzzahl sein.');
                    if (!Number.isSafeInteger(product.origPriceCents) || cents(product.origKnuddelPayout) < 1) throw new TypeError('Produktpreis und Testknuddel-Auszahlung sind ungültig.');
                    if (product.newPriceCents !== undefined && product.newPriceCents !== null && (!Number.isSafeInteger(product.newPriceCents) || product.newPriceCents < 0)) throw new TypeError('Bonuspreis ist ungültig.');
                    if (product.newKnuddelPayout !== undefined && product.newKnuddelPayout !== null && cents(product.newKnuddelPayout) < 1) throw new TypeError('Bonusauszahlung ist ungültig.');
                });
            });
        }
        return result;
    }

    settings(changes) {
        const settings = this.validateSettings(changes);
        const economy = this.runner.virtualServices;
        economy.commit(() => {
            if (settings.shops !== undefined) economy.state.shops = settings.shops;
            delete settings.shops;
            Object.assign(economy.state.settings, settings);
        });
    }

    products() {
        const state = this.runner.virtualServices.state;
        const bonusActive = (state.settings.bonusEndTimestamp || 0) > (this.runner.options.now || Date.now)();
        return state.shops.flatMap(shop => shop.products).map(product => {
            const value = jsonCopy(product, 'Testprodukt');
            if (!bonusActive) { delete value.newPriceCents; delete value.newKnuddelPayout; }
            return value;
        });
    }

    productObject(product) {
        return { getProductId: () => product.productId, getOrigPriceCents: () => product.origPriceCents,
            getNewPriceCents: () => product.newPriceCents === undefined ? null : product.newPriceCents,
            getOrigKnuddelPayout: () => product.origKnuddelPayout, getNewKnuddelPayout: () => product.newKnuddelPayout === undefined ? null : product.newKnuddelPayout,
            getLoyaltyPoints: () => product.loyaltyPoints || 0, getLoyaltyLevelIncrease: () => product.loyaltyLevelIncrease || 0,
            getHappyHourBonusPercentage: () => product.newPriceCents === undefined || !product.origPriceCents ? null : (1 - product.newPriceCents / product.origPriceCents) * 100 };
    }

    configure(context) {
        const state = this.runner.virtualServices.state;
        const query = (user, callback, transform) => {
            if (!user || typeof callback !== 'function') throw new TypeError('Shopabfrage benötigt User und Callback.');
            const result = !user.isOnlineInChannel() ? 'offline' : state.paymentResults[user.getUserId()] || 'success';
            this.runner.persistenceQueries.defer(() => callback(user, result === 'success' ? state.settings.bonusEndTimestamp || 0 : 0,
                result === 'success' ? transform(this.products()) : [], result));
        };
        const payment = context.KnuddelsServer.getPaymentAccess();
        payment.requestKnuddelBuyProducts = (user, callback) => query(user, callback, products => products);
        payment.requestKnuddelBuyBonusInfos = (user, callback) => query(user, callback, products => products.filter(product => product.newPriceCents !== undefined || product.newKnuddelPayout !== undefined));
        payment.requestKnuddelShops = (user, callback) => query(user, callback, products => state.shops.map(shop => ({ getShopName: () => shop.name,
            getProducts: () => products.filter(product => shop.products.some(original => original.productId === product.productId)).map(product => this.productObject(product)) })));
        payment.requestLoyaltyDetails = (user, callback) => {
            if (!user || typeof callback !== 'function') throw new TypeError('Treueabfrage benötigt User und Callback.');
            const data = jsonCopy(state.loyalty[user.getUserId()] || { points: 0, endangeredPoints: 0, nextDeductionTimestamp: 0, levels: [] }, 'Testtreue');
            this.runner.persistenceQueries.defer(() => callback(user, !user.isOnlineInChannel() || state.paymentResults[user.getUserId()] === 'timeout' ? null : {
                getPoints: () => data.points, getEndangeredPoints: () => data.endangeredPoints,
                getNextDeductionTimestamp: () => data.nextDeductionTimestamp, getLevels: () => data.levels.map(level => ({
                    getLevel: () => level.level, getIcon: () => level.icon || '', getRequiredPoints: () => level.requiredPoints,
                    getReward: () => level.reward || ''
                }))
            }));
        };
        payment.startKnuddelPurchase = (user, product, parameters = {}) => {
            if (product === undefined) throw new TypeError('startKnuddelPurchase benötigt eine productId oder einen KnuddelAmount.');
            return this.request(user, product, parameters);
        };
        payment.openKnuddelShop = (user, reason = 'Knuddel-Kauf') => this.request(user, undefined, { toBot: true, transferReason: reason });
        const info = context.KnuddelsServer.getAppInfo();
        info.getTaxRate = () => state.settings.taxRate;
        info.getTotalTaxKnuddelAmount = () => this.runner._createKnuddelAmount(state.taxCents / 100);
        info.getMaxPayoutKnuddelAmount = () => context.KnuddelsServer.getDefaultBotUser().getKnuddelAmount();
    }

    request(user, product, parameters) {
        if (!user || !user.isOnlineInChannel()) throw new Error('Der Testshop benötigt einen Nutzer im Channel.');
        if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) throw new TypeError('Kaufparameter müssen ein Objekt sein.');
        if (String(parameters.customMessage || '').length > 200 || String(parameters.transferReason || '').length > 200) throw new RangeError('Kaufnachricht und Transfergrund dürfen höchstens 200 Zeichen enthalten.');
        const products = this.products();
        if (!products.length) throw new Error('Im Testszenario sind keine Shopprodukte verfügbar.');
        let selected;
        let legacy = false;
        if (product && typeof product.asNumber === 'function') {
            legacy = true;
            const amount = product.asNumber();
            if (!Number.isFinite(amount) || amount < 1 || amount > 100000) throw new RangeError('Kaufbetrag muss zwischen 1 und 100.000 Knuddel liegen.');
            const sorted = products.slice().sort((a, b) => a.origKnuddelPayout - b.origKnuddelPayout);
            selected = sorted.find(entry => entry.origKnuddelPayout >= amount) || sorted.at(-1);
        } else {
            if (product !== undefined && (typeof product !== 'string' || !product)) throw new TypeError('productId muss eine nicht leere Zeichenkette sein.');
            selected = products.find(entry => entry.productId === product) || products.find(entry => entry.origPriceCents === 999) || products[0];
        }
        const state = this.runner.virtualServices.state;
        const request = { id: 'testkauf_' + (state.purchaseCounter + 1), userId: user.getUserId(), nick: user.getNick(),
            productId: selected.productId, immutableProduct: !!parameters.immutableProduct,
            toBot: legacy ? parameters.toAccount !== true : !!parameters.toBot,
            transferReason: parameters.transferReason || 'Knuddel-Kauf', customMessage: parameters.customMessage || '' };
        this.runner.virtualServices.commit(() => { state.purchaseCounter += 1; state.purchases.push(request); });
        this.runner.compatibility.notice('local-shop', 'Der Shop verwendet ausschließlich Testprodukte und Testguthaben. Es findet keine Zahlung statt.', 'info');
        if (this.runner.eventHandler && this.runner.eventHandler.onPurchaseRequested) this.runner.eventHandler.onPurchaseRequested(user.getNick(), { ...request, products });
    }

    complete(id, accept, productId) {
        const state = this.runner.virtualServices.state;
        const index = state.purchases.findIndex(request => request.id === id);
        if (index < 0) throw new Error('Testkauf ist unbekannt oder bereits abgeschlossen.');
        const request = state.purchases[index];
        if (!accept) { this.runner.virtualServices.commit(() => state.purchases.splice(index, 1)); return { purchased: false }; }
        const user = this.runner.vmContext.KnuddelsServer.getUserAccess().getUserById(request.userId);
        if (!user || !user.isOnlineInChannel()) throw new Error('Der Käufer ist nicht mehr im Channel.');
        if (request.immutableProduct && productId && productId !== request.productId) throw new Error('Dieses Testprodukt darf nicht geändert werden.');
        const product = this.products().find(entry => entry.productId === (productId || request.productId));
        if (!product) throw new Error('Das Testprodukt ist nicht mehr verfügbar.');
        if (state.paymentResults[user.getUserId()] === 'timeout') throw new Error('Der Testshop simuliert eine Zeitüberschreitung.');
        const economy = this.runner.virtualServices;
        const old = economy.balance(user);
        const amount = product.newKnuddelPayout === undefined ? product.origKnuddelPayout : product.newKnuddelPayout;
        economy.commit(() => {
            state.balances[user.getUserId()] = old + cents(amount);
            const loyalty = state.loyalty[user.getUserId()] || (state.loyalty[user.getUserId()] = { points: 0, endangeredPoints: 0, nextDeductionTimestamp: 0, levels: [] });
            loyalty.points += product.loyaltyPoints || 0;
            state.purchases.splice(index, 1);
        });
        economy.hook('onKnuddelAmountChanged', user, this.runner._createKnuddelAmount(old / 100), user.getKnuddelAmount());
        if (request.toBot) economy.transfer(user, this.runner.vmContext.KnuddelsServer.getDefaultBotUser(), this.runner._createKnuddelAmount(amount),
            'Lokaler Testkauf', { transferReason: request.transferReason, transferDisplayType: this.runner.vmContext.KnuddelTransferDisplayType.Silent }, true);
        return { purchased: true, amount, balance: user.getKnuddelAmount().asNumber() };
    }
}

module.exports = { LocalPayments };
