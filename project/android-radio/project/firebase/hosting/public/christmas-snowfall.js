const edgeMargin = 24;

function flakeSprite(depth) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const ctx = sprite.getContext('2d');
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, '#f5f8ff');
  glow.addColorStop(depth === 2 ? .28 : .46, '#eaf2ffb8');
  glow.addColorStop(1, '#b8d1ff00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  return sprite;
}

export function installChristmasSnowfall(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frameId = null;
  let previousTime = null;
  let elapsed = 0;
  let width = 0;
  let height = 0;
  let flakes = [];
  let sprites;
  let profile;

  function resize() {
    if (!profile) return false;
    const visibleWidth = canvas.clientWidth;
    const visibleHeight = canvas.clientHeight;
    const density = Math.min(devicePixelRatio || 1, 1.5);
    const pixelWidth = Math.round(visibleWidth * density);
    const pixelHeight = Math.round(visibleHeight * density);
    if (!visibleWidth || !visibleHeight) return false;
    if (width === visibleWidth && height === visibleHeight && canvas.width === pixelWidth && canvas.height === pixelHeight) return true;
    width = visibleWidth;
    height = visibleHeight;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    context.setTransform(density, 0, 0, density, 0, 0);
    sprites ??= profile.widths.map((_, depth) => flakeSprite(depth));
    const count = Math.max(profile.min, Math.min(profile.max, Math.round(width * height * profile.rate)));
    let seed = profile.seed;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const vary = value => value * (.72 + .56 * random());
    flakes = Array.from({ length: count }, (_, index) => {
      const depth = index < count * (1 - profile.middle - profile.foreground) ? 0 : index < count * (1 - profile.foreground) ? 1 : 2;
      const x = random();
      const y = random();
      return {
        depth, x, y, radius: vary(profile.widths[depth]), opacity: vary(profile.opacities[depth]),
        drift: vary(5 * (depth + 1)), phase: random() * 2 * Math.PI, swayCycles: Math.round(7 + 10 * random()),
        fallCycles: Math.max(1, Math.round(vary(profile.speeds[depth]) * profile.cycleSeconds / (height + 2 * edgeMargin))),
      };
    });
    return true;
  }

  function draw(still) {
    const progress = elapsed / profile.cycleSeconds;
    const wave = 2 * Math.PI * progress;
    const sharedWind = Math.sin(wave * 3) * 11;
    const pathWidth = width + 2 * edgeMargin;
    const pathHeight = height + 2 * edgeMargin;
    context.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      if (still && flake.depth === 2) break;
      const wind = sharedWind + Math.sin(wave * flake.swayCycles + flake.phase) * flake.drift;
      const x = (pathWidth + flake.x * pathWidth + wind) % pathWidth - edgeMargin;
      const y = (flake.y + progress * flake.fallCycles) % 1 * pathHeight - edgeMargin;
      const { radius } = flake;
      context.globalAlpha = flake.opacity * (still ? .65 : 1);
      context.drawImage(sprites[flake.depth], x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  const active = () => document.documentElement.dataset.appearance === 'christmas' && !document.hidden;
  function renderFrame(time) {
    frameId = null;
    if (!active() || reducedMotion.matches || !resize()) return;
    if (previousTime !== null) elapsed = (elapsed + (time - previousTime) / 1000) % profile.cycleSeconds;
    previousTime = time;
    draw(false);
    frameId = requestAnimationFrame(renderFrame);
  }

  function update() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    previousTime = null;
    if (!active() || !resize()) return;
    draw(reducedMotion.matches);
    if (!reducedMotion.matches) frameId = requestAnimationFrame(renderFrame);
  }

  new ResizeObserver(update).observe(canvas);
  reducedMotion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('radio:appearancechange', update);
  return next => {
    profile = next;
    width = 0;
    update();
  };
}
