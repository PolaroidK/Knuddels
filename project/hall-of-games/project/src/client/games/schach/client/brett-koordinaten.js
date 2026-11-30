import * as THREE from 'three';

function schild(kontext) {
  kontext.beginPath();
  kontext.roundRect(7, 7, 114, 114, 19);
  kontext.fillStyle = '#132235e8';
  kontext.fill();
  kontext.lineWidth = 5;
  kontext.strokeStyle = '#d8ac50';
  kontext.stroke();
}

function beschriftung(zeichen) {
  var leinwand = document.createElement('canvas'), kontext = leinwand.getContext('2d'), textur;
  leinwand.width = 128; leinwand.height = 128;
  kontext.clearRect(0, 0, 128, 128);
  schild(kontext);
  kontext.fillStyle = '#fff0bc';
  kontext.font = '700 86px Georgia';
  kontext.textAlign = 'center';
  kontext.textBaseline = 'middle';
  kontext.fillText(zeichen, 64, 67);
  textur = new THREE.CanvasTexture(leinwand);
  textur.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map:textur, transparent:true, depthTest:false, depthWrite:false }));
}

function einlassen(mesh, x, z) {
  mesh.position.set(x, .13, z);
  mesh.scale.set(.43, .43, 1);
  mesh.renderOrder = 5;
  return mesh;
}

export function brettKoordinaten(board) {
  var gruppe = new THREE.Group(), dateien = 'abcdefgh', index;
  for (index = 0; index < 8; index += 1) {
    gruppe.add(einlassen(beschriftung(dateien.charAt(index)), -3.5 + index, 4.22));
    gruppe.add(einlassen(beschriftung(String(index + 1)), -4.08, 3.5 - index));
  }
  board.add(gruppe);
}
