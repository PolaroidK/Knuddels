import * as THREE from 'three';
import { createTowerScene } from './tower-scene.js';

function create(host, resetButton, pick, pull, place) {
  if (!host) { throw new Error('Die WebGL-Fläche für Knuddelturm fehlt.'); }
  return createTowerScene(host, resetButton, pick, pull, place);
}

window.HogTowerThree = { create:create, revision:THREE.REVISION };
