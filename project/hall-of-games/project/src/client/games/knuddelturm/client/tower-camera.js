import * as THREE from 'three';

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
export function towerCameraPoints(height, held) {
  var points = [];
  function box(x, y, z, halfX, halfY, halfZ) {
    [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { [-1, 1].forEach(function (c) { points.push(new THREE.Vector3(x + a * halfX, y + b * halfY, z + c * halfZ)); }); }); });
  }
  box(0, height / 2, 0, 1.7, height / 2 + 1, 1.7);
  box(-3.28, 1.05, .72, .76, .85, .76); box(2.65, 1.05, 2.72, .76, .85, .76);
  if (held) { var p = held.position, offset = 2.45 * held.direction; box(p.x + (held.orientation === 'x' ? offset : 0), p.y, p.z + (held.orientation === 'z' ? offset : 0), 1.6, .4, 1.6); }
  return points;
}
export function createTowerCamera(camera, canvas, resetButton, canOrbit) {
  var target = new THREE.Vector3(0, 3.5, 0), current = { yaw:-.58, pitch:.26, distance:13 }, wanted = { yaw:-.58, pitch:.26, zoom:1 }, drag = null, touches = new Map(), pinch = 0, first = true, aspect = 0;
  function reset() { wanted.yaw = -.58; wanted.pitch = .26; wanted.zoom = 1; }
  function pose(distance) {
    camera.position.set(Math.sin(current.yaw) * Math.cos(current.pitch) * distance, target.y + Math.sin(current.pitch) * distance, Math.cos(current.yaw) * Math.cos(current.pitch) * distance);
    camera.lookAt(target); camera.updateMatrixWorld(true);
  }
  function fit(points) {
    var low = 5, high = 65;
    for (var step = 0; step < 16; step += 1) {
      var mid = (low + high) / 2; pose(mid);
      if (points.every(function (point) { var p = point.clone().project(camera); return Math.abs(p.x) <= .91 && Math.abs(p.y) <= .88 && p.z < 1; })) { high = mid; } else { low = mid; }
    }
    return high;
  }
  function pointerDown(event) { if (canOrbit && !canOrbit(event)) { return; } touches.set(event.pointerId, { x:event.clientX, y:event.clientY }); if (touches.size === 1) { drag = { x:event.clientX, y:event.clientY }; } else if (touches.size === 2) { pinch = separation(); drag = null; } canvas.setPointerCapture(event.pointerId); }
  function separation() { var points = Array.from(touches.values()); return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y); }
  function pointerMove(event) {
    if (!touches.has(event.pointerId)) { return; } touches.set(event.pointerId, { x:event.clientX, y:event.clientY });
    if (touches.size === 2) { var next = separation(); wanted.zoom = clamp(wanted.zoom * pinch / next, .5, 1.7); pinch = next; return; }
    if (!drag) { return; }
    wanted.yaw -= (event.clientX - drag.x) * .008; wanted.pitch = clamp(wanted.pitch + (event.clientY - drag.y) * .006, -.08, .72); drag = { x:event.clientX, y:event.clientY };
  }
  function pointerEnd(event) { touches.delete(event.pointerId); drag = null; if (canvas.hasPointerCapture(event.pointerId)) { canvas.releasePointerCapture(event.pointerId); } }
  canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove); canvas.addEventListener('pointerup', pointerEnd); canvas.addEventListener('pointercancel', pointerEnd);
  canvas.addEventListener('wheel', function (event) { event.preventDefault(); wanted.zoom = clamp(wanted.zoom + event.deltaY * .0009, .5, 1.7); }, { passive:false });
  resetButton.addEventListener('click', reset);
  return {
    update:function (height, held) {
      target.y = Math.max(2.8, height * .5);
      ['yaw', 'pitch'].forEach(function (name) { current[name] += (wanted[name] - current[name]) * .12; });
      var distance = fit(towerCameraPoints(height, held)) * wanted.zoom;
      current.distance = first || aspect !== camera.aspect ? distance : current.distance + (distance - current.distance) * .12;
      first = false; aspect = camera.aspect; pose(current.distance);
    },
    distance:function () { return current.distance; }, reset:reset, dragging:function () { return !!drag || touches.size > 1; }
  };
}
