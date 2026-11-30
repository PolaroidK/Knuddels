import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PMREMGenerator } from 'three';
import { senken } from './qualitaetsstufen.js';
import { kameraSteuerung } from './kamera-steuerung.js';
import { auswahl } from './figuren-auswahl.js';
import { figurenDarstellung } from './figuren-darstellung.js';
import { brettMaterial } from './brett-material.js';
import { brettRahmen } from './brett-rahmen.js';
import { brettKoordinaten } from './brett-koordinaten.js';
var namen = ['', 'bauer', 'springer', 'laeufer', 'turm', 'dame', 'koenig'];
function modelle() { return ['weiss-bauer','weiss-springer','weiss-laeufer','weiss-turm','weiss-dame','weiss-koenig','schwarz-bauer','schwarz-springer','schwarz-laeufer','schwarz-turm','schwarz-dame','schwarz-koenig']; }
function feldrahmen(material, ausdehnung, dicke, hoehe, y) { var group = new THREE.Group(), kante = ausdehnung / 2 - dicke / 2, teile = [[0,-kante,ausdehnung,dicke], [0,kante,ausdehnung,dicke], [-kante,0,dicke,ausdehnung], [kante,0,dicke,ausdehnung]]; teile.forEach(function (teil) { var segment = new THREE.Mesh(new THREE.BoxGeometry(teil[2],hoehe,teil[3]), material); segment.position.set(teil[0],y,teil[1]); segment.castShadow = false; segment.receiveShadow = false; group.add(segment); }); group.visible = false; return group; }
function auswahlrahmen() { return feldrahmen(new THREE.MeshStandardMaterial({ color:0xf4d77a, emissive:0x603b08, emissiveIntensity:.92, metalness:.82, roughness:.22 }), .9, .052, .05, .045); }
function zielmarkierungen() { var group = new THREE.Group(), frei = new THREE.MeshStandardMaterial({ color:0xb79a54, emissive:0x2b210c, emissiveIntensity:.38, metalness:.78, roughness:.25 }), schlagen = new THREE.MeshStandardMaterial({ color:0xc47b50, emissive:0x3b160b, emissiveIntensity:.46, metalness:.8, roughness:.24 });
  function marker(art) { return feldrahmen(art === 'schlagen' ? schlagen : frei, .7, .034, .026, .032); }
  return { gruppe:group, aktualisieren:function (moves, felder) { var gesehen = {}; (moves || []).forEach(function (move) { var art = move.capture ? 'schlagen' : 'frei', key = move.to + ':' + art, point = felder[window.HogChessRules.name(move.to)], node; if (!point || gesehen[key]) { return; } gesehen[key] = true; node = group.getObjectByName(key); if (!node) { node = marker(art); node.name = key; group.add(node); } node.position.set(point.x,.028,point.z); node.visible = true; }); group.children.forEach(function (node) { if (!gesehen[node.name]) { node.visible = false; } }); group.visible = Object.keys(gesehen).length > 0; } };
}
export async function szeneAufbau(host, qualitaet, felder, lader, debug, auswaehlen, ersterFrame) {
  var stufe = qualitaet, renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, .1, 50), gruppe = new THREE.Group(), selection = auswahlrahmen(), ziele = zielmarkierungen(), selectionIndex = null, seite = null, rahmenGesetzt = false, breite = 0, hoehe = 0, slow = 0, light;
  renderer.domElement.className = 'schach-webgl'; renderer.setPixelRatio(stufe.pixelRatio); renderer.setClearColor(0x09111c, 1); renderer.shadowMap.enabled = stufe.schatten; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.textContent = ''; host.appendChild(renderer.domElement); scene.add(gruppe); scene.add(selection); scene.add(ziele.gruppe); scene.add(new THREE.HemisphereLight(0xfff2d0, 0x162236, 2.1)); light = new THREE.DirectionalLight(0xffddb3, 3.2); light.position.set(-5,9,6); light.castShadow = stufe.schatten; scene.add(light);
  if (stufe.umgebung) { try { var pmrem = new PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; pmrem.dispose(); } catch (error) { debug.error('Umgebung', error); } }
  function size() { var w = Math.max(1,host.clientWidth), h = Math.max(1,host.clientHeight); if (w === breite && h === hoehe) { return; } breite = w; hoehe = h; renderer.setSize(w,h,false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function drosseln() { stufe = senken(stufe); renderer.setPixelRatio(stufe.pixelRatio); renderer.shadowMap.enabled = stufe.schatten; light.castShadow = stufe.schatten; scene.environment = null; debug.push('Qualitätsstufe', stufe.id); }
  function render() { var start = performance.now(); size(); renderer.render(scene,camera); if (performance.now() - start > 45) { slow += 1; } else { slow = 0; } if (slow > 20 && stufe.id !== 'niedrig') { drosseln(); slow = 0; } }
  var steuerung = kameraSteuerung(renderer.domElement, camera, render); steuerung.reset(false);
  var cube = new THREE.Mesh(new THREE.BoxGeometry(.45,.45,.45), new THREE.MeshStandardMaterial({ color:0xe9cb7e })); cube.position.set(0,.8,0); gruppe.add(cube); render(); ersterFrame(); debug.push('Testwürfel', 'gerendert'); gruppe.remove(cube);
  var board = await lader.hole('brett'); if (!board) { throw new Error('brett.glb konnte nicht geladen werden.'); } await brettMaterial(window.HogAssetUrl || function (path) { return path; }, board); brettRahmen(board); brettKoordinaten(board); gruppe.add(board); render(); debug.push('brett.glb', 'mit Navy-Gold-Vorlage, Nussbaumrahmen und blickstabilen Koordinaten gerendert');
  var pawn = await lader.hole('weiss-bauer'); if (!pawn) { throw new Error('weiss-bauer.glb konnte nicht geladen werden.'); } pawn.position.set(felder.e2.x,0,felder.e2.z); gruppe.add(pawn); render(); debug.push('weiss-bauer.glb', 'gerendert'); gruppe.remove(pawn);
  await Promise.all(modelle().map(function (name) { return lader.hole(name); })); debug.push('Alle Figuren', '12 Modelle geladen und dekodiert');
  var darstellung=figurenDarstellung(gruppe,felder,lader,function(){return stufe;},render);
  async function update(state,selected) {
    var selectedPoint,ziehbare;
    if(arguments.length>1){selectionIndex=selected;}else if(state.phase!=='active'||state.turn!=='you'){selectionIndex=null;}
    if(seite!==state.side){seite=state.side;steuerung.reset(state.side==='b');}
    selectedPoint=selectionIndex===null||selectionIndex===undefined?null:felder[window.HogChessRules.name(selectionIndex)];
    selection.visible=!!selectedPoint;if(selectedPoint){selection.position.set(selectedPoint.x,0,selectedPoint.z);}
    ziehbare=selectedPoint?(state.legal||[]).filter(function(move){return move.from===selectionIndex;}).map(function(move){return {to:move.to,capture:!!(state.board[move.to]||move.ep)};}):[];
    ziele.aktualisieren(ziehbare,felder);await darstellung.update(state);
    if(!rahmenGesetzt){rahmenGesetzt=true;steuerung.frame(new THREE.Box3().setFromObject(gruppe));}render();
  }
  auswahl(renderer.domElement, camera, scene, felder, auswaehlen); return { update:update, camera:function (action) { steuerung.action(action); }, renderer:renderer, resize:function(){size();steuerung.resize();} };
}
