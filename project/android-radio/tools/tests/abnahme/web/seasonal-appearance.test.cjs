const { test, expect } = require('../../hilfen/browser.cjs');
const { editorFixture, login } = require('../../hilfen/editor.fixture.cjs');

async function mockAudio(page, confirmOnPlay = true) {
  await page.addInitScript(autoConfirm => {
    window.testPlayback = { instances: 0, plays: 0, pauses: 0 };
    window.Audio = class extends EventTarget {
      constructor() {
        super(); window.testPlayback.instances++; window.testAudio = this;
        this.paused = true; this.volume = .1; this.attributes = {};
      }
      getAttribute(name) { return this.attributes[name] || null; }
      setAttribute(name, value) { this.attributes[name] = value; }
      removeAttribute(name) { delete this.attributes[name]; }
      load() {}
      play() {
        window.testPlayback.plays++; this.paused = false;
        if (autoConfirm) this.dispatchEvent(new Event('playing'));
        return Promise.resolve();
      }
      pause() { window.testPlayback.pauses++; this.paused = true; this.dispatchEvent(new Event('pause')); }
    };
  }, confirmOnPlay);
}

async function openPage(page, route) {
  const menu = page.locator('#menu-toggle');
  if (await menu.isVisible() && (await menu.getAttribute('aria-expanded')) === 'false') await menu.click();
  await page.locator(`#site-nav [data-page-link="${route}"]`).click();
}

test('Die lokale Weihnachtsvorschau schaltet Player und Startseite ohne Seitenwechsel um', async ({ page }, testInfo) => {
  await mockAudio(page);
  await page.goto('/preview/');
  await expect(page.locator('body')).not.toHaveAttribute('inert', '');
  await expect(page.locator('#designs-link')).toBeHidden();
  await page.locator('.play-button').click();
  await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing', 'true');
  const drawer = page.locator('#editor-drawer');
  await page.keyboard.press('Control+Backquote');
  await expect(drawer).toHaveAttribute('aria-hidden', 'false');
  await page.locator('[data-preview-role="admin"]').click();
  await expect(page.locator('#drawer-account')).not.toHaveAttribute('hidden', '');
  await expect(drawer).toHaveAttribute('aria-hidden', 'true');
  await expect(drawer.locator('#seasonal-appearance')).toHaveCount(0);
  await openPage(page, 'designs');
  await expect(page.locator('#designs-link')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#seasonal-settings')).toBeVisible();
  await page.locator('#seasonal-appearance').check();
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'christmas');
  await expect(page.locator('.radio-shell [data-page-link="sendeplan"], .radio-shell [data-page-link="wunschbox"]')).toHaveCount(0);
  await openPage(page, 'start');
  const bulb = page.locator('.seasonal-glow').first();
  await expect(bulb).toHaveCSS('opacity', '0.82');
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('radio:current-track', {
      detail: { source: 'statistics', available: true, title: 'Jump', artist: 'Van Halen' },
    }));
    document.querySelector('#station-topic').textContent = 'MischWerk Radio Show';
    document.querySelector('#station-mode').textContent = 'MischWerk am Pult';
  });
  await expect(page.locator('.seasonal-light-wire')).toBeVisible();
  await expect(page.locator('.seasonal-player-lights')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('weihnachtsmodus.png'), fullPage: true });
  await page.locator('.radio-shell').screenshot({ path: testInfo.outputPath('player.png') });
  await openPage(page, 'designs');
  await page.locator('#seasonal-appearance').uncheck();
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'standard');
  await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing', 'true');
  expect(await page.evaluate(() => window.testPlayback)).toEqual({ instances: 1, plays: 1, pauses: 0 });
  await page.locator('#seasonal-appearance').check();
  await page.locator('.play-button').click();
  await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing', 'false');
  await expect(bulb).toHaveCSS('opacity', '0');
});

test('Der lokale Vorschau-Link öffnet direkt den Weihnachtsmodus', async ({ page }) => {
  await page.goto('/preview/?appearance=christmas');
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'christmas');
  await expect(page.locator('.seasonal-light-wire')).toBeVisible();
});

test('Start passt bei üblichen Fenstergrößen ohne unnötigen Seitenlauf', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die Matrix enthält auch schmale Fenster.');
  await mockAudio(page);
  for (const appearance of ['standard', 'christmas']) {
    await page.goto(`/preview/?appearance=${appearance}`);
    await expect(page.locator('html')).toHaveAttribute('data-appearance', appearance);
    for (const [width, height] of [[390,844], [1093,800], [1440,900], [1920,911]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
        { message: `${appearance}: ${width} × ${height}` }).toBeLessThanOrEqual(1);
      const stage = await page.locator('.hero-stage').boundingBox();
      expect(stage.width).toBeGreaterThan(140);
      expect(stage.y + stage.height).toBeLessThanOrEqual(height + 1);
      if (appearance === 'christmas' && width === 1093) {
        const deck = await page.locator('.radio-deck').boundingBox();
        const play = await page.locator('.play-button').boundingBox();
        expect(deck.width).toBeGreaterThan(900);
        expect(deck.height).toBeLessThan(220);
        expect(Math.abs(play.x + play.width / 2 - (deck.x + deck.width / 2))).toBeLessThan(2);
      }
    }
  }
});

