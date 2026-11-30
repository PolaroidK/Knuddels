import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dimensions } from './tower-blocks.js';

function marker(option) {
  var group = new THREE.Group(), geometry = new RoundedBoxGeometry(dimensions.LENGTH, dimensions.HEIGHT, dimensions.WIDTH, 5, .095);
  var ghost = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color:0xf4be48, transparent:true, opacity:.12, depthWrite:false }));
  var edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(dimensions.LENGTH, dimensions.HEIGHT, dimensions.WIDTH)), new THREE.LineBasicMaterial({ color:0xffd875, transparent:true, opacity:.9, depthTest:false }));
  ghost.userData = { pickable:true, placement:option }; edge.userData = ghost.userData;
  group.add(ghost, edge); group.position.set(option.position.x, option.position.y, option.position.z); group.rotation.y = option.orientation === 'z' ? Math.PI / 2 : 0;
  return group;
}

export function createPlacementTargets(scene) {
  var root = new THREE.Group(), entries = new Map(); scene.add(root);
  return { root:root, update:function (state) {
    var options = state.canPlace && state.held ? state.held.placementOptions || [] : [], ids = new Set(options.map(function (option) { return option.layer + ':' + option.slot; }));
    entries.forEach(function (node, id) { if (!ids.has(id)) { root.remove(node); entries.delete(id); } });
    options.forEach(function (option) { var id = option.layer + ':' + option.slot; if (!entries.has(id)) { var node = marker(option); entries.set(id, node); root.add(node); } });
  } };
}
