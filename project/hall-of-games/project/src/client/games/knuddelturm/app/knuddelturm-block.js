// Übernimmt ausschließlich die serverautoritativen Mittelpunktkoordinaten in die WebGL-Projektion.
(function () {
  function point(value) { return { x:Number(value.x), y:Number(value.y), z:Number(value.z) }; }
  function block(value) { return { id:value.id, position:point(value.position), orientation:value.orientation, layer:value.layer, slot:value.slot }; }
  function state(snapshot) {
    var copy = { blocks:(snapshot.blocks || []).map(block), held:null };
    if (snapshot.held) { copy.held = { id:snapshot.held.id, position:point(snapshot.held.position), orientation:snapshot.held.orientation, direction:snapshot.held.direction, force:snapshot.held.force, placementOptions:snapshot.held.placementOptions || [] }; }
    return copy;
  }
  window.HogTowerBlock = { state:state };
}());
