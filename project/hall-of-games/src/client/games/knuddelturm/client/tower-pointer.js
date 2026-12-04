// Übersetzt Pointer-Eingaben in Auswahl, Zug oder Ablage ohne Kamerabewegungen als Spielzüge zu werten.
export function resolveTowerPointerGesture(down, event, rules) {
  var dx, dy, hit, id;
  if (!down || down.pointerId !== event.pointerId) { return null; }
  dx = event.clientX - down.x; dy = event.clientY - down.y; hit = down.hit; id = hit && hit.blockId;
  if (Math.hypot(dx, dy) > 8) {
    if (!id || !rules.canPull(id)) { return null; }
    return rules.pull(id, dx, dy);
  }
  if (hit && hit.placement && rules.canPlace()) { return { type:'place', layer:hit.placement.layer, slot:hit.placement.slot }; }
  if (id && rules.canPick(id)) { return { type:'pick', blockId:id }; }
  return null;
}
