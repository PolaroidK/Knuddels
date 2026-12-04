import * as THREE from 'three';

function box(material, width, height, depth, x, y, z) {
  var node = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  node.position.set(x, y, z); node.castShadow = node.receiveShadow = true;
  return node;
}

export function addTowerRoom(scene) {
  var room = new THREE.Group(), wall = new THREE.MeshStandardMaterial({ color:0x102943, roughness:.78, metalness:.03 }), panel = new THREE.MeshStandardMaterial({ color:0x294563, roughness:.64 }), walnut = new THREE.MeshStandardMaterial({ color:0x32170f, roughness:.44, metalness:.04 }), brass = new THREE.MeshStandardMaterial({ color:0xa67830, roughness:.25, metalness:.76, emissive:0x382006, emissiveIntensity:.38 });
  var floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 22), new THREE.MeshStandardMaterial({ color:0x1b0c08, roughness:.38, metalness:.05 }));
  var back = new THREE.Mesh(new THREE.PlaneGeometry(24, 13), wall), warm = new THREE.PointLight(0xffbc62, 13, 18, 2);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.7; floor.receiveShadow = true;
  back.position.set(0, 5.8, -7.3); room.add(floor, back);
  [-7,-3.5,0,3.5,7].forEach(function (x) { room.add(box(panel, .16, 11, .12, x, 4.8, -7.18)); });
  room.add(box(walnut, 4.1, .17, .42, 4.7, 3.1, -6.86), box(walnut, 4.1, .17, .42, 4.7, 5.3, -6.86), box(walnut, .2, 4.5, .42, 2.75, 4.1, -6.86), box(walnut, .2, 4.5, .42, 6.65, 4.1, -6.86));
  room.add(box(brass, .08, 2.3, .08, -4.75, 4.8, -6.95), box(brass, 2.25, .08, .12, -4.75, 5.92, -6.95));
  warm.position.set(-4.75,5.45,-5.7); room.add(warm); scene.add(room);
}
