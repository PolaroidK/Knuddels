// Berechnet Auflageflächen und Kippimpulse aus exakt derselben Klotzgeometrie wie die 3D-Ansicht.
HOG.game.createTowerPhysics = function (geometry) {
  var STEPS = 36, STEP_SECONDS = 1 / 48, TILT_LIMIT = .34;
  function layers(blocks) { return blocks.reduce(function (all, block) { (all[block.layer] = all[block.layer] || []).push(block); return all; }, {}); }
  function highest(blocks) { return blocks.reduce(function (top, block) { return Math.max(top, block.layer); }, 0); }
  function rectangle(block) {
    var halfX = block.orientation === 'x' ? geometry.LENGTH / 2 : geometry.WIDTH / 2, halfZ = block.orientation === 'z' ? geometry.LENGTH / 2 : geometry.WIDTH / 2;
    return { minX:block.position.x - halfX, maxX:block.position.x + halfX, minZ:block.position.z - halfZ, maxZ:block.position.z + halfZ };
  }
  function loadCentre(blocks) {
    var total = blocks.reduce(function (sum, block) { sum.x += block.position.x; sum.z += block.position.z; return sum; }, { x:0, z:0 });
    return { x:total.x / blocks.length, z:total.z / blocks.length };
  }
  function pointToRectangle(point, box) {
    var x = Math.max(box.minX, Math.min(box.maxX, point.x)), z = Math.max(box.minZ, Math.min(box.maxZ, point.z)), inside = point.x >= box.minX && point.x <= box.maxX && point.z >= box.minZ && point.z <= box.maxZ;
    if (inside) { return { x:0, z:0, margin:Math.min(point.x - box.minX, box.maxX - point.x, point.z - box.minZ, box.maxZ - point.z) }; }
    return { x:point.x - x, z:point.z - z, margin:-Math.hypot(point.x - x, point.z - z) };
  }
  // Jede einzelne Rechteckfläche bleibt erhalten. Eine Lücke zwischen Klötzen ist somit nie tragend.
  function support(point, footing) {
    var best = null;
    footing.forEach(function (block) { var candidate = pointToRectangle(point, rectangle(block)); if (!best || candidate.margin > best.margin) { best = candidate; } });
    return best || { x:0, z:0, margin:-Infinity };
  }
  function contactState(blocks, tilt) {
    var byLayer = layers(blocks), top = highest(blocks), level, footing, above, centre, contact, margin = Infinity, critical = { x:0, z:0, level:0 };
    for (level = 0; level < top; level += 1) {
      footing = byLayer[level] || []; above = blocks.filter(function (block) { return block.layer > level; });
      if (!footing.length || !above.length) { continue; }
      centre = loadCentre(above); centre.x += tilt.x * (top - level) * .18; centre.z += tilt.z * (top - level) * .18;
      contact = support(centre, footing);
      if (contact.margin < margin) { margin = contact.margin; critical = { x:contact.x, z:contact.z, level:level }; }
    }
    return { margin:margin === Infinity ? 1 : margin, critical:critical };
  }
  function simulationState(previous, impulse) {
    previous = previous || {}; impulse = impulse || {};
    return { tilt:{ x:(previous.tilt && previous.tilt.x) || 0, z:(previous.tilt && previous.tilt.z) || 0 }, angularVelocity:{ x:(previous.angularVelocity && previous.angularVelocity.x) || 0, z:(previous.angularVelocity && previous.angularVelocity.z) || 0 }, impulse:{ x:impulse.x || 0, z:impulse.z || 0 } };
  }
  // Diskrete zeitbasierte Kippintegration. Der gleiche Zustand bestimmt Ergebnis, Neigung und Fallrichtung.
  function settle(blocks, previous, impulse) {
    var state = simulationState(previous, impulse), tick, contacts, torque, magnitude;
    for (tick = 0; tick < STEPS; tick += 1) {
      contacts = contactState(blocks, state.tilt); torque = contacts.critical;
      state.angularVelocity.x = (state.angularVelocity.x + (torque.x * 14 + state.impulse.x) * STEP_SECONDS) * .91;
      state.angularVelocity.z = (state.angularVelocity.z + (torque.z * 14 + state.impulse.z) * STEP_SECONDS) * .91;
      state.tilt.x += state.angularVelocity.x * STEP_SECONDS; state.tilt.z += state.angularVelocity.z * STEP_SECONDS;
      state.impulse.x *= .72; state.impulse.z *= .72; magnitude = Math.hypot(state.tilt.x, state.tilt.z);
      if (contacts.margin < -.11 || magnitude > TILT_LIMIT) { return { stable:false, margin:Math.round(contacts.margin * 1000) / 1000, state:state, fall:{ x:state.tilt.x || torque.x || 1, z:state.tilt.z || torque.z || 1 }, steps:tick + 1 }; }
    }
    contacts = contactState(blocks, state.tilt);
    return { stable:contacts.margin >= 0, margin:Math.round(contacts.margin * 1000) / 1000, state:state, fall:null, steps:STEPS };
  }
  function pullImpulse(block, direction, force) {
    var amount = Math.max(.2, Math.min(1, Number(force) || .5)) * .12, lateral = block.slot - 1;
    return block.orientation === 'x' ? { x:direction * amount * .12, z:(lateral || direction) * amount } : { x:(lateral || direction) * amount, z:direction * amount * .12 };
  }
  function evaluate(blocks, state) { var contacts = contactState(blocks, (state && state.tilt) || { x:0, z:0 }); return { stable:contacts.margin >= 0, margin:Math.round(contacts.margin * 1000) / 1000, critical:contacts.critical }; }
  return { evaluate:evaluate, settle:settle, pullImpulse:pullImpulse, contactState:contactState };
};
