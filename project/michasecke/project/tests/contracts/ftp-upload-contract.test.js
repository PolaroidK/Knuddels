'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const upload = fs.readFileSync(path.join(root, 'tools', 'upload-ftp.ps1'), 'utf8');
const client = fs.readFileSync(path.join(root, 'tools', 'michasecke-ftp-client.ps1'), 'utf8');

assert(/\.michasecke-deploy-manifest\.json/.test(upload), 'Remote-Hashmanifest fehlt.');
assert(/--force-full/.test(upload) && /Kein verlässliches Remote-Manifest/.test(upload), 'Sicherer Vollspiegel-Rückfall fehlt.');
assert(/Get-MichaseckeFtpText/.test(upload), 'Remote-Manifest wird nicht direkt geladen.');
assert(/Remove-MichaseckeFtpFileIfPresent/.test(upload), 'Veraltete Dateien werden nicht gezielt gelöscht.');
assert(upload.indexOf('$regularUploads') < upload.indexOf('$activationUpload'), 'Aktivierungsdatei ist nicht getrennt.');
assert(upload.indexOf('foreach ($relativePath in $deletePaths)') < upload.indexOf('foreach ($relativePath in $activationUpload)'), 'Veraltete Dateien werden nicht vor app.config entfernt.');
assert(/KeepAlive\s*=\s*\$true/.test(client), 'FTP-Verbindungen werden nicht wiederverwendet.');
assert(/ConnectionGroupName\s*=\s*'MichaseckeIncrementalDeploy'/.test(client), 'Gemeinsame FTP-Verbindungsgruppe fehlt.');
assert(/Unsicherer relativer FTP-Pfad/.test(client), 'Relative Remote-Pfade werden nicht abgesichert.');
