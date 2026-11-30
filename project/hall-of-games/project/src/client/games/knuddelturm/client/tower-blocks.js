import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const LENGTH = 3, GAP = .045, WIDTH = (LENGTH - 2 * GAP) / 3, HEIGHT = .56;

function endCap(material, side) {
  var cap = new THREE.Mesh(new RoundedBoxGeometry(WIDTH - .13, HEIGHT - .13, .018, 2, .028), material);
  cap.position.set(side * (LENGTH / 2 + .003), 0, 0); cap.rotation.y = Math.PI / 2;
  return cap;
}

export function createTowerBlock(materials) {
  var geometry = new RoundedBoxGeometry(LENGTH, HEIGHT, WIDTH, 5, .095), group = new THREE.Group();
  // Die glatte Rundung hat keine harten Kanten; ihre Auswahlkontur braucht eine eigene Hülle.
  var contour = new THREE.EdgesGeometry(new THREE.BoxGeometry(LENGTH, HEIGHT, WIDTH));
  var body = new THREE.Mesh(geometry, materials.walnut), legal = new THREE.LineSegments(contour, materials.legal.clone()), selected = new THREE.LineSegments(contour, materials.selected.clone());
  var edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), new THREE.LineBasicMaterial({ color:0x4a2717, transparent:true, opacity:.7 }));
  body.castShadow = true; body.receiveShadow = true; body.userData.pickable = true;
  legal.scale.setScalar(1.028); selected.scale.setScalar(1.045); legal.renderOrder = 3; selected.renderOrder = 4;
  group.add(body, edges, legal, selected, endCap(materials.endgrain, 1), endCap(materials.endgrain, -1));
  group.userData = { body:body, legalMesh:legal, selectedMesh:selected, id:null, hover:false, held:false };
  return group;
}

export function applyBlock(block, descriptor, selected, legal) {
  var data = block.userData, position = descriptor.position;
  data.id = descriptor.id; data.body.userData.blockId = descriptor.id; data.held = !!descriptor.held;
  block.position.set(position.x, position.y, position.z);
  block.rotation.set(0, descriptor.orientation === 'z' ? Math.PI / 2 : 0, 0);
  data.legalMesh.material.opacity = legal ? (data.hover ? .58 : .28) : 0;
  data.legalMesh.visible = !!legal; data.selectedMesh.material.opacity = selected ? .84 : 0; data.selectedMesh.visible = !!selected;
}

export const dimensions = { LENGTH:LENGTH, WIDTH:WIDTH, HEIGHT:HEIGHT };
