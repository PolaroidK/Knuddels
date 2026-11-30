import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build, distributionFiles } from '../build.mjs';

const root = new URL('../src/', import.meta.url);
build({ check: true });
const clipboardCheck = spawnSync(process.execPath, [fileURLToPath(new URL('check-clipboard-toast.mjs', import.meta.url))], { stdio: 'inherit' });
if (clipboardCheck.error) throw clipboardCheck.error;
if (clipboardCheck.status !== 0) process.exit(clipboardCheck.status ?? 1);
const historyCheck = spawnSync(process.execPath, [fileURLToPath(new URL('check-ae-history.mjs', import.meta.url))], { stdio: 'inherit' });
if (historyCheck.error) throw historyCheck.error;
if (historyCheck.status !== 0) process.exit(historyCheck.status ?? 1);
const adminCommentCheck = spawnSync(process.execPath, [fileURLToPath(new URL('check-aet-admin-comment.mjs', import.meta.url))], { stdio: 'inherit' });
if (adminCommentCheck.error) throw adminCommentCheck.error;
if (adminCommentCheck.status !== 0) process.exit(adminCommentCheck.status ?? 1);
const emsControlCheck = spawnSync(process.execPath, [fileURLToPath(new URL('check-ems-control.mjs', import.meta.url))], { stdio: 'inherit' });
if (emsControlCheck.error) throw emsControlCheck.error;
if (emsControlCheck.status !== 0) process.exit(emsControlCheck.status ?? 1);
const emsCheck = spawnSync(process.execPath, [fileURLToPath(new URL('check-extended-ems.mjs', import.meta.url))], { stdio: 'inherit' });
if (emsCheck.error) throw emsCheck.error;
if (emsCheck.status !== 0) process.exit(emsCheck.status ?? 1);
for (const name of distributionFiles) {
  const result = spawnSync(process.execPath, ['--check', fileURLToPath(new URL(name, root))], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.log(`Syntax OK: ${name}`);
}
for (const name of ['Warntexts_default.json', 'settings.example.json']) {
  const data = JSON.parse(readFileSync(new URL(name, root), 'utf8'));
  if (name === 'settings.example.json' && data.deeplAPIKey) throw new Error('API-Schlüssel im Beispiel gefunden');
  console.log(`JSON OK: ${name}`);
}