test('Saisonaler Markenkopf lässt Wortmarke und Navigation frei', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die Matrix enthält auch das Handyprofil.');
  await page.goto('/preview/?appearance=christmas');
  await expect(page.locator('.seasonal-header-decoration')).toHaveCount(0);
  for (const width of [280, 320, 390, 600, 900, 1180, 1440, 1645, 3440]) {
    await page.setViewportSize({ width, height: 860 });
    const position = await page.locator('.topbar').evaluate(header => {
      const brand = header.querySelector('.wordmark').getBoundingClientRect();
      const nav = header.querySelector('.nav').getBoundingClientRect();
      const menu = header.querySelector('#menu-toggle').getBoundingClientRect();
      return { gap: (menu.width ? menu : nav).left - brand.right,
        scrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    expect(position.gap, 'Abstand zur Navigation bei ' + width + ' px').toBeGreaterThanOrEqual(8);
    expect(position.scrollsSideways).toBe(false);
  }
  await page.setViewportSize({ width: 390, height: 860 });
  await page.getByRole('button', { name: 'Menü öffnen' }).click();
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Sendeplan' })).toBeVisible();
});

test('Schneefall bewegt sich im Hintergrund und ruht bei reduzierter Bewegung', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/preview/?appearance=christmas');
  const snow = page.locator('.christmas-snowfall');
  await expect(snow).toBeVisible();
  await expect(snow).toHaveCSS('pointer-events', 'none');
  const frame = () => snow.evaluate(canvas => canvas.toDataURL());
  await page.clock.runFor(300);
  await expect(page.locator('.seasonal-light-wire')).toHaveAttribute('data-ready', 'true');
  const first = await frame();
  await page.clock.runFor(850);
  expect(await frame()).not.toBe(first);
  await page.screenshot({ path: testInfo.outputPath('schneefall.png') });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(frame).not.toBe(first);
  await page.clock.runFor(100);
  const still = await frame();
  await page.clock.runFor(1200);
  expect(await frame()).toBe(still);
  await page.goto('/preview/?appearance=standard');
  await expect(snow).toBeHidden();
});

test('Weihnachtsoptik erreicht Unterseiten, Konto und Dialoge live', async ({ page, context }, testInfo) => {
  test.setTimeout(40_000);
  const fixture = await editorFixture(context);
  await mockAudio(page);
  await page.goto('/preview/?firebase=live#sendeplan');
  await expect(page.locator('.schedule-topic').filter({ hasText: 'Musik am Mittag' })).toBeVisible();
  const originalWeek = await page.locator('#week-title').textContent();
  await page.locator('.play-button').click();

  await page.waitForFunction(() => typeof window.inlineAppearanceSignal === 'function');
  await page.evaluate(() => window.inlineAppearanceSignal('christmas'));
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-appearance', 'christmas');
  await expect(page.locator('#week-title')).toHaveText(originalWeek);
  await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 16, 16)');
  await expect(page.locator('.week-switch').first()).toHaveCSS('border-top-color', 'rgb(129, 97, 61)');

  async function verifyPage(id) {
    const view = page.locator(`#page-${id}`);
    await expect(view).toBeVisible();
    await expect(view.locator('h2').first()).toHaveCSS('color', 'rgb(255, 211, 127)');
    await expect.poll(() => page.locator('main').evaluate(main => getComputedStyle(main, '::after').borderImageSource))
      .toContain('christmas-page-snow.png');
    expect(await html.evaluate(element => element.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`weihnachten-${id}.png`), fullPage: true });
  }

  await verifyPage('sendeplan');
  await page.locator('#day-next').click();
  await expect(page.locator('.schedule-topic').filter({ hasText: 'Musik am Mittag' })).toHaveCount(0);
  await page.locator('#day-previous').click();
  await expect(page.locator('.schedule-topic').filter({ hasText: 'Musik am Mittag' })).toBeVisible();

  for (const id of ['team', 'wunschbox', 'historie', 'hoerercharts']) {
    await openPage(page, id);
    if (id === 'team') await expect(page.locator('.team-card').first()).toBeVisible();
    if (id === 'wunschbox') await expect(page.locator('.wishbox-form input').first()).toHaveCSS('background-color', 'rgb(16, 16, 16)');
    await verifyPage(id);
  }
  await openPage(page, 'team');
  await page.locator('.team-card').first().click();
  await expect(page.locator('#team-profile-dialog')).toHaveCSS('border-top-color', 'rgb(129, 97, 61)');
  await page.locator('#team-profile-close').click();

  await login(page);
  for (const id of ['auswertung', 'designs']) {
    await openPage(page, id);
    await verifyPage(id);
  }
  await page.keyboard.press('Control+Backquote');
  await expect(page.locator('#editor-drawer')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#editor-drawer')).toHaveCSS('border-left-color', 'rgb(129, 97, 61)');
  await page.keyboard.press('Control+Backquote');

  await page.evaluate(() => window.inlineAppearanceSignal('standard'));
  await expect(html).toHaveAttribute('data-appearance', 'standard');
  await expect(page.locator('#page-designs')).toBeVisible();
  await expect.poll(() => page.locator('main').evaluate(main => getComputedStyle(main, '::after').borderImageSource))
    .toBe('none');
  expect(await page.evaluate(() => window.testPlayback)).toEqual({ instances: 1, plays: 1, pauses: 0 });
  expect(fixture.writes).toEqual([]);
  fixture.verify();
});

