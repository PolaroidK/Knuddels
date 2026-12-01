// Dezente Weihnachtsdeko des Players: eine Lichterkette rundum, deren Birnen einzeln und
// zufällig langsam aufleuchten. Die Eckzweige liefert das Stylesheet. Geometrie und
// Zufallsfolge sind mit ChristmasLights.kt der App abgestimmt.
export const deckRadius = 24;

// Mulberry32: kleine, plattformgleich nachrechenbare Zufallsfolge.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// Jede Birne erhält einen eigenen Takt und Versatz; der Index zählt ab Mitte oben im Uhrzeigersinn.
export function twinkleTiming(index, lights) {
  const next = seededRandom(lights.seed + index * 7919);
  const [shortest, longest] = lights.periodMs;
  const period = Math.round(shortest + next() * (longest - shortest));
  return { period, delay: -Math.round(next() * period) };
}

function perimeterPoint(left, top, right, bottom, radius, distance) {
  const straightX = right - left - 2 * radius;
  const straightY = bottom - top - 2 * radius;
  const arc = Math.PI * radius / 2;
  const segments = [
    [straightX, t => [left + radius + t * straightX, top]],
    [arc, t => [right - radius + Math.sin(t * Math.PI / 2) * radius, top + radius - Math.cos(t * Math.PI / 2) * radius]],
    [straightY, t => [right, top + radius + t * straightY]],
    [arc, t => [right - radius + Math.cos(t * Math.PI / 2) * radius, bottom - radius + Math.sin(t * Math.PI / 2) * radius]],
    [straightX, t => [right - radius - t * straightX, bottom]],
    [arc, t => [left + radius - Math.sin(t * Math.PI / 2) * radius, bottom - radius + Math.cos(t * Math.PI / 2) * radius]],
    [straightY, t => [left, bottom - radius - t * straightY]],
    [arc, t => [left + radius - Math.cos(t * Math.PI / 2) * radius, top + radius - Math.sin(t * Math.PI / 2) * radius]],
  ];
  const total = segments.reduce((sum, [length]) => sum + length, 0);
  let rest = ((distance % total) + total) % total;
  for (const [length, point] of segments) {
    if (rest <= length && length > 0) return point(rest / length);
    rest -= length;
  }
  return segments[0][1](0);
}

// Birnen gleichmäßig auf einem abgerundeten Rechteck innerhalb der Player-Kante, beginnend oben mittig.
export function lightLayout(width, height, lights, compact, covered = []) {
  const bulbWidth = lights.bulb[compact ? 'compact' : 'wide'];
  // Oben und unten läuft das Kabel auf der Kante; seitlich so weit innen, dass die Birnen ganz auf dem Player hängen.
  const insetX = Math.max(lights.inset, bulbWidth / 2 + 1);
  const insetY = lights.inset;
  const radius = Math.max(0, deckRadius - insetX);
  const [left, top, right, bottom] = [insetX, insetY, width - insetX, height - insetY];
  const perimeter = 2 * (right - left - 2 * radius) + 2 * (bottom - top - 2 * radius) + 2 * Math.PI * radius;
  const spacing = lights.spacing[compact ? 'compact' : 'wide'];
  const count = Math.max(8, Math.round(perimeter / spacing));
  const start = (right - left - 2 * radius) / 2;
  const pointAt = distance => perimeterPoint(left, top, right, bottom, radius, start + distance);
  // Eine Birne ist frei, wenn sie das Grün der Ecken an keiner Stelle berührt.
  const free = distance => {
    const [x, y] = pointAt(distance);
    const box = [x - bulbWidth / 2, y - bulbWidth * .06, x + bulbWidth / 2, y + bulbWidth * lights.bulbAspect];
    return !covered.some(([l, t, r, b]) => box[0] < r && box[2] > l && box[1] < b && box[3] > t);
  };
  // Sichtbare Strecken entlang des Umfangs (ab oben Mitte, im Uhrzeigersinn).
  const intervals = [];
  let open = null;
  for (let distance = 0; distance < perimeter; distance += .5) {
    const visible = free(distance);
    if (visible && open === null) open = distance;
    if (!visible && open !== null) { intervals.push([open, distance - .5]); open = null; }
  }
  // Eine bis zum Ende sichtbare Strecke schließt am Umfang ab (sonst ginge sie verloren).
  if (open !== null) intervals.push([open, perimeter]);
  if (intervals.length > 1 && intervals[0][0] === 0 && intervals.at(-1)[1] >= perimeter - 1) {
    const last = intervals.pop();
    intervals[0][0] = last[0] - perimeter;
  }
  // Je Strecke gleichmäßig verteilt, mit je einer Birne direkt an beiden Enden am Grün.
  const places = [];
  if (!covered.length || (intervals.length === 1 && intervals[0][1] - intervals[0][0] >= perimeter - 1)) {
    for (let i = 0; i < count; i++) places.push(i * perimeter / count);
  } else {
    for (const [from, to] of intervals) {
      const length = to - from;
      const n = length < bulbWidth ? 1 : Math.max(2, Math.round(length / spacing) + 1);
      for (let i = 0; i < n; i++) places.push(n === 1 ? from + length / 2 : from + i * length / (n - 1));
    }
  }
  places.sort((p, q) => ((p % perimeter) + perimeter) % perimeter - ((q % perimeter) + perimeter) % perimeter);
  const bulbs = places.map((distance, index) => {
    const [x, y] = pointAt(distance);
    return { x, y, index, distance: ((distance % perimeter) + perimeter) % perimeter };
  });
  // Das Kabel verbindet alle Fassungen und läuft unter dem Grün in normalem Abstand weiter.
  const anchors = [...bulbs.map(bulb => bulb.distance)];
  for (let i = 0; i < count; i++) {
    const distance = i * perimeter / count;
    if (!bulbs.some(bulb => Math.abs(bulb.distance - distance) < spacing / 2 ||
      Math.abs(bulb.distance - distance) > perimeter - spacing / 2) && !free(distance)) anchors.push(distance);
  }
  anchors.sort((p, q) => p - q);
  const points = anchors.map(pointAt);
  // Das Kabel hängt zwischen den Fassungen leicht nach unten durch (quadratische Bögen).
  const spans = points.map((from, i) => {
    const to = points[(i + 1) % points.length];
    const control = [(from[0] + to[0]) / 2, Math.min((from[1] + to[1]) / 2 + lights.sag, height - 1)];
    return [from, control, to];
  });
  return { bulbs, spans, count };
}

