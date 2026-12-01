const { execFileSync } = require('node:child_process');
const path = require('node:path');
function recyclePath(target) {
  execFileSync('python', [path.join(__dirname, 'recycle_path.py'), path.resolve(target)], {
    stdio: 'inherit', windowsHide: true,
  });
}
module.exports = { recyclePath };
