import * as THREE from 'three';

function ease(value) { return value < .5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2; }

export function startPull(node, item, dimensions, time) {
  var target = new THREE.Vector3(item.position.x, item.position.y, item.position.z), offset = dimensions.LENGTH / 2 + .95;
  if (item.orientation === 'x') { target.x += item.direction * offset; } else { target.z += item.direction * offset; }
  node.userData.motion = { type:'pull', started:time === undefined ? performance.now() : time, from:node.position.clone(), to:target, rotation:node.rotation.y };
}

export function startPlacement(node, item, time) {
  var from = node.position.clone(), to = new THREE.Vector3(item.position.x, item.position.y, item.position.z), middle = from.clone().lerp(to, .48);
  middle.y = Math.max(from.y, to.y) + 2.1;
  node.userData.motion = { type:'place', started:time === undefined ? performance.now() : time, from:from, middle:middle, to:to, fromRotation:node.rotation.y, toRotation:item.orientation === 'z' ? Math.PI / 2 : 0 };
}

export function animateBlockMotion(node, time) {
  var motion = node.userData.motion, progress, smooth, point;
  if (!motion) { return; }
  progress = Math.max(0, (time - motion.started) / (motion.type === 'pull' ? 620 : 940)); if (progress <= 0) { return; }
  smooth = ease(Math.min(1, progress));
  if (motion.type === 'pull') { node.position.lerpVectors(motion.from, motion.to, smooth); }
  else { point = progress < .58 ? motion.from.clone().lerp(motion.middle, ease(progress / .58)) : motion.middle.clone().lerp(motion.to, ease((progress - .58) / .42)); node.position.copy(point); node.rotation.y = motion.fromRotation + (motion.toRotation - motion.fromRotation) * smooth; if (progress > .88) { node.position.y += Math.sin((progress - .88) * 55) * .07 * (1 - progress); } }
  if (progress >= 1) { delete node.userData.motion; }
}

export function createCollapseMotion(tower) {
  var collapse = null;
  return { sync:function (state, time) {
    if (state.result && state.result.collapsed && !collapse) { collapse = { started:(time === undefined ? performance.now() : time) + 120, fall:state.result.fall || { x:1, z:1 } }; }
    if (!(state.result && state.result.collapsed)) { collapse = null; }
  }, update:function (state, time) {
    var tilt = state && state.tilt || { x:0, z:0 }, angle = 0, direction;
    if (collapse) { direction = new THREE.Vector2(collapse.fall.x, collapse.fall.z).normalize(); angle = ease(Math.min(1, Math.max(0, (time - collapse.started) / 1180))) * 1.36; }
    tower.rotation.x = tilt.z * .82 + (direction ? direction.y * angle : 0);
    tower.rotation.z = -tilt.x * .82 - (direction ? direction.x * angle : 0);
    return !!collapse && time < collapse.started + 1180;
  } };
}
