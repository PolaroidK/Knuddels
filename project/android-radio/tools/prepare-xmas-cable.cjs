// Schneidet aus dem Kabelfoto ein nahtlos kachelbares Stück mit ganzen Verdrillungen.
// Quelle: assets/backgrounds/xmas-kabel-foto.png (waagerechtes, freigestelltes Kabel).
// Ergebnis: assets/backgrounds/xmas-kabel.png; danach prepare-assets.cjs ausführen.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const directory = path.resolve(__dirname, '../assets/backgrounds');
const outputHeight = 48;
const twists = 4;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const source = 'data:image/png;base64,' + fs.readFileSync(path.join(directory, 'xmas-kabel-foto.png')).toString('base64');
  const result = await page.evaluate(async ({ source, outputHeight, twists }) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const d = context.getImageData(0, 0, width, height).data;
    // Kabelband: Zeilen mit deutlichem Deckungsanteil.
    let top = height, bottom = 0;
    for (let y = 0; y < height; y++) {
      let count = 0;
      for (let x = 0; x < width; x += 4) if (d[(y * width + x) * 4 + 3] > 40) count++;
      if (count > width / 12) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
    }
    // Länge einer Verdrillung per Autokorrelation des Helligkeitsprofils.
    const profile = [];
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = top; y < (top + bottom) / 2; y++) {
        const i = (y * width + x) * 4;
        sum += d[i + 3] * (d[i] + d[i + 1]);
      }
      profile.push(sum);
    }
    const mean = profile.reduce((a, b) => a + b) / width;
    const centered = profile.map(value => value - mean);
    let period = 0, best = -Infinity;
    for (let candidate = 40; candidate < width / 5; candidate++) {
      let score = 0;
      for (let x = 200; x < width - 400; x++) score += centered[x] * centered[x + candidate];
      if (score > best) { best = score; period = candidate; }
    }
    const span = period * twists;
    const start = Math.round((width - span) / 2);
    const margin = Math.round((bottom - top) * .12);
    const bandTop = top - margin;
    const bandHeight = bottom - top + 2 * margin;
    // Nahtprüfung: mittlere Abweichung zwischen erster und letzter Spalte des Ausschnitts.
    let seam = 0;
    for (let y = bandTop; y < bandTop + bandHeight; y++) {
      const a = (y * width + start) * 4;
      const b = (y * width + start + span) * 4;
      for (let k = 0; k < 4; k++) seam += Math.abs(d[a + k] - d[b + k]);
    }
    const target = document.createElement('canvas');
    target.height = outputHeight;
    target.width = Math.round(span * outputHeight / bandHeight);
    const small = target.getContext('2d');
    small.imageSmoothingQuality = 'high';
    small.drawImage(canvas, start, bandTop, span, bandHeight, 0, 0, target.width, target.height);
    return { url: target.toDataURL('image/png'), period, seam: seam / (bandHeight * 4), size: [target.width, target.height] };
  }, { source, outputHeight, twists });
  fs.writeFileSync(path.join(directory, 'xmas-kabel.png'), Buffer.from(result.url.split(',')[1], 'base64'));
  await browser.close();
  console.log(`xmas-kabel.png: ${result.size.join(' × ')} px, Verdrillung ${result.period} px, Nahtabweichung ${result.seam.toFixed(1)}.`);
})();
