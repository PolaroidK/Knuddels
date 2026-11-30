const path = require('path');

function runtimeDataRoot(explicit, env = process.env) {
    // Der neue Name hat Vorrang. Der frühere Adaptername bleibt kompatibel.
    return explicit || env.EMULATOR_RUNTIME_DATA_ROOT || env.KNUDDELS_EMULATOR_DATA_DIR || path.join(__dirname, '..', 'data');
}

module.exports = { runtimeDataRoot };
