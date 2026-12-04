import * as THREE from 'three';

function nussbaumKorpus(board) {
  board.traverse(function (node) {
    if (!node.isMesh || !node.material || node.material.name !== 'Brettkorpus') { return; }
    node.material.color.set(0x2a1007);
    node.material.metalness = .04;
    node.material.roughness = .31;
    node.material.clearcoat = .42;
    node.material.clearcoatRoughness = .2;
    node.material.needsUpdate = true;
  });
}

function messingleiste(material, breite, tiefe, x, z, laenge, quer) {
  var mesh = new THREE.Mesh(new THREE.BoxGeometry(quer ? breite : laenge, tiefe, quer ? laenge : breite), material);
  mesh.position.set(x, .028, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

export function brettRahmen(board) {
  var rahmen = new THREE.Group(), messing = new THREE.MeshPhysicalMaterial({ color:0xd8a84b, metalness:.9, roughness:.2, clearcoat:.65, clearcoatRoughness:.16 }), rand = 4.48, laenge = 8.96;
  nussbaumKorpus(board);
  rahmen.add(messingleiste(messing, .075, .06, 0, -rand, laenge, false));
  rahmen.add(messingleiste(messing, .075, .06, 0, rand, laenge, false));
  rahmen.add(messingleiste(messing, .075, .06, -rand, 0, laenge, true));
  rahmen.add(messingleiste(messing, .075, .06, rand, 0, laenge, true));
  board.add(rahmen);
}