test('Der Schneeabschluss spannt sich mit proportionalen Eckmotiven über die volle Seitenbreite', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die Größenmatrix enthält bereits schmale Ansichten.');
  const fixture = await editorFixture(context);
  await page.goto('/preview/?firebase=live#team');
  await page.waitForFunction(() => typeof window.inlineAppearanceSignal === 'function');
  await page.evaluate(() => window.inlineAppearanceSignal('christmas'));
  await expect(page.locator('.team-card').first()).toBeVisible();

  for (const [width, height] of [[360, 760], [768, 1024], [1440, 900], [1920, 900], [3440, 1440], [5120, 1080]]) {
    await page.setViewportSize({ width, height });
    const footer = await page.locator('main').evaluate(main => {
      const style = getComputedStyle(main, '::after');
      const rect = main.getBoundingClientRect();
      const height = parseFloat(style.blockSize);
      const corner = parseFloat(style.borderImageWidth.split(' ')[1]);
      return {
        image: style.borderImageSource, slice: parseFloat(style.borderImageSlice.split(' ')[1]),
        width: parseFloat(style.inlineSize), available: document.body.clientWidth,
        corner, height, left: rect.left,
        position: style.position, bottom: parseFloat(style.bottom),
        fits: document.documentElement.scrollWidth <= innerWidth,
      };
    });
    expect(footer.image).toContain('christmas-page-snow.png');
    expect(footer.width).toBe(footer.available);
    expect(footer.left).toBe(0);
    expect(footer.slice).toBeCloseTo(100 / 3, 3);
    expect(footer.corner).toBeCloseTo(footer.height, 1);
    expect(footer.width - 2 * footer.corner).toBeGreaterThan(0);
    expect({ width, position: footer.position, bottom: footer.bottom, fits: footer.fits }).toEqual({ width, position: 'absolute', bottom: 0, fits: true });
    if ([360, 1920, 3440].includes(width)) {
      await page.screenshot({ path: testInfo.outputPath(`schneeabschluss-${width}.png`), fullPage: true });
    }
  }
  fixture.verify();
});

