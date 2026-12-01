const fs = require('node:fs/promises');
const {setTimeout:delay} = require('node:timers/promises');

async function replaceFileAtomically(temporaryPath,targetPath) {
  for (let attempt=0;;attempt++) {
    try { return await fs.rename(temporaryPath,targetPath); }
    catch(error) {
      // Kurze Windows-Dateisperren begrenzt abwarten. Den bisherigen Bestand
      // niemals vor der atomaren Ersetzung löschen.
      if (attempt>=6 || !['EPERM','EACCES','EBUSY'].includes(error.code)) throw error;
      await delay(25*2**attempt);
    }
  }
}
module.exports={replaceFileAtomically};
