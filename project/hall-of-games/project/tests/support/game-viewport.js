const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('./client-dom');

function measureLength(input, metrics) {
  let expression = input.replace(/!important/g, '').trim(), start;
  while ((start = expression.indexOf('var(')) !== -1) {
    let end = start + 4, depth = 1;
    for (; end < expression.length && depth; end += 1) {
      if (expression[end] === '(') { depth += 1; }
      if (expression[end] === ')') { depth -= 1; }
    }
    assert.equal(depth, 0, 'Ungültiger CSS-Höhenwert.');
    const body = expression.slice(start + 4, end - 1), comma = body.indexOf(',');
    const name = (comma < 0 ? body : body.slice(0, comma)).trim();
    const measured = name === '--hog-view-height' ? metrics.viewHeight : name === '--hog-view-width' ? metrics.viewWidth : undefined;
    const replacement = Number.isFinite(measured) ? measured + 'px' : comma < 0 ? '' : body.slice(comma + 1).trim();
    assert.ok(replacement, 'Gemessener Viewport-Wert fehlt: ' + name);
    expression = expression.slice(0, start) + replacement + expression.slice(end);
  }
  expression = expression.replace(/(-?(?:\d*\.)?\d+)(px|dvh|vh|vw)\b/g, (_, number, unit) => {
    const value = Number(number);
    return String(unit === 'px' ? value : value / 100 * (unit === 'vh' ? metrics.layoutHeight : unit === 'vw' ? metrics.layoutWidth : metrics.viewHeight));
  }).replace(/calc\(/g, '(');
  assert.match(expression, /^(?:[\d\s.,()+*/-]|min|max|clamp)+$/, 'Nicht auswertbarer CSS-Höhenwert.');
  const value = vm.runInNewContext(expression, { min: Math.min, max: Math.max, clamp: (low, current, high) => Math.min(high, Math.max(low, current)) }, { timeout: 100 });
  assert.ok(Number.isFinite(value), 'CSS-Höhe muss endlich sein.');
  return value;
}

function assertViewportStyles(css, label = 'Stylesheet') {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of clean.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const value = match[2];
    if (!/100vh\b/.test(value)) { continue; }
    const metrics = { viewWidth: 390, layoutWidth: 390, viewHeight: 260, layoutHeight: 844 };
    const original = measureLength(value, metrics);
    assert.equal(measureLength(value, { ...metrics, layoutHeight: 1200 }), original, label + ': Browserleisten dürfen die gemessene Größe nicht überschreiben.');
    assert.notEqual(measureLength(value, { ...metrics, viewHeight: 380 }), original, label + ': Die Größe muss auf den gemessenen Viewport reagieren.');
    assert.ok(measureLength(value, { ...metrics, viewHeight: undefined }) > 0, label + ': Ohne Messung bleibt ein nutzbarer Fallback.');
  }
}

function environment(html, visual, readyState = 'complete') {
  const document = parsePage(html), events = {}, visualEvents = {};
  document.readyState = readyState;
  const context = { document, innerWidth: 390, innerHeight: 844,
    addEventListener(name, handler) { events[name] = handler; },
    visualViewport: visual ? { width: 390, height: 720, offsetTop: 8, offsetLeft: 2, addEventListener(name, handler) { visualEvents[name] = handler; } } : undefined
  };
  context.window = context;
  return { context, document, events, visualEvents };
}

function assertPageViewport(page, html, read = (file) => fs.readFileSync(file, 'utf8')) {
  const parsed = parsePage(html);
  const meta = parsed.querySelectorAll('meta').find((node) => node.getAttribute('name') === 'viewport');
  assert.ok(meta, 'Viewport-Metadaten fehlen: ' + page);
  assert.match(meta.getAttribute('content'), /width=device-width/);
  assert.match(meta.getAttribute('content'), /viewport-fit=cover/);
  assert.equal(parsed.body.dataset.gameId, path.basename(path.dirname(page)));
  const scripts = Array.from(html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g), (match) => match[1]);
  const links = parsed.querySelectorAll('link').map((node) => node.getAttribute('href'));
  function source(paths, name) {
    const relative = paths.find((file) => file && path.basename(file.split(/[?#]/)[0]) === name);
    assert.ok(relative, 'Mobiler Viewport-Vertrag fehlt: ' + name + ' in ' + page);
    return read(path.resolve(path.dirname(page), relative.split(/[?#]/)[0]));
  }
  const metrics = source(scripts, 'gameViewportMetrics.js'), frame = source(scripts, 'gameFrame.js'), css = source(links, 'game-frame.css');
  const frameRule = css.match(/\.hog-game-frame\s*\{([^}]+)\}/);
  assert.ok(frameRule, 'Mobiler Rahmen fehlt.');
  const declarations = Object.fromEntries(frameRule[1].split(';').filter(Boolean).map((line) => { const colon = line.indexOf(':'); return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()]; }));
  for (const visual of [true, false]) {
    const env = environment(html, visual, visual ? 'loading' : 'complete');
    vm.runInNewContext(metrics, env.context, { filename: 'gameViewportMetrics.js' });
    vm.runInNewContext(frame, env.context, { filename: 'gameFrame.js' });
    if (env.document.readyState === 'loading') { env.document.dispatch('DOMContentLoaded'); }
    assert.ok(env.document.querySelector('main').classList.contains('hog-game-frame'), 'Mobiler Rahmen wird nicht installiert.');
    const style = env.document.documentElement.style;
    assert.equal(style.getPropertyValue('--hog-view-height'), visual ? '720px' : '844px', 'Gemessene Viewport-Höhe fehlt.');
    assert.equal(style.getPropertyValue('--hog-view-width'), '390px');
    const measured = { viewHeight: parseFloat(style.getPropertyValue('--hog-view-height')), viewWidth: 390, layoutHeight: 844, layoutWidth: 390 };
    assert.equal(measureLength(declarations['block-size'] || declarations.height || '', measured), measured.viewHeight, 'Rahmenhöhe ignoriert die Messung.');
    assert.equal(measureLength(declarations['max-block-size'] || declarations['max-height'] || '', measured), measured.viewHeight);
    assert.match(declarations.overflow || '', /^(?:auto|scroll)(?:!important)?$/);
    assert.equal(measureLength(declarations['min-block-size'] || declarations['min-height'] || '', measured), 0);
    assert.equal(typeof env.events.orientationchange, 'function', 'Viewport reagiert nicht auf Ausrichtung.');
    if (visual) {
      Object.assign(env.context.visualViewport, { width: 844, height: 320, offsetTop: 0, offsetLeft: 0 });
      env.events.orientationchange();
      assert.equal(style.getPropertyValue('--hog-view-height'), '320px');
      assert.equal(style.getPropertyValue('--hog-view-width'), '844px');
      env.context.visualViewport.offsetTop = 14;
      assert.equal(typeof env.visualEvents.scroll, 'function'); env.visualEvents.scroll();
      assert.equal(style.getPropertyValue('--hog-view-top'), '14px');
      assert.equal(typeof env.visualEvents.resize, 'function');
    } else {
      env.context.innerHeight = 600; env.events.resize();
      assert.equal(style.getPropertyValue('--hog-view-height'), '600px');
      assert.equal(style.getPropertyValue('--hog-view-top'), '0px');
    }
  }
}

module.exports = { assertPageViewport, assertViewportStyles, measureLength };
