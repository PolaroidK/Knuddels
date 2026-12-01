// Bereitet die Fotos des Weihnachtsplayers für Web und Android auf.
// Quellen (freigestellt) und Ergebnisse liegen unter project/assets/backgrounds;
// danach prepare-assets.cjs ausführen. Das Kabel schneidet prepare-xmas-cable.cjs zu.
//
// - Tafel: genietete Metalltafel, auf ihren Inhalt beschnitten (breites Profil, 9-Slice)
//   und ein nietenfreier Ausschnitt für das hochformatige Handy-Profil.
// - Birnen: fünf Farben auf gemeinsamen Ausschnitt gebracht, je eine erzeugte Aus-Fassung.
// - Eckgirlande, Samtschleife, schmaler Kranz, untere Eckzweige und Geschenke in Arbeitsgröße.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const directory = path.resolve(__dirname, '../assets/backgrounds');
const colors = ['warmweiss', 'rot', 'gruen', 'bernstein', 'eisblau'];
const source = file => 'data:image/png;base64,' + fs.readFileSync(path.join(directory, file)).toString('base64');
const save = (file, url) => fs.writeFileSync(path.join(directory, file), Buffer.from(url.split(',')[1], 'base64'));

async function render(page, task, input) {
  return page.evaluate(async ({ task, input }) => {
    const load = async url => { const image = new Image(); image.src = url; await image.decode(); return image; };
    const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
    const crop = (image, [x, y, w, h], width, height = Math.round(width * h / w)) => {
      const target = canvas(width, height);
      const context = target.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, x, y, w, h, 0, 0, width, height);
      return target;
    };
    const image = await load(input.source);
    if (task === 'scale') return crop(image, input.rect, input.width).toDataURL('image/png');
    if (task === 'square') {
      // Auf ein Quadrat ergänzen, Motiv mittig.
      const side = Math.max(image.naturalWidth, image.naturalHeight);
      const square = canvas(side, side);
      square.getContext('2d').drawImage(image, (side - image.naturalWidth) / 2, (side - image.naturalHeight) / 2);
      return crop(square, [0, 0, side, side], input.width).toDataURL('image/png');
    }
    // Birne: An-Fassung zuschneiden, Aus-Fassung aus dem Foto ableiten.
    const lit = crop(image, input.rect, input.width);
    const dark = canvas(lit.width, lit.height);
    const context = dark.getContext('2d');
    context.drawImage(lit, 0, 0);
    const pixels = context.getImageData(0, 0, dark.width, dark.height);
    const d = pixels.data;
    const socket = Math.round(input.socket * dark.height);
    for (let y = socket; y < dark.height; y++) for (let x = 0; x < dark.width; x++) {
      const i = (y * dark.width + x) * 4;
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
      const light = (r + g + b) / 3;
      const saturation = Math.max(r, g, b) - Math.min(r, g, b);
      // Spiegelungen auf dem Glas bleiben, Glühfaden und Leuchten verschwinden: dunkles Farbglas.
      const keep = light > 215 && saturation < 45 ? .78 : .26;
      d[i] = r * keep; d[i + 1] = g * keep; d[i + 2] = b * keep;
      d[i + 3] = d[i + 3] * .94;
    }
    context.putImageData(pixels, 0, 0);
    return { on: lit.toDataURL('image/png'), off: dark.toDataURL('image/png') };
  }, { task, input });
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // Tafel: Inhalt 2163 × 440 bei (5, 139) im Foto; Arbeitsgröße 1600 px breit.
  save('xmas-tafel.png', await render(page, 'scale', { source: source('xmas-tafel-foto.png'), rect: [5, 139, 2163, 440], width: 1600 }));
  // Nietenfreier Ausschnitt zwischen zwei Nähten für das Handy-Profil.
  save('xmas-tafel-kompakt.png', await render(page, 'scale', { source: source('xmas-tafel-foto.png'), rect: [1330, 152, 320, 414], width: 320 }));
  // Birnen: gemeinsamer Ausschnitt aller fünf Farben, Fassung endet bei 34 % der Höhe.
  for (const color of colors) {
    const { on, off } = await render(page, 'bulb', { source: source(`xmas-birne-${color}-foto.png`), rect: [53, 22, 254, 356], width: 160, socket: .34 });
    save(`xmas-birne-${color}-an.png`, on);
    save(`xmas-birne-${color}-aus.png`, off);
  }
  save('xmas-eckgirlande.png', await render(page, 'scale', { source: source('xmas-eckgirlande-foto.png'), rect: [0, 0, 1381, 887], width: 760 }));
  save('xmas-schleife.png', await render(page, 'scale', { source: source('xmas-schleife-foto.png'), rect: [16, 16, 1222, 1222], width: 420 }));
  save('xmas-kranz-schmal.png', await render(page, 'square', { source: source('xmas-kranz-schmal-foto.png'), width: 512 }));
  // Zweige für die unteren Ecken: links mit dichtem Teil links, rechts mit dichtem Teil rechts.
  for (const side of ['links', 'rechts']) {
    const [width, height] = side === 'links' ? [817, 472] : [827, 481];
    save(`xmas-zweig-unten-${side}.png`, await render(page, 'scale', { source: source(`xmas-zweig-unten-${side}-foto.png`), rect: [0, 0, width, height], width: 480 }));
  }
  // Geschenke: auf ihren Inhalt beschnitten, Arbeitshöhe 180 px.
  const figures = {
    'geschenk-schneeflocken': [17, 21, 407, 472], 'geschenk-tannen': [16, 16, 388, 422],
    'geschenk-creme': [22, 14, 286, 327], 'geschenk-goldstreifen': [20, 19, 312, 379], 'geschenk-sterne': [15, 20, 228, 292],
  };
  for (const [name, rect] of Object.entries(figures)) {
    const height = 180;
    save(`xmas-${name}.png`, await render(page, 'scale', { source: source(`xmas-${name}-foto.png`), rect, width: Math.round(height * rect[2] / rect[3]) }));
  }
  await browser.close();
  console.log('Tafel, 10 Birnen, Eckgirlande, Schleife, Kranz, untere Zweige und Geschenke geschrieben.');
})();
