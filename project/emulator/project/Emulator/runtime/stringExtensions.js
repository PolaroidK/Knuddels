const vm = require('vm');

function installStringExtensions(runner) {
    runner.vmContext.__emulatorStringNotice = (key, message) => runner.compatibility.notice(key, message);
    vm.runInContext('(' + function() {
        String.prototype.escapeKCode = function() { return this.replace(/[\\°_<>]/g, character => '\\' + character); };
        String.prototype.stripKCode = function() {
            return this.replace(/°>([^°]*)<°/g, (_, value) => value.includes('|') ? value.split('|')[0] : '')
                .replace(/°[^°]*°/g, '').replace(/_([^_]+)_/g, '$1');
        };
        String.prototype.contains = function(needle) { return this.indexOf(needle) >= 0; };
        String.prototype.getPixelWidth = function(fontSize, isBold) {
            __emulatorStringNotice('font-metrics', 'Textbreiten werden lokal angenähert. Die Arial-Schriftmessung des AppServers muss dort geprüft werden.');
            if (!Number.isFinite(fontSize) || fontSize <= 0) throw new TypeError('Schriftgröße muss positiv und endlich sein.');
            return Array.from(String(this)).reduce((sum, character) => sum + (/\s/.test(character) ? 0.278 : /[ilI.,'!:;|]/.test(character) ? 0.25 : /[MW@]/.test(character) ? 0.83 : 0.556) * fontSize * (isBold ? 1.06 : 1), 0);
        };
        String.prototype.limitString = function(fontSize, isBold, maxPixelWidth, marker) {
            if (!Number.isFinite(maxPixelWidth) || maxPixelWidth < 0) throw new TypeError('Maximale Textbreite muss endlich und nicht negativ sein.');
            const text = String(this); marker = marker === undefined ? '...' : String(marker);
            if (text.getPixelWidth(fontSize, isBold) <= maxPixelWidth) return text;
            if (marker.getPixelWidth(fontSize, isBold) > maxPixelWidth) return '';
            const characters = Array.from(text); let low = 0; let high = characters.length;
            while (low < high) { const middle = Math.ceil((low + high) / 2); if ((characters.slice(0, middle).join('') + marker).getPixelWidth(fontSize, isBold) <= maxPixelWidth) low = middle; else high = middle - 1; }
            return characters.slice(0, low).join('') + marker;
        };
        String.prototype.minimalConversionCost = function(other) {
            const first = String(this); const second = String(other); let previous = Array.from({ length: second.length + 1 }, (_, index) => index);
            for (let row = 1; row <= first.length; row++) {
                const current = [row];
                for (let column = 1; column <= second.length; column++) current[column] = Math.min(current[column - 1] + 1, previous[column] + 1, previous[column - 1] + (first[row - 1] === second[column - 1] ? 0 : 1));
                previous = current;
            }
            return previous[second.length];
        };
        String.prototype.hasOnlyNicknameCharacters = function() {
            __emulatorStringNotice('nickname-characters', 'Die lokale Nickzeichenprüfung ist eine Näherung; die vollständigen Knuddels-Nickregeln sind nicht veröffentlicht.');
            return this.trim().length > 0 && /^[\p{L}\p{N} ._-]+$/u.test(this);
        };
        String.prototype.hasOnlyDigits = function() { return /^\d+$/.test(this); };
        String.prototype.hasOnlyAlphanumericalAndWhitespaceCharacters = function() { return /^[\p{L}\p{N}\s]+$/u.test(this); };
        String.prototype.isEmpty = function() { return this.length === 0; };
        String.prototype.toCamelCase = function() { return this.split(/\s+/).filter(Boolean).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(''); };
        String.prototype.capitalize = function() { return this.charAt(0).toUpperCase() + this.slice(1); };
        ['isOk', 'isAllowedAsChatMessage', 'isAllowedAsNick'].forEach(name => {
            String.prototype[name] = function() {
                __emulatorStringNotice('platform-word-filter', 'String.' + name + ' benötigt die unveröffentlichten Knuddels-Filterregeln und wird lokal nicht als erfolgreiche Prüfung ausgegeben.');
                throw new Error('String.' + name + ' ist ohne Knuddels-Filterdienst nicht nachgebildet.');
            };
        });
        String.prototype.replaceAll = function(search, replacement) {
            if (search instanceof RegExp) return this.replace(new RegExp(search.source, search.flags.includes('g') ? search.flags : search.flags + 'g'), replacement);
            const escaped = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return this.replace(new RegExp(escaped, 'g'), replacement);
        };
    }.toString() + ')()', runner.vmContext);
}

module.exports = { installStringExtensions };
