// Sichtbare Arenageometrie; Bewegung und Kontaktimpulse liegen im gemeinsamen Physikkern.
(function () {
  'use strict';
  function random(min, max) { return min + (window.HogClientRandom ? window.HogClientRandom.next() : .5) * (max - min); }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function easeInOut(value) { return value < .5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2; }
  function dieSize(width, height, count, option) { var reference = Math.min(width, height), ratio = option === undefined ? .068 * Math.min(1, Math.sqrt(2 / Math.max(2, count))) : Number(option); return clamp(reference * (ratio > 0 ? ratio : .068), 34, 80); }
  function intersect(box, clip, x, y) {
    var right = box.left + box.width, bottom = box.top + box.height;
    if (x) { box.left = Math.max(box.left, clip.left); right = Math.min(right, clip.left + clip.width); }
    if (y) { box.top = Math.max(box.top, clip.top); bottom = Math.min(bottom, clip.top + clip.height); }
    box.width = Math.max(0, right - box.left); box.height = Math.max(0, bottom - box.top);
  }
  function measure(element, area) {
    var rect = element.getBoundingClientRect(), box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, parent = element.parentNode;
    while (parent && parent.getBoundingClientRect && window.getComputedStyle) {
      var style = window.getComputedStyle(parent), clips = /auto|scroll|hidden|clip/;
      intersect(box, parent.getBoundingClientRect(), clips.test(style.overflowX), clips.test(style.overflowY)); parent = parent.parentNode;
    }
    if (window.innerWidth && window.innerHeight) { intersect(box, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }, true, true); }
    area = area || { x: .08, y: .08, w: .84, h: .84 };
    intersect(box, { left: box.left + box.width * area.x, top: box.top + box.height * area.y, width: box.width * area.w, height: box.height * area.h }, true, true);
    return box;
  }
  // Hülle aller gedrehten Würfelecken einschließlich maximaler Sprunghöhe.
  function bounds(body, width, height) {
    return { xMin: body.radius, xMax: Math.max(body.radius, width - body.radius),
      yMin: body.radius + body.lift, yMax: Math.max(body.radius + body.lift, height - body.radius) };
  }
  function fit(width, height, count, desired) {
    var columns = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / columns);
    return Math.max(.1, Math.min(desired, width / (columns * 2.1), height / (rows * 2.1 + .7)));
  }
  function traySlots(tray) { return Array.prototype.map.call(tray.querySelectorAll('.hog-dice-tray__slot'), function (node) { var rect = node.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, node: node }; }); }
  window.HogDiceArenaLayout = { random: random, easeInOut: easeInOut, dieSize: dieSize, measure: measure, bounds: bounds, fit: fit, clamp: clamp, traySlots: traySlots };
}());
