"use strict";
const assert = require("node:assert/strict");

module.exports = async function checkTableColumns({ win, evaluate, delay }) {
  const original = await evaluate("({profile:activeProfileId,key:preferenceKey('library-columns'),stored:localStorage.getItem(preferenceKey('library-columns'))})");
  const metrics = () => evaluate(`(() => {
    const head=[...document.querySelectorAll('.library-panel .table-head > span')].slice(0,5);
    const row=[...document.querySelector('.library-panel .track-row').children].slice(0,5);
    return {widths:head.map(cell=>cell.getBoundingClientRect().width),aligned:head.every((cell,index)=>Math.abs(cell.getBoundingClientRect().left-row[index].getBoundingClientRect().left)<1),overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  try {
    await evaluate("localStorage.removeItem(preferenceKey('library-columns'));loadProfilePreferences()");
    await delay(80);
    const before = await metrics();
    const handle = await evaluate("(()=>{const r=document.querySelector('.library-panel .column-resize-handle').getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()");
    win.webContents.sendInputEvent({type:"mouseMove",...handle});
    win.webContents.sendInputEvent({type:"mouseDown",...handle,button:"left",clickCount:1});
    win.webContents.sendInputEvent({type:"mouseMove",x:handle.x+35,y:handle.y,button:"left"});
    win.webContents.sendInputEvent({type:"mouseUp",x:handle.x+35,y:handle.y,button:"left",clickCount:1});
    await delay(80);
    const after = await metrics();
    assert.ok(after.widths[0]>before.widths[0]+30,"Mausziehen verbreitert die Titelspalte");
    assert.ok(after.widths[1]<before.widths[1]-30,"die Nachbarspalte gibt den Platz frei");
    assert.equal(after.aligned,true,"Spaltenüberschriften und Zeilen bleiben bündig");
    assert.equal(after.overflow,false);
    const stored = await evaluate("localStorage.getItem(preferenceKey('library-columns'))");
    assert.ok(stored,"Spaltenbreiten werden im aktiven Profil gespeichert");
    await evaluate("document.querySelector('.library-panel').style.removeProperty('--library-columns');loadProfilePreferences()");
    assert.ok(Math.abs((await metrics()).widths[0]-after.widths[0])<1,"erneutes Laden stellt die gespeicherte Breite wieder her");
    await evaluate("activeProfileId='isolated-column-check';localStorage.removeItem(preferenceKey('library-columns'));loadProfilePreferences()");
    assert.ok(Math.abs((await metrics()).widths[0]-before.widths[0])<1,"ein anderes Profil übernimmt keine fremden Spaltenbreiten");
    await evaluate(`activeProfileId=${JSON.stringify(original.profile)};loadProfilePreferences()`);
    await evaluate("document.querySelector('.library-panel .column-resize-handle').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))");
    assert.equal(await evaluate("localStorage.getItem(preferenceKey('library-columns'))"),null,"Doppelklick setzt die Breiten zurück");
    assert.ok(Math.abs((await metrics()).widths[0]-before.widths[0])<1);
    console.log("Tabellenspalten: echte Mausereignisse, bündige Zeilen, Speicherung, Profiltrennung und Zurücksetzen geprüft.");
  } finally {
    await evaluate(`activeProfileId=${JSON.stringify(original.profile)};${original.stored===null?`localStorage.removeItem(${JSON.stringify(original.key)})`:`localStorage.setItem(${JSON.stringify(original.key)},${JSON.stringify(original.stored)})`};loadProfilePreferences()`);
  }
};
