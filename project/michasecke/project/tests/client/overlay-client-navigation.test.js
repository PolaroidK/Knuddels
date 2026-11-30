'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const source=fs.readFileSync(path.resolve(__dirname,'..','..','src','client','app','overlay-navigation.js'),'utf8');
let keydown,loads=0,closes=0,focused;
function view(id){
  const stage={scrollTop:100,focus(){focused='stage-'+id},setAttribute(name,value){this[name]=value}};
  return {id,stage,focus(){focused=id},classList:{toggle(){}},querySelector:()=>stage};
}
const views=[view('view-moments'),view('view-today')];
const document={querySelector:selector=>selector==='.view.active .stage'?views.find(v=>v.id==='view-'+client.currentView).stage:views.find(v=>v.id==='view-'+client.currentView),querySelectorAll:selector=>selector==='.view'?views:[],addEventListener:(type,handler)=>{if(type==='keydown')keydown=handler}};
const client={currentView:'moments',isOverlay:true,make:()=>({setAttribute:()=>{}}),loadView:()=>{loads++},closeOverlay:()=>{closes++}};
vm.runInNewContext(source,{document,window:{MichaseckeClient:client}});
assert.strictEqual(client.showOverlayView('moments',false),true);assert.strictEqual(loads,0,'Der erste Render darf das Overlay nicht schließen oder neu laden.');
assert.strictEqual(client.showOverlayView('today',true),true);assert.strictEqual(client.currentView,'today');assert.strictEqual(loads,1,'Ein Bereichswechsel aktualisiert dieselbe Overlay-Session.');
assert.strictEqual(focused,'view-today','Der Fokus folgt dem geöffneten Bereich.');
assert.strictEqual(views[1].stage.scrollTop,0,'Ein Bereichswechsel beginnt am Anfang des Inhalts.');
client.focusOverlayContent();assert.strictEqual(focused,'stage-view-today');
assert.strictEqual(client.showOverlayView('admin',true),false,'Die Verwaltung bleibt außerhalb der Inhalts-Overlays.');
client.bindOverlayNavigation();keydown({key:'Escape'});assert.strictEqual(closes,1,'Escape schließt nur das aktive Overlay.');
