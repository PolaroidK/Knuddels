import * as THREE from 'three';

function walnutTexture(manager, repeatX, repeatY, rotation) {
  var texture = new THREE.TextureLoader(manager).load('assets/walnut-atelier-v1.png');
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.center.set(0.5, 0.5);
  texture.repeat.set(repeatX, repeatY);
  texture.rotation = rotation || 0;
  return texture;
}

export function towerMaterials(manager) {
  var walnut = walnutTexture(manager, 1.7, 1, 0);
  var endgrain = walnutTexture(manager, 0.78, 3.2, Math.PI / 2);
  return {
    walnut: new THREE.MeshPhysicalMaterial({ map:walnut, color:0xb0714a, roughness:.29, metalness:0, clearcoat:.31, clearcoatRoughness:.34 }),
    endgrain: new THREE.MeshPhysicalMaterial({ map:endgrain, color:0x8e4f2e, roughness:.38, metalness:0, clearcoat:.2, clearcoatRoughness:.42 }),
    brass: new THREE.MeshPhysicalMaterial({ color:0xe2b965, roughness:.2, metalness:.91, clearcoat:.22 }),
    obsidian: new THREE.MeshPhysicalMaterial({ color:0x071220, roughness:.2, metalness:.68, clearcoat:.56 }),
    velvet: new THREE.MeshPhysicalMaterial({ color:0x0c2940, roughness:.72, metalness:.08 }),
    legal: new THREE.LineBasicMaterial({ color:0xf4be48, transparent:true, opacity:.72, depthTest:true }),
    selected: new THREE.LineBasicMaterial({ color:0xffe7a1, transparent:true, opacity:.95, depthTest:false })
  };
}