test('Lichterkette funkelt zufällig, langsam und nur während der Wiedergabe', async ({ page, context }, testInfo) => {
  const width = testInfo.project.name === 'desktop' ? 1645 : 390;
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mockAudio(page, false);
  const fixture = await editorFixture(context);
  await page.goto('/preview/?firebase=live');
  await page.waitForFunction(() => typeof window.inlineAppearanceSignal === 'function');
  await page.evaluate(() => window.inlineAppearanceSignal('christmas'));
  const bulbs = page.locator('.seasonal-bulb');
  const glows = page.locator('.seasonal-glow');
  const play = page.locator('.play-button');
  const cable = page.locator('.seasonal-light-wire');
  await expect(bulbs.first()).toBeVisible();
  await expect(cable).toHaveAttribute('data-ready', 'true');
  // Genietete Metalltafel: breit als 9-Slice, am Handy als nietenfreier Ausschnitt.
  const face = await page.locator('.seasonal-player-face').evaluate(node => {
    const style = getComputedStyle(node);
    return style.borderImageSource + ' ' + style.backgroundImage;
  });
  expect(face).toMatch(testInfo.project.name === 'desktop' ? /xmas-tafel\.png/ : /xmas-tafel-kompakt\.png/);
  await expect(page.locator('.seasonal-player-snow')).toBeVisible();
  await expect(page.locator('.seasonal-player-floor')).toHaveCSS('background-image', /xmas-snow\.png/);
  // Oben links und rechts Girlande mit Samtschleife, unten links und rechts eigene Zweige.
  await expect(page.locator('.seasonal-garland-corner')).toHaveCount(2);
  await expect(page.locator('.seasonal-bow')).toHaveCount(2);
  await expect(page.locator('.seasonal-sprig[data-corner="bottom-left"]')).toHaveCSS('background-image', /xmas-zweig-unten-links\.png/);
  await expect(page.locator('.seasonal-sprig[data-corner="bottom-right"]')).toHaveCSS('background-image', /xmas-zweig-unten-rechts\.png/);
  await expect(page.locator('.seasonal-garland-corner[data-corner="top-right"]')).toHaveCSS('transform', /^matrix\(-1, /);
  const ring = () => play.evaluate(button => {
    const style = getComputedStyle(button, '::after');
    return { image: style.backgroundImage, light: style.filter };
  });
  const idleRing = await ring();
  expect(idleRing.image).toContain('xmas-kranz-schmal.png');
  expect(idleRing.light).toBe('none');
  const docSize = () => page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
  const idleSize = await docSize();

  // Fotografierte Birnen: aus als Grundbild, an als Leuchtschicht darüber.
  // Fünf Glasfarben in fester Folge entlang der Kette.
  const colors = ['warmweiss', 'rot', 'gruen', 'bernstein', 'eisblau'];
  expect(await bulbs.evaluateAll((nodes, palette) => nodes.every(node => {
    const color = palette[Number(node.dataset.index) % palette.length];
    return node.dataset.color === color && getComputedStyle(node).backgroundImage.includes(`xmas-birne-${color}-aus.png`) &&
      getComputedStyle(node.firstElementChild).backgroundImage.includes(`xmas-birne-${color}-an.png`);
  }), colors)).toBe(true);
  // Das Kabelfoto liegt rundum, die Mitte bleibt frei.
  const painted = await cable.evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const hit = (x, y, w, h) => ctx.getImageData(x, y, w, h).data.some((value, i) => i % 4 === 3 && value > 40);
    return [hit(width / 3, 0, width / 3, height / 8), hit(width / 3, height * 7 / 8, width / 3, height / 8),
      hit(0, height / 3, width / 8, height / 3), hit(width * 7 / 8, height / 3, width / 8, height / 3), !hit(width / 2, height / 2, 2, 2)];
  });
  expect(painted).toEqual([true, true, true, true, true]);

  async function assertUnlit() {
    expect(await glows.evaluateAll(nodes => nodes.every(node => !node.getAnimations().length &&
      getComputedStyle(node).opacity === '0'))).toBe(true);
  }
  const emit = event => page.evaluate(type => window.testAudio.dispatchEvent(new Event(type)), event);
  await assertUnlit();
  await play.click();
  await assertUnlit();
  expect(await ring()).toEqual(idleRing);
  await emit('playing');
  await expect(glows.first()).toHaveCSS('animation-name', 'christmas-twinkle');
  expect(await ring()).toEqual(idleRing);
  await expect(play.locator('svg')).toHaveCSS('filter', /drop-shadow/);
  expect(await docSize()).toEqual(idleSize);

  // Jede Birne hat ihren eigenen, festen Zufallstakt aus der gemeinsamen Szenendatei.
  const timing = await glows.evaluateAll(async nodes => {
    const { twinkleTiming } = await import('./xmas-frame.js');
    const scene = await (await fetch('./assets/xmas-player.json')).json();
    window.firstSeasonalGlow = nodes[0];
    window.firstSeasonalAnimation = nodes[0].getAnimations()[0];
    return nodes.map(node => {
      const animation = node.getAnimations()[0];
      const expected = twinkleTiming(Number(node.parentElement.dataset.index), scene.lights);
      const { duration, delay } = animation.effect.getTiming();
      return { duration, delay, expected, keys: [...new Set(animation.effect.getKeyframes().flatMap(Object.keys))] };
    });
  });
  for (const { duration, delay, expected, keys } of timing) {
    expect(duration).toBeCloseTo(expected.period, 6);
    expect(delay).toBeCloseTo(expected.delay, 6);
    expect(duration).toBeGreaterThanOrEqual(6200);
    expect(duration).toBeLessThanOrEqual(11400);
    expect(keys.filter(key => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))).toEqual(['opacity']);
  }
  expect(new Set(timing.map(entry => entry.duration)).size).toBeGreaterThan(timing.length * .6);
  // Die Fassungen folgen im Uhrzeigersinn ab Mitte oben.
  const signedArea = await bulbs.evaluateAll(nodes => nodes.reduce((area, node, index) => {
    const next = nodes[(index + 1) % nodes.length];
    return area + parseFloat(node.style.left) * parseFloat(next.style.top) - parseFloat(next.style.left) * parseFloat(node.style.top);
  }, 0));
  expect(signedArea).toBeGreaterThan(0);

  await page.setViewportSize({ width: width + 1, height: 844 });
  await page.setViewportSize({ width, height: 844 });
  expect(await glows.first().evaluate(node => window.firstSeasonalGlow === node &&
    window.firstSeasonalAnimation === node.getAnimations()[0])).toBe(true);

  async function seek(time) {
    return glows.evaluateAll(async (nodes, position) => {
      const animations = nodes.map(node => node.getAnimations()[0]);
      animations.forEach(animation => animation.pause());
      await Promise.all(animations.map(animation => animation.ready));
      for (const animation of animations) animation.currentTime = position;
      return nodes.map(node => Number(getComputedStyle(node).opacity));
    }, time);
  }
  // Immer nur einzelne, wechselnde Birnen leuchten hell auf; die übrigen glimmen.
  const moments = [];
  for (let time = 0; time < 12_000; time += 1500) {
    const values = await seek(time);
    moments.push(values);
    const bright = values.filter(value => value > .8).length;
    expect(bright).toBeLessThan(values.length * .4);
    // Außerhalb ihres Aufleuchtens ist eine Birne ganz dunkel.
    expect(Math.min(...values)).toBeCloseTo(0, 2);
    await page.screenshot({ path: testInfo.outputPath(`lichterkette-${width}-${time}ms.png`) });
  }
  // Bei wenigen Birnen darf es vereinzelt einen Moment ohne helle Birne geben, aber nicht häufiger.
  expect(moments.filter(values => values.some(value => value > .8)).length).toBeGreaterThanOrEqual(moments.length - 2);
  const brightest = moments.map(values => values.indexOf(Math.max(...values)));
  expect(new Set(brightest).size).toBeGreaterThan(3);

  await emit('waiting');
  await assertUnlit();
  expect(await ring()).toEqual(idleRing);
  await emit('playing');
  await expect(glows.first()).toHaveCSS('animation-name', 'christmas-twinkle');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await glows.evaluateAll(nodes => nodes.every(node => !node.getAnimations().length &&
    getComputedStyle(node).opacity === '0.82'))).toBe(true);
  await emit('error');
  await assertUnlit();
  await play.click();
  await assertUnlit();
  await emit('playing');
  await play.click();
  await assertUnlit();
  fixture.verify();
});

