const { execFileSync } = require('node:child_process');
const path = require('node:path');
// Gleiche Pfadprüfung wie remove_path.py; das Ziel wird direkt gelöscht.
function removePath(target) {
  execFileSync('python', [path.join(__dirname, 'remove_path.py'), path.resolve(target)], {
    stdio: 'inherit', windowsHide: true,
  });
}
module.exports = { removePath };
