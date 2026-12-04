import * as THREE from 'three';

const FOOT_ANCHOR = 0.133;
const PLAYER_COLOURS = ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'];
const SPECTATOR_POSITIONS = [{ x:-3.28, z:.72, scale:1.42 }, { x:2.65, z:2.72, scale:1.48 }];

function knuddel(manager, colour, scale) {
  var texture = new THREE.TextureLoader(manager).load('../../assets/figures/full/knuddel-' + colour + '.png'), sprite;
  texture.colorSpace = THREE.SRGBColorSpace;
  sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:texture, transparent:true, depthWrite:false }));
  // Sprite-Koordinaten sind relativ zum Podest. Die transparente Unterkante der
  // normierten 1.400px-Knuddel liegt bei 13,3%; ihr sichtbarer Fuß steht auf der Messingkante.
  sprite.center.set(.5, FOOT_ANCHOR); sprite.position.y = .229; sprite.scale.set(scale, scale, 1);
  return sprite;
}

function spectatorPlinth(position) {
  var plinth = new THREE.Group();
  var base = new THREE.Mesh(new THREE.CylinderGeometry(.61, .73, .19, 32), new THREE.MeshStandardMaterial({ color:0x161719, roughness:.31, metalness:.72 }));
  var brassRim = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .042, 32), new THREE.MeshStandardMaterial({ color:0xc8913e, roughness:.22, metalness:.86 }));
  base.position.y = .095; brassRim.position.y = .208;
  base.castShadow = base.receiveShadow = brassRim.castShadow = brassRim.receiveShadow = true;
  plinth.add(base, brassRim); plinth.position.set(position.x, .215, position.z);
  return plinth;
}

function addSpectator(room, position) {
  var plinth = spectatorPlinth(position);
  room.add(plinth);
  return plinth;
}

export function addTowerAtmosphere(scene, manager) {
  var room = new THREE.Group(), halo = new THREE.Mesh(new THREE.RingGeometry(5.2, 7.8, 96), new THREE.MeshBasicMaterial({ color:0x173d5d, transparent:true, opacity:.34, side:THREE.DoubleSide }));
  var plinths = SPECTATOR_POSITIONS.map(function (position) { return addSpectator(room, position); }), colours = [];
  halo.rotation.x = -Math.PI / 2; halo.position.set(0,-.63,0); room.add(halo);
  var warm = new THREE.PointLight(0xffc76f, 8, 16, 2);
  warm.position.set(-2.7,5.5,3.2); scene.add(room); scene.add(warm);
  var cool = new THREE.PointLight(0x4b9edb, 6, 14, 2); cool.position.set(4.4,4.2,-2.5); scene.add(cool);
  return { updatePlayers:function (players) {
    (players || []).slice(0, plinths.length).forEach(function (player, index) {
      var colour = PLAYER_COLOURS.indexOf(player.colour) >= 0 ? player.colour : PLAYER_COLOURS[index];
      if (colours[index] === colour) { return; }
      colours[index] = colour;
      while (plinths[index].children.length > 2) { plinths[index].remove(plinths[index].children[2]); }
      plinths[index].add(knuddel(manager, colour, SPECTATOR_POSITIONS[index].scale));
    });
    plinths.forEach(function (plinth, index) { plinth.visible = index < (players || []).length; });
  } };
}
