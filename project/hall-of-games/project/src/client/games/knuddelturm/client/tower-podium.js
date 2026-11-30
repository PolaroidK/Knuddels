import * as THREE from 'three';

export function addTowerPodium(scene, materials) {
  var base = new THREE.Mesh(new THREE.CylinderGeometry(4.86, 5.16, .72, 96), materials.obsidian);
  var shoulder = new THREE.Mesh(new THREE.CylinderGeometry(4.58, 4.72, .18, 96), materials.brass);
  var deck = new THREE.Mesh(new THREE.CylinderGeometry(4.42, 4.42, .15, 96), materials.velvet);
  var inset = new THREE.Mesh(new THREE.CylinderGeometry(3.96, 3.96, .04, 96), new THREE.MeshPhysicalMaterial({ map:materials.walnut.map, color:0x815033, roughness:.34, clearcoat:.24 }));
  var outerRing = new THREE.Mesh(new THREE.TorusGeometry(4.7, .052, 10, 96), materials.brass);
  var innerRing = new THREE.Mesh(new THREE.TorusGeometry(4.11, .028, 8, 96), materials.brass);
  var floor = new THREE.Mesh(new THREE.CircleGeometry(7.1, 96), new THREE.ShadowMaterial({ color:0x02050a, opacity:.42 }));
  base.position.y = -.37; shoulder.position.y = .01; deck.position.y = .18; inset.position.y = .275;
  outerRing.rotation.x = innerRing.rotation.x = Math.PI / 2; outerRing.position.y = .09; innerRing.position.y = .258;
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.68;
  [base, shoulder, deck, inset, outerRing, innerRing, floor].forEach(function (node) { node.receiveShadow = true; scene.add(node); });
}
