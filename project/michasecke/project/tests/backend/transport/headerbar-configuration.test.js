'use strict';

const assert = require('assert');
const load = require('../support/load-app-module');

const App = {
  panelPayloadLimit: 9500,
  _payloadSize: value => JSON.stringify(value).length,
  _isOwnHeaderbarSession: () => false
};
let createdFile, createdHeight, responsive = false, sentContent;
function HTMLFile(assetPath, pageData) {
  createdFile = { assetPath, pageData };
}
const AppContent = {
  headerbarContent: (htmlFile, height) => {
    createdHeight = height;
    return { setResponsive: value => { responsive = value; } };
  }
};
load('server/transport/headerbar-configuration.js', App);
load('server/transport/user-panel-presenter.js', App, { AppContent, HTMLFile });

const configuration = App.headerbarConfiguration;
assert.deepStrictEqual(JSON.parse(JSON.stringify(configuration)), {
  assetPath: 'index.html',
  height: 340,
  minimumHeight: 240,
  maximumHeight: 500
});
assert(Number.isInteger(configuration.height));
assert(configuration.height >= configuration.minimumHeight && configuration.height <= configuration.maximumHeight);

const user = {
  canSendAppContent: () => true,
  sendAppContent: content => { sentContent = content; },
  sendPrivateMessage: () => { throw new Error('Keine Fehlermeldung erwartet.'); }
};
assert.strictEqual(App._showUserPanel(user, { pageData: { initialView: 'living' } }), true);
assert.deepStrictEqual(createdFile, { assetPath: 'index.html', pageData: { initialView: 'living' } });
assert.strictEqual(createdHeight, 340);
assert.strictEqual(responsive, true);
assert(sentContent);

const existing = { getAppViewMode: () => 'Headerbar', getAppContent: () => ({ getHTMLFile: () => ({ getAssetPath: () => 'index.html' }) }) };
const existingUser = { getAppContentSession: () => existing, sendPrivateMessage: () => { throw new Error('Keine Fehlermeldung erwartet.'); } };
assert.strictEqual(App._showUserPanel(existingUser, { pageData: { initialView: 'living' } }), true);

App.headerbarConfiguration = Object.assign({}, configuration, { height: 501 });
assert.strictEqual(App._showUserPanel(user, { pageData: {} }), false);