// Legt das kachelbare Kabelfoto abschnittsweise entlang der Bögen; die Textur läuft fortlaufend weiter.
export function drawCable(context, spans, tile, thickness) {
  // Die Kachel enthält oben und unten je 12 % Rand um das eigentliche Kabel.
  const drawnHeight = thickness * 1.24;
  const scale = drawnHeight / tile.height;
  const tileLength = tile.width * scale;
  let travelled = 0;
  for (const [from, control, to] of spans) {
    const rough = Math.hypot(control[0] - from[0], control[1] - from[1]) + Math.hypot(to[0] - control[0], to[1] - control[1]);
    const steps = Math.max(2, Math.ceil(rough / 3));
    let previous = from;
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const point = [0, 1].map(k => (1 - t) ** 2 * from[k] + 2 * (1 - t) * t * control[k] + t ** 2 * to[k]);
      const length = Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      context.save();
      context.translate(previous[0], previous[1]);
      context.rotate(Math.atan2(point[1] - previous[1], point[0] - previous[0]));
      // Kleine Überlappung verhindert Haarlinien zwischen den Abschnitten.
      let drawn = 0;
      const total = length + .6;
      while (drawn < total) {
        const offset = (travelled + drawn) % tileLength;
        const chunk = Math.min(total - drawn, tileLength - offset);
        context.drawImage(tile, offset / scale, 0, chunk / scale, tile.height, drawn, -drawnHeight / 2, chunk, drawnHeight);
        drawn += chunk;
      }
      context.restore();
      travelled += length;
      previous = point;
    }
  }
}

// Dichtes Grün der Eckgirlande: oberer Arm und seitlicher Arm, je nach Ecke gespiegelt.
export function garlandCover([left, top, width, height], mirrored, flipped) {
  const arms = [[0, 0, 1, .4], [0, 0, .3, 1]];
  return arms.map(([x0, y0, x1, y1]) => {
    const [a, b] = mirrored ? [1 - x1, 1 - x0] : [x0, x1];
    const [c, d] = flipped ? [1 - y1, 1 - y0] : [y0, y1];
    return [left + a * width, top + c * height, left + b * width, top + d * height];
  });
}

// Dichtes Grün der unteren Eckzweige: der äußere, untere Teil des Motivs.
export function sprigCover([left, top, width, height], right) {
  const [a, b] = right ? [.12, 1] : [0, .88];
  return [[left + a * width, top + .15 * height, left + b * width, top + height]];
}