for (const appearance of ['standard', 'christmas']) {
test(`Die Bühne bleibt im Modus ${appearance} auch im flachen Fenster groß und vom Text getrennt`, async ({ page }, testInfo) => {
  const desktop = testInfo.project.name === 'desktop';
  if (desktop) await page.setViewportSize({ width: 1920, height: 620 });
  await page.goto(`/preview/?appearance=${appearance}`);
  const hero = page.locator('#start');
  const stage = hero.locator('.hero-stage');
  const copy = hero.locator('.hero-copy');
  await expect(page.locator('html')).toHaveAttribute('data-appearance', appearance);
  await expect(stage).toBeVisible();
  if (appearance === 'christmas') await expect(stage).toHaveCSS('background-image', /designs-weihnachten\.webp/);
  else await expect(stage.locator('img')).toHaveAttribute('src', 'assets/homepage-stage-readable.png');
  await page.evaluate(async () => {
    await document.fonts.ready;
    const picture = new Image();
    picture.src = './assets/designs-weihnachten.webp';
    await picture.decode();
  });
  const [heroBox, stageBox, copyBox] = await Promise.all(
    [hero, stage, copy].map(locator => locator.boundingBox())
  );
  expect(stageBox.width / stageBox.height).toBeCloseTo(appearance === 'christmas' ? 1672 / 941 : 1609 / 977, 2);
  if (appearance === 'christmas') {
    await expect(stage.locator('.stage-illustration')).toBeHidden();
  }
  if (desktop) {
    expect(stageBox.width).toBeGreaterThan(200);
    expect(stageBox.x).toBeGreaterThan(copyBox.x + copyBox.width);
    expect(Math.abs(stageBox.x + stageBox.width - (heroBox.x + heroBox.width))).toBeLessThanOrEqual(1);
  } else {
    expect(stageBox.width).toBeLessThanOrEqual(heroBox.width);
    expect(stageBox.y).toBeGreaterThan(copyBox.y + copyBox.height);
  }
  await hero.screenshot({ path: testInfo.outputPath(`buehne-${appearance}.png`) });
});
}

function paintedCable(page) {
  return page.locator('.seasonal-light-wire').evaluate(canvas => {
    const { width, height } = canvas;
    const context = canvas.getContext('2d');
    const hasAlpha = (x, y, w, h) => context.getImageData(x, y, w, h).data.some((value, index) => index % 4 === 3 && value > 40);
    return hasAlpha(width / 3, 0, width / 3, height / 6) && hasAlpha(width / 3, height * 5 / 6, width / 3, height / 6);
  });
}

