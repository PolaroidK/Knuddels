import * as THREE from 'three';

// Vorschau und Zugkraft verwenden dieselbe projizierte Längsachse des echten Klotzes.
export function createTowerPull(blocks, camera, size) {
  var preview = null, pending = null, MAX_OFFSET = 2.45;
  function projection(item, origin) {
    var from = origin.clone(), along = origin.clone(), x, y, pixels;
    if (item.orientation === 'x') { along.x += 1; } else { along.z += 1; }
    from.project(camera); along.project(camera);
    x = (along.x - from.x) * size().width / 2; y = -(along.y - from.y) * size().height / 2; pixels = Math.hypot(x, y);
    return pixels ? { axis:new THREE.Vector3(item.orientation === 'x' ? 1 : 0, 0, item.orientation === 'z' ? 1 : 0), x:x / pixels, y:y / pixels, pixels:pixels } : null;
  }
  function restore() { if (preview) { preview.node.position.copy(preview.origin); } preview = null; }
  return {
    move:function (down, event, state, animating) {
      var id = down && down.hit && down.hit.blockId, node = blocks.get(id), axis, offset;
      if (!node || !state || !state.canPull || state.selectedId !== id || animating) { return; }
      if (!preview) { preview = { node:node, origin:node.position.clone(), item:node.userData.item }; }
      axis = projection(preview.item, preview.origin); if (!axis) { return; }
      offset = ((event.clientX - down.x) * axis.x + (event.clientY - down.y) * axis.y) / axis.pixels;
      node.position.copy(preview.origin).addScaledVector(axis.axis, Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, offset)));
    },
    gesture:function (id, dx, dy) {
      var node = blocks.get(id), axis = projection(node.userData.item, preview ? preview.origin : node.position), dot = axis && dx * axis.x + dy * axis.y;
      if (!axis || Math.abs(dot) < 18) { return null; }
      return { type:'pull', direction:dot < 0 ? -1 : 1, force:Math.max(.2, Math.min(1, Math.abs(dot) / (MAX_OFFSET * axis.pixels))) };
    },
    restore:restore,
    hold:function () { pending = preview; preview = null; },
    accept:function () { pending = null; },
    pending:function () { return !!pending; },
    cancel:function () { if (pending) { pending.node.position.copy(pending.origin); pending = null; } restore(); }
  };
}