export function createChristmasLights(deck, onModel) {
  const lights = deck.querySelector('.seasonal-player-lights');
  const wire = deck.querySelector('.seasonal-light-wire');
  // Unten dürfen die Lampen unter den Zweigen durchlaufen; nur die oberen Girlanden decken ab.
  const corners = [...deck.querySelectorAll('.seasonal-garland-corner')];
  const mapUrl = new URL(wire.dataset.lightMap, document.baseURI);
  const cable = new Image();
  cable.src = new URL(wire.dataset.cable, document.baseURI).href;
  const cableReady = cable.decode().catch(() => console.warn('Das Kabel der Lichterkette konnte nicht geladen werden.'));
  let scene, loading, pending = false, paintedKey;

  function update() {
    if (!loading) {
      loading = fetch(mapUrl).then(response => {
        if (!response.ok) throw new Error('Die Weihnachtsbeleuchtung konnte nicht geladen werden.');
        return response.json();
      }).then(async model => {
        await cableReady;
        scene = model;
        onModel?.(model);
        update();
      }).catch(error => console.warn(error.message));
    }
    if (!scene || pending || !deck.clientWidth) return;
    pending = true;
    requestAnimationFrame(paint);
  }

  function paint() {
    pending = false;
    const width = deck.clientWidth;
    const height = deck.clientHeight;
    if (!width || !height) return;
    const compact = getComputedStyle(deck).getPropertyValue('--christmas-profile').trim() !== 'wide';
    const frame = deck.getBoundingClientRect();
    // Unter den Eckgirlanden bleiben die Birnen aus; das Kabel verschwindet dort unter dem Tannengrün.
    const covered = corners.flatMap(corner => {
      const box = corner.getBoundingClientRect();
      const area = [box.left - frame.left, box.top - frame.top, box.width, box.height];
      return corner.classList.contains('seasonal-sprig') ? sprigCover(area, corner.dataset.corner.includes('right'))
        : garlandCover(area, corner.dataset.corner.includes('right'), false);
    });
    const key = [width, height, compact, ...covered.flat().map(Math.round)].join('/');
    if (key === paintedKey && wire.dataset.ready === 'true') return;
    const { bulbs, spans } = lightLayout(width, height, scene.lights, compact, covered);
    const bulbWidth = scene.lights.bulb[compact ? 'compact' : 'wide'];
    const bulbHeight = bulbWidth * scene.lights.bulbAspect;
    const palette = scene.lights.colors;

    // Die Zeichenfläche ragt rundum über den Player hinaus, damit das Kabel an den Kanten nicht abreißt.
    const bleed = 8;
    const density = Math.min(devicePixelRatio || 1, 3);
    wire.style.inset = -bleed + 'px';
    wire.style.width = width + 2 * bleed + 'px';
    wire.style.height = height + 2 * bleed + 'px';
    wire.width = Math.ceil((width + 2 * bleed) * density);
    wire.height = Math.ceil((height + 2 * bleed) * density);
    const context = wire.getContext('2d');
    context.setTransform(density, 0, 0, density, bleed * density, bleed * density);
    context.imageSmoothingQuality = 'high';
    if (cable.naturalWidth) drawCable(context, spans, cable, scene.lights.cable[compact ? 'compact' : 'wide']);

    if (lights.children.length !== bulbs.length) {
      lights.replaceChildren(...bulbs.map(() => {
        const bulb = document.createElement('i');
        bulb.className = 'seasonal-bulb';
        const glow = document.createElement('b');
        glow.className = 'seasonal-glow';
        bulb.append(glow);
        return bulb;
      }));
    }
    // Die Birnen hängen mit der Fassung am Kabel senkrecht nach unten.
    bulbs.forEach(({ x, y, index }, i) => {
      const bulb = lights.children[i];
      const { period, delay } = twinkleTiming(index, scene.lights);
      bulb.dataset.index = index;
      // Die Farben wechseln entlang der Kette in fester Folge.
      bulb.dataset.color = palette[index % palette.length];
      bulb.style.setProperty('--twinkle-period', period + 'ms');
      bulb.style.setProperty('--twinkle-delay', delay + 'ms');
      Object.assign(bulb.style, {
        left: (x - bulbWidth / 2) + 'px', top: (y - bulbWidth * .06) + 'px',
        width: bulbWidth + 'px', height: bulbHeight + 'px',
      });
    });
    lights.style.setProperty('--bulb-dim', scene.lights.dim);
    lights.style.setProperty('--bulb-rest', scene.lights.rest);
    paintedKey = key;
    wire.dataset.ready = 'true';
  }

  return update;
}