test('Die Lichterkette steht nach 20 Neuladungen vollständig', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die gemeldete Störung trat bei 1440 Pixeln auf.');
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 1440, height: 860 });
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.goto('/preview/?appearance=christmas', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.seasonal-light-wire')).toHaveAttribute('data-ready', 'true');
    expect(await paintedCable(page), 'sichtbares Kabel bei Abruf ' + (attempt + 1)).toBe(true);
    expect(await page.locator('.seasonal-bulb').count(), 'Birnen bei Abruf ' + (attempt + 1)).toBeGreaterThan(20);
  }
});

test('Lichterkette und Eckzweige lassen Logos, Texte und Bedienflächen bei schmalen und breiten Ansichten frei', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Die Matrix prüft beide Raster.');
  // Synthetischer Senderstand statt Live-Metadaten: Ein langer Titel braucht in jedem Raster
  // mehrere Zeilen und prüft so den ungünstigsten Fall unabhängig von der Uhrzeit.
  const title = 'Synthetischer Wintertitel (Lange Fassung)';
  await page.route('https://mischwerk.sp.radio.fm/statistics?json=1', route => route.fulfill({ json: {
    totalstreams: 1, activestreams: 1, streams: [{ id: 1, streamstatus: 1, backupstatus: 0, streampath: '/stream',
      serverurl: 'https://mischwerk.spcast.eu', servertitle: 'MischWerk', songtitle: 'Synthetische Band - ' + title }] } }));
  await mockAudio(page);
  await page.goto('/preview/?appearance=christmas');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.play-button').click();
  await expect(page.locator('#track-title:not([data-placeholder])')).toHaveText(title);
  for (const width of [2560, 1920, 1645, 1440, 1380, 1360, 1320, 1310, 1300, 1180, 900, 600, 390]) {
    await page.setViewportSize({ width, height: 860 });
    await expect.poll(() => page.locator('.radio-deck').evaluate(deck => {
      const canvas = deck.querySelector('.seasonal-light-wire');
      return canvas.dataset.ready === 'true' &&
        canvas.width === Math.ceil((deck.clientWidth + 16) * Math.min(devicePixelRatio, 3));
    })).toBe(true);
    const result = await page.locator('.radio-deck').evaluate(async deck => {
      const frame = deck.getBoundingClientRect();
      const canvas = deck.querySelector('.seasonal-light-wire');
      const density = canvas.width / canvas.getBoundingClientRect().width;
      const context = canvas.getContext('2d');
      // Jedes Eckmotiv mit seinem eigenen Bild und seiner Spiegelung (Girlanden, Schleifen, Zweige).
      const corners = await Promise.all([...deck.querySelectorAll('.seasonal-corner')].map(async corner => {
        const style = getComputedStyle(corner);
        const image = new Image();
        image.src = style.backgroundImage.slice(5, -2);
        await image.decode();
        const probe = document.createElement('canvas');
        probe.width = image.naturalWidth;
        probe.height = image.naturalHeight;
        const probeContext = probe.getContext('2d');
        probeContext.drawImage(image, 0, 0);
        return { box: corner.getBoundingClientRect(), mirrored: style.transform.startsWith('matrix(-1'),
          probe, alpha: probeContext.getImageData(0, 0, probe.width, probe.height).data };
      }));
      const bulbs = [...deck.querySelectorAll('.seasonal-bulb')].map(bulb => bulb.getBoundingClientRect());
      // Logos zählen nur mit ihren sichtbaren Pixeln (object-fit: contain), nicht mit dem leeren Rand.
      const opacityAt = async img => {
        const sample = document.createElement('canvas');
        sample.width = img.naturalWidth;
        sample.height = img.naturalHeight;
        const sampleContext = sample.getContext('2d');
        sampleContext.drawImage(img, 0, 0);
        const alpha = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
        const box = img.getBoundingClientRect();
        const scale = Math.min(box.width / sample.width, box.height / sample.height);
        // object-position bestimmt, wo das eingepasste Bild im Element liegt.
        const [posX, posY] = getComputedStyle(img).objectPosition.split(' ').map(value => parseFloat(value) / 100);
        const left = box.left + (box.width - sample.width * scale) * posX;
        const top = box.top + (box.height - sample.height * scale) * posY;
        return (x, y) => {
          const sx = Math.floor((x - left) / scale);
          const sy = Math.floor((y - top) / scale);
          return sx >= 0 && sy >= 0 && sx < sample.width && sy < sample.height && alpha[(sy * sample.width + sx) * 4 + 3] > 32;
        };
      };
      const overlap = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
      const collisions = [];
      // Texte zählen mit ihren tatsächlich gesetzten Zeilen, nicht mit dem spaltenbreiten Textfeld.
      const zones = [];
      for (const node of deck.querySelectorAll('.brand-mark img, .radio-listener-brand img, .play-button, .now-playing p, .show-context p, .volume-control')) {
        if (node.tagName !== 'P') { zones.push([node, node.getBoundingClientRect()]); continue; }
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) zones.push([node, line]);
      }
      for (const [node, box] of zones) {
        if (!box.width || !box.height) continue;
        const name = node.id || node.className || node.alt || 'Radio-Logo';
        const visible = node.tagName === 'IMG' ? await opacityAt(node) : () => true;
        if (bulbs.some(bulb => overlap(bulb, box))) collisions.push('Birne/' + name);
        // Kabel: deckende Pixel der Zeichenfläche innerhalb des Elements.
        const x = Math.ceil((box.left - canvas.getBoundingClientRect().left) * density);
        const y = Math.ceil((box.top - canvas.getBoundingClientRect().top) * density);
        const w = Math.floor(box.width * density) - 2;
        const h = Math.floor(box.height * density) - 2;
        if (w > 0 && h > 0 && context.getImageData(x, y, w, h).data.some((value, index) => index % 4 === 3 && value > 32)) {
          collisions.push('Kabel/' + name);
        }
        // Eckzweige: deckende Pixel des Motivs innerhalb des Elements.
        for (const { box: corner, mirrored, probe, alpha: branchAlpha } of corners) {
          const left = Math.max(corner.left, box.left), right = Math.min(corner.right, box.right);
          const top = Math.max(corner.top, box.top), bottom = Math.min(corner.bottom, box.bottom);
          let hit = false;
          for (let py = Math.ceil(top); py < bottom && !hit; py++) for (let px = Math.ceil(left); px < right && !hit; px++) {
            const u = (px - corner.left) / corner.width;
            const sx = Math.min(probe.width - 1, Math.floor((mirrored ? 1 - u : u) * probe.width));
            const sy = Math.min(probe.height - 1, Math.floor((py - corner.top) / corner.height * probe.height));
            hit = branchAlpha[(sy * probe.width + sx) * 4 + 3] > 32 && visible(px + .5, py + .5);
          }
          if (hit) collisions.push('Zweig/' + name);
        }
      }
      // Girlanden, Schleifen und Zweige liegen vollständig auf dem Player.
      const outside = [...deck.querySelectorAll('.seasonal-corner')].filter(corner => {
        const box = corner.getBoundingClientRect();
        if (!box.width || !box.height) return false;
        return box.left < frame.left - 1 || box.right > frame.right + 1 || box.top < frame.top - 1 || box.bottom > frame.bottom + 1;
      }).map(corner => corner.className.replace('seasonal-corner ', '') + '/' + corner.dataset.corner);
      // Girlanden und Zweige sitzen bündig in ihrer Ecke.
      const offCorner = [...deck.querySelectorAll('.seasonal-garland-corner, .seasonal-sprig')].filter(corner => {
        const box = corner.getBoundingClientRect();
        const [vertical, horizontal] = corner.dataset.corner.split('-');
        const edgeY = vertical === 'top' ? Math.abs(box.top - frame.top) : Math.abs(box.bottom - frame.bottom);
        const edgeX = horizontal === 'left' ? Math.abs(box.left - frame.left) : Math.abs(box.right - frame.right);
        return edgeX > 1 || edgeY > 1;
      }).map(corner => corner.className.replace('seasonal-corner ', '') + '/' + corner.dataset.corner);
      return { collisions, outside, offCorner, bulbs: bulbs.length, sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        height: frame.height };
    });
    expect(result.bulbs, 'Birnen bei ' + width + ' px').toBeGreaterThan(12);
    expect({ collisions: result.collisions, outside: result.outside, offCorner: result.offCorner, sideways: result.sideways },
      'Schutzzone bei ' + width + ' px').toEqual({ collisions: [], outside: [], offCorner: [], sideways: false });
  }
});

