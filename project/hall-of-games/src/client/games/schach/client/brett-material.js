import * as THREE from 'three';

const VORLAGE = '../../assets/boards/navy-gold-chessboard-v1.png';

function oberflaecheAnwenden(board, texture) {
  board.traverse(function (node) {
    if (!node.isMesh || !node.material || node.material.name !== 'Brettoberflaeche') { return; }
    node.material.map = texture;
    node.material.color.set(0xffffff);
    node.material.metalness = .34;
    node.material.roughness = .42;
    node.material.needsUpdate = true;
  });
}

export function brettMaterial(asset, board) {
  return new Promise(function (resolve, reject) {
    new THREE.TextureLoader().load(asset(VORLAGE), function (texture) {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = 8;
      oberflaecheAnwenden(board, texture);
      resolve();
    }, undefined, reject);
  });
}
