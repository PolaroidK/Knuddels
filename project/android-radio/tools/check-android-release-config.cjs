const fs = require('node:fs');
const path = require('node:path');

function validateReleaseConfig(config) {
  if (config?.project_info?.project_id !== 'radio-mischwerk'
    || String(config?.project_info?.project_number) !== '164723186428') {
    throw new Error('Die Firebase-Konfiguration gehört nicht zum Radio-MischWerk-Projekt.');
  }
  const clients = Array.isArray(config.client) ? config.client.filter(client =>
    client?.client_info?.android_client_info?.package_name === 'de.solvex.radiomischwerk') : [];
  if (clients.length !== 1
    || clients[0].client_info.mobilesdk_app_id !== '1:164723186428:android:20f47a9c1389a032c35579') {
    throw new Error('Die freigegebene Radio-MischWerk-Android-App fehlt oder ist mehrdeutig.');
  }
  if (!Array.isArray(clients[0].api_key)
    || !clients[0].api_key.some(item => typeof item?.current_key === 'string' && item.current_key.trim())) {
    throw new Error('Der Firebase-Clientschlüssel für Radio MischWerk fehlt.');
  }
}

function checkFile(file) {
  if (!fs.existsSync(file)) {
    throw new Error('Für den vollständigen Android-Release fehlt android/google-services.json.');
  }
  let config;
  try { config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
  catch { throw new Error('Die Firebase-Konfiguration ist kein gültiges JSON.'); }
  validateReleaseConfig(config);
}

if (require.main === module) {
  try {
    checkFile(process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../android/google-services.json'));
    console.log('Firebase-Projekt und Android-App für den vollständigen Release geprüft.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { validateReleaseConfig, checkFile };
