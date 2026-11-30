const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const compatibility = require('../www/compatibility');

function node(tag) {
    return { tag, style: {}, children: [], listeners: {}, appendChild(child) { this.children.push(child); },
        addEventListener(type, callback) { this.listeners[type] = callback; } };
}
const messages = [];
const context = { __EMULATOR_CONFIG: { sessionId: 'session_1', clientType: 'IOS', viewMode: 'Popup' },
    EmulatorCompatibility: compatibility, navigator: {}, history: {}, parent: { postMessage: message => messages.push(message) },
    console: { log() {}, warn() {}, error() {} }, document: { baseURI: 'http://localhost/app/index.html', createElement: node, head: node('head') }, URL, Promise };
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'www', 'client-api.js'), 'utf8'), context);
assert.equal(String(context.Client.getClientType()), 'IOS');
assert.equal(context.navigator.platform, 'iPhone');
assert.equal(context.Client.getHostFrame().getAppViewMode(), 'Popup');
context.Client.sendEvent('value', false); assert.equal(messages[0].eventData, false);
assert.throws(() => context.Client.sendEvent('*', {}));
assert.throws(() => context.Client.sendEvent('large', { value: 'ü'.repeat(10000) }));
let received;
const listener = event => { received = event.data; };
context.Client.addEventListener('answer', listener); context.Client._receiveEvent('answer', { score: 42 }); assert.equal(received.score, 42);
context.Client.removeEventListener('answer', listener); context.Client._receiveEvent('answer', { score: 99 }); assert.equal(received.score, 42);
context.Client.getHostFrame().setTitle('Grüße'); assert.equal(messages.at(-1).settings.title, 'Grüße');
const beforeResizable = messages.length;
context.Client.getHostFrame().setResizable(false); assert.equal(messages.length, beforeResizable, 'Die native Größenänderung ist nur für Applet-Popups vorgesehen.');
context.__EMULATOR_CONFIG.clientType = 'Applet';
context.Client.getHostFrame().setResizable(false); assert.equal(messages.at(-1).settings.resizable, false);
context.Client.getHostFrame().setIcons('icon.png'); assert.equal(messages.at(-1).settings.icons[0], 'http://localhost/app/icon.png');

vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'www', 'kcode.js'), 'utf8'), context);
const output = node('div'); const warnings = []; let command;
context.renderEmulatorKCode(output, '_Fett_ °R°Rot°#° °>Spielen|/start<° <img src=x onerror=evil()> °>{button}Erweitert<°',
    value => { command = value; }, warning => warnings.push(warning), 'Applet');
assert.equal(output.children[0].tag, 'strong'); assert.equal(output.children[0].textContent, 'Fett');
assert(output.children.some(child => child.textContent === 'Rot' && child.style.color === '#ef4444'));
const link = output.children.find(child => child.tag === 'a'); assert.equal(link.textContent, 'Spielen');
link.listeners.click({ preventDefault() {} }); assert.equal(command, '/start');
assert(!output.children.some(child => child.tag === 'img'), 'HTML in Chattext darf nicht als HTML ausgeführt werden.');
assert.equal(warnings.length, 1, 'Nicht nachgebildeter KCode muss sichtbar gemeldet werden.');
assert(output.children.some(child => child.tag === 'button' && child.disabled));
const advanced = node('div');
context.renderEmulatorKCode(advanced, '°>{button}Spielen||call|/start||width|200<°°>{table}300<°°>{tr}<°°>{tc}100<°Zelle°>{tc}200<°°>/app/a.png|/app/b.png<>|/hover<°', value => { command = value; }, warning => warnings.push(warning), 'Applet');
assert.equal(advanced.children[0].tag, 'button'); assert.equal(advanced.children[0].style.width, '200px');
advanced.children[0].listeners.click({ preventDefault() {} }); assert.equal(command, '/start');
const cells = advanced.children[1].children[0].children;
assert.equal(cells[0].children[0].textContent, 'Zelle');
const imageLink = cells[1].children[0]; const hover = imageLink.children[0]; hover.listeners.mouseenter(); assert.equal(hover.src, '/app/b.png');
hover.listeners.mouseleave(); assert.equal(hover.src, '/app/a.png'); imageLink.listeners.click({ preventDefault() {} }); assert.equal(command, '/hover');
const mobile = node('div'); context.renderEmulatorKCode(mobile, '°>{button}Spielen||call|/start<°°Unbekannt°', () => {}, warning => warnings.push(warning), 'IOS');
assert.equal(mobile.children[0].tag, 'a'); assert.equal(mobile.children[1].textContent, '[KCode nicht nachgebildet]');

const coverage = require('../www/compatibility-coverage.json');
const pages = new Set(coverage.areas.flatMap(area => area.pages));
assert.equal(pages.size, 20, 'Der dokumentierte Wiki-Abgleich muss alle 20 Inhaltsseiten berücksichtigen.');
assert.match(coverage.wikiRevision, /^[a-f0-9]{40}$/);
console.log('Client: iOS-Erkennung, Event-Vertrag, Fensteroptionen, KCode und Wiki-Abdeckung geprüft.');
