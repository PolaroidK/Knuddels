const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { removePath } = require('./removePath');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-preview-'));
try {
    const env = { ...process.env, EMULATOR_PREVIEW_ROOT: temporary };
    delete env.ELECTRON_RUN_AS_NODE;
    const result = spawnSync(require('electron'), [path.join(__dirname, 'capturePreview.js')], {
        env, windowsHide: true, stdio: 'inherit', timeout: 60000,
    });
    if (result.error) throw result.error;
    if (result.signal || result.status === null) throw new Error('Vorschauprozess wurde nicht erfolgreich beendet.');
    process.exitCode = result.status || 0;
} finally { removePath(temporary); }
