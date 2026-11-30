const assert = require('assert/strict');
const { fixture } = require('./runtime-fixture');

(async function() {
    let now = Date.parse('2026-10-28T12:00:00Z');
    const test = fixture({ runtime: { now: () => now } });
    try {
        const { runner, context } = test; const user = test.join('Käufer');
        const bot = context.KnuddelsServer.getDefaultBotUser(); const economy = runner.virtualServices;
        const payment = context.KnuddelsServer.getPaymentAccess(); const amount = value => new context.KnuddelAmount(value);
        runner.appInstance.onBeforeKnuddelReceived = transfer => transfer.accept();
        runner.localPayments.settings({ taxRate: 10, bonusEndTimestamp: now + 1000, shops: [{ name: 'Testprodukte', products: [
            { productId: 'klein', origPriceCents: 999, origKnuddelPayout: 10, newPriceCents: 799, newKnuddelPayout: 12, loyaltyPoints: 5 },
            { productId: 'gross', origPriceCents: 1999, origKnuddelPayout: 25 }
        ] }] });
        let synchronous = true;
        const shops = new Promise(resolve => payment.requestKnuddelShops(user, (buyer, bonusEnd, values, result) => {
            assert.equal(synchronous, false); assert.equal(buyer, user); assert.equal(result, 'success'); assert.equal(bonusEnd, now + 1000); resolve(values);
        }));
        synchronous = false; const product = (await shops)[0].getProducts()[0];
        assert.equal(product.getProductId(), 'klein'); assert.equal(product.getNewKnuddelPayout(), 12); assert.equal(product.getLoyaltyPoints(), 5);
        assert.equal(product.getOrigPriceCents(), 999); assert.equal(product.getNewPriceCents(), 799);
        assert.throws(() => payment.startKnuddelPurchase(user));
        assert.throws(() => payment.startKnuddelPurchase(user, 'klein', { customMessage: 'x'.repeat(201) }));
        payment.startKnuddelPurchase(user, 'klein', { immutableProduct: true });
        let purchase = economy.state.purchases[0];
        assert.throws(() => runner.localPayments.complete(purchase.id, true, 'gross'));
        assert.equal(user.getKnuddelAmount().asNumber(), 100, 'Das Öffnen des Shops darf kein Guthaben gutschreiben.');
        const save = economy.save.bind(economy); economy.save = () => { throw new Error('Datenträger voll'); };
        assert.throws(() => runner.localPayments.complete(purchase.id, true), /Datenträger voll/);
        assert.equal(user.getKnuddelAmount().asNumber(), 100); assert.equal(economy.state.purchases.length, 1);
        economy.save = save;
        runner.localPayments.complete(purchase.id, true); assert.equal(user.getKnuddelAmount().asNumber(), 112);
        assert.throws(() => runner.localPayments.complete(purchase.id, true));
        const loyalty = await new Promise(resolve => payment.requestLoyaltyDetails(user, (_, details) => resolve(details)));
        assert.equal(loyalty.getPoints(), 5);
        economy.scenario(user, { dailyLimit: 2 });
        let received; runner.appInstance.onKnuddelReceived = (_, __, value) => { received = value.asNumber(); };
        user.transferKnuddelToApp(amount(2), 'Test'); assert.equal(received, 1.8); assert.equal(bot.getKnuddelAmount().asNumber(), 101.8);
        assert.equal(user.getMaxKnuddelToApp().asNumber(), 0); assert.equal(context.KnuddelsServer.getAppInfo().getTotalTaxKnuddelAmount().asNumber(), 0.2);
        let rejected = false; user.transferKnuddelToApp(amount(0.01), 'Limit', { onError() { rejected = true; } }); assert(rejected);
        now += 86400000; assert.equal(user.getMaxKnuddelToApp().asNumber(), 2, 'Das Tageslimit wird am nächsten Berliner Kalendertag wieder frei.');
        economy.save = () => { throw new Error('Datenträger voll'); }; const before = user.getKnuddelAmount().asNumber();
        assert.throws(() => user.transferKnuddelToApp(amount(1), 'Speicherfehler'), /Datenträger voll/); assert.equal(user.getKnuddelAmount().asNumber(), before);
        assert.equal(bot.getKnuddelAmount().asNumber(), 101.8); assert.equal(user.getMaxKnuddelToApp().asNumber(), 2); economy.save = save;
        economy.scenario(user, { paymentResult: 'timeout' });
        const timeout = await new Promise(resolve => payment.requestKnuddelBuyProducts(user, (...args) => resolve(args)));
        assert.equal(timeout[3], 'timeout'); assert.deepEqual(timeout[2], []);
        payment.startKnuddelPurchase(user, 'klein'); purchase = economy.state.purchases[0];
        assert.throws(() => runner.localPayments.complete(purchase.id, true), /Zeitüberschreitung/);
        runner.localPayments.complete(purchase.id, false); assert.equal(economy.state.purchases.length, 0);
        economy.scenario(user, { paymentResult: 'success', dailyLimit: null });
        payment.openKnuddelShop(user); purchase = economy.state.purchases[0]; runner.localPayments.complete(purchase.id, true);
        assert.equal(user.getKnuddelAmount().asNumber(), before, 'openKnuddelShop überweist den Testkauf an die App.');
        assert.equal(bot.getKnuddelAmount().asNumber(), 110.8);
        runner.userLeave(user.getNick());
        const offline = await new Promise(resolve => payment.requestKnuddelShops(user, (...args) => resolve(args)));
        assert.equal(offline[3], 'offline'); assert.deepEqual(offline[2], []);
        console.log('Testwirtschaft: Shop, Bonus, Treue, Tageswechsel, Steuer, Ablehnung, doppelte Käufe und Speicherfehler geprüft.');
    } finally { test.cleanup(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
