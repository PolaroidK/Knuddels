const fs = require('fs');
const path = require('path');

// electron-builder's bundled signing tools cannot be unpacked in this Windows
// profile because their archive contains macOS symlinks. Keep signing disabled
// for local builds, but still stamp the actual program EXE with our icon.
exports.default = async function setWindowsIcon(context) {
    if (context.electronPlatformName !== 'win32') return;
    const executable = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.exe');
    const icon = path.join(context.packager.projectDir, 'assets', 'emulator-icon.ico');
    if (!fs.existsSync(executable)) throw new Error('Programm-EXE für Icon fehlt: ' + executable);
    if (!fs.existsSync(icon)) throw new Error('Programm-Icon fehlt: ' + icon);
    const { rcedit } = await import('rcedit');
    const displayVersion = context.packager.appInfo.buildVersion;
    await rcedit(executable, {
        icon: icon,
        'file-version': displayVersion,
        'product-version': displayVersion,
        'version-string': {
            ProductName: 'K-UserAppEmulator',
            CompanyName: 'Solvex',
            FileDescription: 'K-UserAppEmulator',
            ProductVersion: displayVersion,
            FileVersion: displayVersion
        }
    });
};
