const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(width,height){
  const options={viewport:{clientWidth:width,clientHeight:height,scrollLeft:0,scrollTop:0},board:{style:{}},smaller:{},larger:{},fit:{},hint:{},point:position=>position?{x:12,y:12}:{x:12,y:94.5}};
  const context={window:{addEventListener(){}}};vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../src/client/app/hog-board-viewport.js'),'utf8'),context);
  return {options,api:context.window.HogBoardViewport.create(options)};
}
test('hält das vergrößerte Brett quadratisch und erreicht obere wie untere Felder auf schmaler Ansicht',()=>{
  const {options:o,api}=fixture(360,410);api.refresh();assert.equal(o.board.style.width,'360px');assert.equal(o.board.style.height,'360px');
  o.larger.onclick();o.larger.onclick();assert.equal(o.board.style.width,'720px');assert.equal(o.board.style.height,'720px');assert.equal(o.larger.disabled,true);
  api.focus(0);assert.ok(o.viewport.scrollTop>200);api.focus(100);assert.equal(o.viewport.scrollTop,0);assert.equal(o.fit.textContent,'Ganzes Brett');assert.match(o.fit.title,/200 %/);
  api.reset();assert.equal(o.board.style.width,'360px');assert.equal(o.viewport.scrollTop,0);assert.equal(o.viewport.scrollLeft,0);assert.equal(o.smaller.disabled,true);
});
test('erhält bei geringer Höhe erreichbare Geometrie mit stets eindeutigem Zoomreset',()=>{
  const {options:o,api}=fixture(830,150);api.refresh();assert.equal(o.board.style.width,'400px');assert.equal(o.board.style.height,'400px');assert.equal(o.fit.textContent,'Ganzes Brett');
  api.focus(0);assert.ok(o.viewport.scrollTop>200);o.viewport.clientHeight=600;api.refresh();assert.equal(o.board.style.width,'900px');assert.equal(o.board.style.height,'900px');
});
