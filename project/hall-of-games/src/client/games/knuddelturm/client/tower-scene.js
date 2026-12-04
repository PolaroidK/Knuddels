import * as THREE from 'three';
import { towerMaterials } from './wood-material.js';
import { createTowerBlock, applyBlock, dimensions } from './tower-blocks.js';
import { createTowerCamera } from './tower-camera.js';
import { webglAvailable } from './webgl-check.js';
import { addTowerPodium } from './tower-podium.js';
import { addTowerAtmosphere } from './tower-atmosphere.js';
import { addTowerRoom } from './tower-room.js';
import { animateBlockMotion, createCollapseMotion, startPlacement, startPull } from './tower-motion.js';
import { createPlacementTargets } from './tower-placement-targets.js';
import { resolveTowerPointerGesture } from './tower-pointer.js';
import { createTowerPull } from './tower-pull.js';

export function createTowerScene(host, resetButton, onPick, onPull, onPlace) {
  if (!webglAvailable()) { throw new Error('WebGL ist in diesem Browser nicht verfügbar.'); }
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2), renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false, powerPreference:'high-performance' });
  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, .1, 100), tower = new THREE.Group(), raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  var assets = new THREE.LoadingManager(), blocks = new Map(), materials = towerMaterials(assets), atmosphere, targets, prior = null, hoverId = null, width = 0, height = 0, down = null, cameraControl, collapse = createCollapseMotion(tower), loop, idleFrames = 0, resolveMotion = null, pullPreview, motionTime = 0;
  renderer.domElement.className = 'tower-webgl tower-webgl--loading'; assets.onLoad = function () { renderer.domElement.classList.remove('tower-webgl--loading'); };
  renderer.setPixelRatio(pixelRatio); renderer.setClearColor(0x071426, 1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.background = new THREE.Color(0x050d18); scene.fog = new THREE.Fog(0x050d18, 13, 29);
  addTowerRoom(scene); scene.add(tower); addTowerPodium(scene, materials); atmosphere = addTowerAtmosphere(scene, assets); targets = createPlacementTargets(scene); scene.add(new THREE.HemisphereLight(0xffe8c3, 0x07172c, 2.25));
  var key = new THREE.DirectionalLight(0xffe3b5, 4.1); key.position.set(-6, 13, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -9; key.shadow.camera.right = 9; key.shadow.camera.top = 11; key.shadow.camera.bottom = -7; scene.add(key);
  host.textContent = ''; host.appendChild(renderer.domElement); cameraControl = createTowerCamera(camera, renderer.domElement, resetButton, function (event) { return !hit(event); });
  pullPreview = createTowerPull(blocks, camera, function () { return { width:width, height:height }; });
  function resize() { var nextWidth = Math.max(1, host.clientWidth), nextHeight = Math.max(1, host.clientHeight); if (nextWidth === width && nextHeight === height) { return; } width = nextWidth; height = nextHeight; renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); }
  function descriptor(state) { var entries = state.blocks.slice(); if (state.held) { entries.push({ id:state.held.id, position:state.held.position, orientation:state.held.orientation, held:true, direction:state.held.direction, targetPosition:state.held.targetPosition, targetOrientation:state.held.targetOrientation }); } return entries; }
  function visibleState(state, item) { return { selected:state.selectedId === item.id, legal:(state.legalBlockIds || []).indexOf(item.id) >= 0 }; }
  function ensure(item, state) { var node = blocks.get(item.id), flags = visibleState(state, item); if (!node) { node = createTowerBlock(materials); blocks.set(item.id, node); tower.add(node); applyBlock(node, item, flags.selected, flags.legal); }
    node.userData.isLegal = flags.legal; node.userData.isSelected = flags.selected; node.userData.item = item; return node; }
  function refresh(node) { var data = node.userData; data.legalMesh.material.opacity = data.isLegal ? (data.hover ? .58 : .28) : 0; data.legalMesh.visible = !!data.isLegal; data.selectedMesh.material.opacity = data.isSelected ? .86 : 0; data.selectedMesh.visible = !!data.isSelected; }
  function wake() { idleFrames = 100; if (loop) { loop.start(); } }
  function sync(state) { var now = descriptor(state), ids = new Set(now.map(function (item) { return item.id; })), previousHeld = prior && prior.held ? prior.held.id : null, currentHeld = state.held ? state.held.id : null;
    atmosphere.updatePlayers(state.players);
    blocks.forEach(function (node, id) { if (!ids.has(id)) { tower.remove(node); blocks.delete(id); } });
    now.forEach(function (item) { var node = ensure(item, state), flags = visibleState(state, item), beginPull = currentHeld === item.id && previousHeld !== item.id, beginPlace = previousHeld === item.id && currentHeld !== item.id;
      node.userData.isSelected = flags.selected; node.userData.isLegal = flags.legal; node.userData.item = item;
      if (beginPull) { pullPreview.accept(); startPull(node, item, dimensions, motionTime); }
      else if (beginPlace) { startPlacement(node, item, motionTime); }
      else if (!node.userData.motion) { applyBlock(node, item, flags.selected, flags.legal); }
      refresh(node);
    });
    targets.update(state); collapse.sync(state, motionTime); prior = state; wake();
    return isAnimating() || state.result && state.result.collapsed ? new Promise(function (resolve) { resolveMotion = resolve; }) : Promise.resolve();
  }
  function hit(event) { var rect = renderer.domElement.getBoundingClientRect(), hit; pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1; pointer.y = -(event.clientY - rect.top) / rect.height * 2 + 1; raycaster.setFromCamera(pointer, camera); hit = raycaster.intersectObjects(Array.from(blocks.values()).concat([targets.root]), true).filter(function (entry) { return entry.object.userData.pickable; })[0]; return hit ? hit.object.userData : null; }
  function hover(event) { var next = hit(event), id = next && next.blockId; if (id === hoverId) { return; } if (hoverId && blocks.get(hoverId)) { blocks.get(hoverId).userData.hover = false; refresh(blocks.get(hoverId)); } hoverId = id; if (hoverId && blocks.get(hoverId)) { blocks.get(hoverId).userData.hover = true; refresh(blocks.get(hoverId)); } renderer.domElement.style.cursor = (next && (next.placement || (blocks.get(id) && blocks.get(id).userData.isLegal))) ? 'pointer' : 'grab'; }
  function isAnimating() { var active = false; blocks.forEach(function (node) { active = active || !!node.userData.motion; }); return active; }
  renderer.domElement.addEventListener('pointerdown', function (event) { wake(); down = { pointerId:event.pointerId, x:event.clientX, y:event.clientY, hit:hit(event) }; if (renderer.domElement.setPointerCapture) { renderer.domElement.setPointerCapture(event.pointerId); } });
  renderer.domElement.addEventListener('pointermove', function (event) { wake(); pullPreview.move(down, event, prior, isAnimating()); hover(event); });
  renderer.domElement.addEventListener('pointerup', function (event) {
    var gesture, picked = down && down.hit;
    wake(); gesture = resolveTowerPointerGesture(down, event, {
      canPick:function (blockId) { return !pullPreview.pending() && !isAnimating() && blocks.has(blockId) && blocks.get(blockId).userData.isLegal; },
      canPull:function (blockId) { return !pullPreview.pending() && !isAnimating() && !!(prior && prior.canPull && prior.selectedId === blockId && blocks.has(blockId)); },
      canPlace:function () { return !pullPreview.pending() && !isAnimating() && !!(prior && prior.canPlace); },
      pull:function (blockId, dx, dy) { return pullPreview.gesture(blockId, dx, dy); }
    });
    down = null;
    if (!gesture) { pullPreview.restore(); return; }
    if (gesture.type === 'pick') { pullPreview.restore(); onPick(gesture.blockId); return; }
    if (gesture.type === 'place') { pullPreview.restore(); onPlace(gesture.layer, gesture.slot); return; }
    pullPreview.hold();
    onPull(gesture.direction, gesture.force);
  });
  renderer.domElement.addEventListener('pointercancel', function (event) { if (!down || down.pointerId === event.pointerId) { down = null; pullPreview.restore(); } });
  function frame(time, elapsed) { var moving = false, highest; motionTime += typeof elapsed === "number" ? elapsed : 16; resize(); blocks.forEach(function (node) { animateBlockMotion(node, motionTime); moving = moving || !!node.userData.motion; }); var falling = collapse.update(prior, motionTime); if (!moving && !falling && resolveMotion) { var complete = resolveMotion; resolveMotion = null; complete(); } highest = prior && prior.blocks.length ? Math.max.apply(null, prior.blocks.map(function (block) { return block.position.y; })) : 5; cameraControl.update(highest, prior && prior.held); scene.fog.near = Math.max(13, cameraControl.distance()); scene.fog.far = scene.fog.near + 16; renderer.render(scene, camera); return moving || falling || cameraControl.dragging() || idleFrames-- > 0; }
  loop = window.HogRuntimeActivity ? HogRuntimeActivity.animation(frame) : { start:function () { requestAnimationFrame(function tick(time) { if (frame(time)) { requestAnimationFrame(tick); } }); }, stop:function () {} };
  resetButton.addEventListener("click", wake); renderer.domElement.addEventListener("wheel", wake, { passive:true });
  resize(); wake(); if (typeof ResizeObserver === 'function') { new ResizeObserver(function () { resize(); wake(); }).observe(host); }
  return { update:sync, reset:cameraControl.reset, cancelPull:pullPreview.cancel, renderer:renderer, dispose:function () { renderer.dispose(); } };
}