test('Weihnachtsleiste bleibt responsiv, vollständig und bedienbar', async ({ page }, testInfo) => {
  await mockAudio(page);
  await page.route('https://mischwerk.sp.radio.fm/statistics?json=1', route => route.fulfill({ json: {
    totalstreams: 1, activestreams: 1, streams: [{ id: 1, streampath: '/stream', serverurl: 'https://mischwerk.spcast.eu',
      streamstatus: 1, backupstatus: 0, songtitle: 'Van Halen - Jump' }],
  } }));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/preview/?appearance=christmas');
  await expect(page.locator('#track-title')).toHaveText('Jump');
  await page.evaluate(() => {
    document.querySelector('#station-topic').textContent = 'MischWerk Radio Show';
    document.querySelector('#station-mode').textContent = 'MischWerk am Pult';
  });
  await page.evaluate(() => document.fonts.ready);
  const deck = page.locator('.radio-deck');
  const play = page.locator('.play-button');
  const show = page.locator('.show-program');
  const logos = page.locator('.brand-mark, .radio-listener-brand');
  const bulb = page.locator('.seasonal-glow').first();
  const frame = await deck.boundingBox();
  const button = await play.boundingBox();
  const wide = frame.width >= 1220;
  await expect.poll(() => page.locator('.disc-zone').evaluate(element => getComputedStyle(element, '::before').content)).toBe('none');
  for (const control of [play, page.locator('#volume-mute'), page.locator('#volume-range')]) {
    const bounds = await control.boundingBox();
    expect(bounds.width).toBeGreaterThanOrEqual(48);
    expect(bounds.height).toBeGreaterThanOrEqual(48);
  }
  if (wide) {
    await expect(logos.first()).toBeVisible();
    await expect(logos.last()).toBeVisible();
    expect(Math.abs(button.x + button.width / 2 - frame.x - frame.width / 2)).toBeLessThan(1);
    // Ohne Girlandenrahmen bestimmt der Inhalt die Höhe; die Leiste bleibt flach.
    expect(frame.height).toBeGreaterThanOrEqual(176);
    expect(frame.height).toBeLessThan(frame.width / 4);
  } else {
    await expect(logos.first()).toBeHidden();
    await expect(logos.last()).toBeHidden();
    expect((await show.boundingBox()).y).toBeGreaterThan(button.y + button.height);
    expect(button.width).toBeGreaterThanOrEqual(64);
    expect(button.height).toBeGreaterThanOrEqual(64);
  }
  const edge = Math.min(14, frame.x, frame.y);
  const clip = { x: frame.x - edge, y: frame.y - edge, width: frame.width + 2 * edge, height: frame.height + 2 * edge };
  const style = () => bulb.evaluate(el => getComputedStyle(el).animationName);
  const ringStyle = () => play.evaluate(el => {
    const ring = getComputedStyle(el, '::after');
    return { geometry: [ring.left, ring.top, ring.width, ring.height, ring.transform],
      image: ring.backgroundImage, filter: ring.filter };
  });
  const stoppedRing = await ringStyle();
  await expect(page.locator('.seasonal-light-wire')).toHaveAttribute('data-ready', 'true');
  expect(stoppedRing.image).toContain('xmas-kranz-schmal.png');
  expect(stoppedRing.filter).toBe('none');
  expect(await style()).toBe('none');
  await page.screenshot({ path: testInfo.outputPath('stopped.png'), clip });
  await play.click();
  await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing', 'true');
  const playingRing = await ringStyle();
  expect(playingRing.geometry).toEqual(stoppedRing.geometry);
  expect(playingRing.image).toBe(stoppedRing.image);
  expect(playingRing.filter).toBe(stoppedRing.filter);
  await expect(play.locator('svg')).toHaveCSS('filter', /drop-shadow/);
  expect(await style()).toBe('christmas-twinkle');
  await page.screenshot({ path: testInfo.outputPath('playing.png'), clip });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await style()).toBe('none');
  await page.locator('#volume-range').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#volume-value')).toHaveText('11 %');
  await page.locator('#volume-mute').click();
  await expect(page.locator('#volume-mute')).toHaveAttribute('aria-pressed', 'true');
  if (wide) {
    const title = page.locator('#track-title');
    const normalSize = await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    await page.unroute('https://mischwerk.sp.radio.fm/statistics?json=1');
    await page.route('https://mischwerk.sp.radio.fm/statistics?json=1', route => route.fulfill({ json: {
      totalstreams: 1, activestreams: 1, streams: [{ id: 1, streampath: '/stream', serverurl: 'https://mischwerk.spcast.eu',
        streamstatus: 1, backupstatus: 0, songtitle: '' }],
    } }));
    await expect(title).toHaveText('Titel derzeit nicht verfügbar');
    const placeholder = await title.evaluate(el => {
      const type = getComputedStyle(el);
      return { font: parseFloat(type.fontSize), lineHeight: parseFloat(type.lineHeight), height: el.clientHeight };
    });
    expect(placeholder.font).toBeLessThan(normalSize);
    expect(placeholder.height).toBeLessThanOrEqual(Math.ceil(2 * placeholder.lineHeight));
    await page.screenshot({ path: testInfo.outputPath('missing-title.png'), clip });
  }
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await page.locator('#track-title').evaluate(el => { el.textContent = 'Ein besonders langer Titel für die Vorschau '.repeat(3); });
  await expect(page.locator('#track-title')).toBeVisible();
  const title = await page.locator('#track-title').boundingBox();
  const updatedShow = await show.boundingBox();
  expect(title.y + title.height).toBeLessThanOrEqual(updatedShow.y);
});
