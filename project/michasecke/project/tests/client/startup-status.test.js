'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const repositoryRoot = path.resolve(__dirname, '..', '..', '..');
const clientRoot = path.join(repositoryRoot, 'project', 'src', 'client');
const packageVersion = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'project', 'package.json'), 'utf8')).version.replace(/\.0$/, '');
const panelHtml = fs.readFileSync(path.join(clientRoot, 'index.html'), 'utf8');
const scripts = [...panelHtml.matchAll(/<script[^>]+src="([^"]+)"[^>]*>/g)];
assert(scripts.length > 0 && scripts.every(match => /\bdefer\b/.test(match[0])), 'Client-Skripte werden nicht vollständig geordnet verzögert geladen.');
assert.strictEqual(scripts[0][1], 'components/startup-status.js?v=' + packageVersion);
assert.strictEqual(scripts[1][1], 'app/module-loader.js?v=' + packageVersion);
assert(/class="startupStatus"/.test(panelHtml), 'Der statische Ladezustand fehlt.');

function createHarness() {
  let scheduled, retryHandler, reloads = 0, removed = 0;
  const viewRoot = { innerHTML: '', busy: '', setAttribute: function(name, value) { if (name === 'aria-busy') this.busy = value; } };
  const retryButton = { addEventListener: function(type, handler) { if (type === 'click') retryHandler = handler; } };
  const browser = {
    location: { reload: function() { reloads++; } },
    addEventListener: function(type, handler) { if (type === 'error') this.errorHandler = handler; },
    removeEventListener: function(type) { if (type === 'error') removed++; }
  };
  const context = {
    window: browser,
    document: { getElementById: function(id) { if (id === 'viewRoot') return viewRoot; if (id === 'startupRetry' && viewRoot.innerHTML) return retryButton; return null; } },
    setTimeout: function(handler, delay) { scheduled = { handler: handler, delay: delay }; return 7; },
    clearTimeout: function() {}
  };
  vm.runInNewContext(fs.readFileSync(path.join(clientRoot, 'components', 'startup-status.js'), 'utf8'), context);
  return { browser: browser, viewRoot: viewRoot, scheduled: scheduled, retry: function() { retryHandler(); }, reloads: function() { return reloads; }, removed: function() { return removed; } };
}

const failed = createHarness();
assert.strictEqual(failed.scheduled.delay, 12000);
failed.scheduled.handler();
assert(/Laden fehlgeschlagen/.test(failed.viewRoot.innerHTML));
assert.strictEqual(failed.viewRoot.busy, 'false');
failed.retry();
assert.strictEqual(failed.reloads(), 1);

const completed = createHarness();
completed.browser.MichaseckeStartup.complete();
completed.browser.errorHandler();
assert.strictEqual(completed.viewRoot.innerHTML, '');
assert.strictEqual(completed.viewRoot.busy, 'false');
assert.strictEqual(completed.removed(), 1);
