const shared = require('../www/compatibility');
const coverage = require('../www/compatibility-coverage.json');

class CompatibilityPolicy {
    constructor(config, log) {
        this.config = config;
        this.log = log;
        this.diagnostics = new Map();
    }

    notice(code, message, level = 'warn') {
        const previous = this.diagnostics.get(code);
        if (previous) { previous.count += 1; return; }
        this.diagnostics.set(code, { code, message, level, count: 1 });
        this.log(level, '[Kompatibilität] ' + message);
    }

    unsupported(name) {
        this.notice('unsupported:' + name, name + ' ist noch nicht nachgebildet. Dieser Aufruf kann keinen erfolgreichen Test bestätigen.');
        throw new Error(name + ' wird vom Emulator noch nicht unterstützt.');
    }

    appleIdPresent() {
        const value = String(this.config.appleDeveloperId || '').trim();
        return !!value && !/DEINE_|YOUR_|PLACEHOLDER|APPLE_ID|DEVELOPER_ID/i.test(value);
    }

    canShow(user, mode, report = true) {
        const name = mode && (mode._name || String(mode));
        if (!['Popup', 'Overlay', 'Headerbar', 'Global'].includes(name) || user._clientType === 'Offline') return false;
        if (user._clientType === 'IOS' && !this.appleIdPresent()) {
            if (report) this.notice('ios-apple-id', 'iOS: appleDeveloperId fehlt oder enthält einen Platzhalter in app.config. App-Inhalte werden nicht geöffnet.');
            return false;
        }
        if (user._supportedViewModes && !user._supportedViewModes.includes(name)) return false;
        return true;
    }

    snapshot(extra) {
        return Object.assign({ checkedAt: coverage.checkedAt, wikiRevision: coverage.wikiRevision, sources: coverage.sources, coverage: coverage.areas,
            limits: shared.limits, diagnostics: Array.from(this.diagnostics.values()),
            ios: { configured: this.appleIdPresent(), licenseVerified: false,
                note: 'Die Apple-Lizenz und das native iOS-WebKit können lokal unter Windows nicht verifiziert werden.' },
            directConnection: { configured: !!this.config.directConnection, active: false,
                note: 'Die lokale Verbindung simuliert den normalen Event-Kanal. Das größere DirectConnection-Limit wird nicht vorgetäuscht.' }
        }, extra);
    }
}

module.exports = { CompatibilityPolicy, ...shared };
