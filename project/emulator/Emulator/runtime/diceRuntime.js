const crypto = require('crypto');

class DiceRuntime {
    constructor(runner) { this.runner = runner; }

    configure(context) {
        const runner = this.runner;
        context.Dice = class Dice {
            constructor(count, sides) {
                if (sides === undefined) { sides = count; count = 1; }
                if (!Number.isInteger(count) || count < 1 || count > 10000 || !Number.isSafeInteger(sides) || sides < 1 || sides >= 2 ** 48) {
                    throw new RangeError('Würfel benötigen eine positive Anzahl und Seitenzahl; lokal sind höchstens 10.000 Würfel und weniger als 2⁴⁸ Seiten erlaubt.');
                }
                this._count = count; this._sides = sides;
            }
            getAmount() { return this._count; }
            getNumberOfSides() { return this._sides; }
        };
        context.DiceConfigurationFactory = class DiceConfigurationFactory {
            constructor() { this._dices = []; this._open = false; this._private = false; }
            addDice(dice) {
                if (!dice || typeof dice.getAmount !== 'function' || typeof dice.getNumberOfSides !== 'function') throw new TypeError('addDice benötigt einen Dice.');
                this._dices.push(new context.Dice(dice.getAmount(), dice.getNumberOfSides()));
                if (this.computeCurrentDiceCount() > 10000) { this._dices.pop(); throw new RangeError('Das lokale Würfellimit ist überschritten.'); }
            }
            computeCurrentDiceCount() { return this._dices.reduce((sum, dice) => sum + dice.getAmount(), 0); }
            setUseOpenThrow(value) { this._open = !!value; }
            setUseOpenThrows(value) { this.setUseOpenThrow(value); }
            setShouldUsePrivateThrow(value) { this._private = !!value; }
            getDiceConfiguration() {
                if (!this._dices.length) throw new Error('Eine Würfelkonfiguration benötigt mindestens einen Würfel.');
                const dices = this._dices.map(dice => new context.Dice(dice.getAmount(), dice.getNumberOfSides()));
                const open = this._open; const privateThrow = this._private;
                if (open && dices.some(dice => dice.getNumberOfSides() === 1)) throw new Error('Ein offener Wurf mit nur einer Seite würde nie enden.');
                const text = () => dices.map(dice => dice.getAmount() + 'W' + dice.getNumberOfSides()).join(' + ');
                return { getDices: () => dices.map(dice => new context.Dice(dice.getAmount(), dice.getNumberOfSides())),
                    isUsingOpenThrow: () => open, isUsingPrivateThrow: () => privateThrow,
                    getChatCommand: () => '/dice' + (open ? 'o ' : ' ') + text() + (privateThrow ? '!' : ''), toString: text,
                    equals: other => {
                        if (!other || typeof other.getDices !== 'function' || other.isUsingOpenThrow() !== open || other.isUsingPrivateThrow() !== privateThrow) return false;
                        const otherDices = other.getDices();
                        return otherDices.length === dices.length && dices.every((dice, index) => dice.getAmount() === otherDices[index].getAmount() && dice.getNumberOfSides() === otherDices[index].getNumberOfSides());
                    } };
            }
            static fromString(value) {
                if (typeof value !== 'string') throw new TypeError('Würfelkonfiguration muss Text sein.');
                let source = value.trim(); const factory = new context.DiceConfigurationFactory();
                const prefix = source.match(/^\/dice(o)?\s+/i);
                if (prefix) { factory.setUseOpenThrow(!!prefix[1]); source = source.slice(prefix[0].length); }
                if (source.endsWith('!')) { factory.setShouldUsePrivateThrow(true); source = source.slice(0, -1).trim(); }
                source.split('+').forEach(term => {
                    const match = term.trim().match(/^(\d*)\s*[wW]\s*(\d+)$/);
                    if (!match) throw new TypeError('Ungültige Würfelkonfiguration: ' + term);
                    factory.addDice(new context.Dice(match[1] ? Number(match[1]) : 1, Number(match[2])));
                });
                return factory.getDiceConfiguration();
            }
        };
    }

    roll(user, configuration) {
        const global = user._sessions.some(session => session._viewModeName === 'Global');
        if (user.isLocked() || (!global && (!user.isOnlineInChannel() || user.isMuted()))) return false;
        if (!configuration || typeof configuration.getDices !== 'function') throw new TypeError('triggerDice benötigt eine DiceConfiguration.');
        const factory = new this.runner.vmContext.DiceConfigurationFactory();
        configuration.getDices().forEach(dice => factory.addDice(dice));
        factory.setUseOpenThrow(configuration.isUsingOpenThrow()); factory.setShouldUsePrivateThrow(configuration.isUsingPrivateThrow());
        const stableConfiguration = factory.getDiceConfiguration();
        let remaining = 10000;
        const source = this.runner.options.diceRandomInt || crypto.randomInt;
        const details = stableConfiguration.getDices().map(dice => {
            const values = []; const chains = [];
            for (let count = 0; count < dice.getAmount(); count++) {
                const chain = []; let value;
                do {
                    if (--remaining < 0) throw new RangeError('Der offene Wurf überschreitet das lokale Limit von 10.000 Einzelwürfen.');
                    value = source(1, dice.getNumberOfSides() + 1);
                    if (!Number.isInteger(value) || value < 1 || value > dice.getNumberOfSides()) throw new Error('Die Test-Würfelquelle lieferte einen ungültigen Wert.');
                    values.push(value); chain.push(value);
                } while (stableConfiguration.isUsingOpenThrow() && value === dice.getNumberOfSides());
                chains.push(chain);
            }
            return { getDice: () => dice, valuesRolled: () => values.slice(), sum: () => values.reduce((sum, value) => sum + value, 0),
                text: () => chains.map(chain => chain.join('> ')).join(', ') };
        });
        const result = { getDiceConfiguration: () => stableConfiguration, getSingleDiceResults: () => details.slice(),
            totalSum: () => details.reduce((sum, detail) => sum + detail.sum(), 0),
            toString: () => String(stableConfiguration) + ': ' + details.map(detail => detail.text()).join(', ') + ' = ' + result.totalSum() };
        const bot = this.runner.vmContext.KnuddelsServer.getDefaultBotUser();
        if (stableConfiguration.isUsingPrivateThrow()) bot.sendPrivateMessage(user.getNick() + ' würfelt ' + result, user);
        else bot.sendPublicMessage(user.getNick() + ' würfelt ' + result);
        this.runner.virtualServices.hook('onUserDiced', { getUser: () => user, getDiceResult: () => result });
        return result;
    }
}

module.exports = { DiceRuntime };
