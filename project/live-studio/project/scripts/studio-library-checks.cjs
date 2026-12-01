"use strict";
// Bibliothek: Sortierung, Einlesehinweise, ruhige Hintergrundabgleiche und Playlistauswahl.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Jahresspalte und natürliche Playlistsortierung.
async function checkYearAndPlaylistSorting(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("(async()=>{await qa.seed(0,false);qa.testTrackDurations=null;tracks.clear();renderLibrary()})()");
  await evaluate("tracks.set('year-new',{id:'year-new',title:'Neuer Titel',artist:'Studiotest',year:2005,duration:10});tracks.set('year-old',{id:'year-old',title:'Alter Titel',artist:'Studiotest',year:1997,duration:10});tracks.set('year-none',{id:'year-none',title:'Ohne Jahr',artist:'Studiotest',duration:10});renderLibrary()");
  assert.deepEqual((await evaluate("[...document.querySelectorAll('.track-year-cell')].map(node=>node.textContent)")).sort(),['1997','2005','—']);
  await evaluate("document.querySelector('[data-sort=year]').click()");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.track-year-cell')].map(node=>node.textContent)"),['—','1997','2005'],'Jahr wird aus Dateimetadaten angezeigt und numerisch sortiert');
  for(const mode of ['dark','light']) {
    await evaluate(`qa.setMode('${mode}')`);await delay(50);
    assert.equal(await evaluate("[...document.querySelectorAll('.track-year-cell')].every(node=>node.clientWidth>=node.scrollWidth)"),true,'Jahreszahlen passen in beiden Farbschemata');
  }
  await evaluate("tracks.clear();renderLibrary();document.querySelector('[data-sort=title]').click()");
  await evaluate("qa.savedPlaylists=qa.playlists();qa.replacePlaylists(['Zebra','10 Mix','2 Mix','Äther','1 Mix','Balladen'].map((name,index)=>({id:'sort-'+index,name,type:'manual',trackIds:[]})));renderPlaylists()");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.playlist-card strong')].map(node=>node.textContent)"),['1 Mix','2 Mix','10 Mix','Äther','Balladen','Zebra'],'Playlistnamen werden natürlich nach Zahlen und Alphabet sortiert');
  await evaluate("qa.replacePlaylists(qa.savedPlaylists);delete qa.savedPlaylists");
}

// Einlesefehler, Detaildialog und unveränderte Hintergrundabgleiche.
async function checkIssuesAndBackgroundSync(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  await evaluate("qa.closeMicrophone(); qa.useSystemDefault = false; qa.showLibraryIssue()");
  const libraryIssue = await evaluate("qa.libraryIssueSnapshot()");
  assert.equal(libraryIssue.detailsVisible, true);
  assert.equal(libraryIssue.textFits, true, "der Bibliothekshinweis wird nicht horizontal abgeschnitten");
  assert.ok(libraryIssue.collectionFont >= 13 && libraryIssue.autoDjFont >= 12,
    "Sammlungsreiter und die kompakte Mixpilot-Statuszeile bleiben lesbar");
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-library-issue.png'), (await captureStudioPage()).toPNG());
  await evaluate("document.querySelector('#library-issues-details').click()");
  assert.equal((await evaluate("qa.libraryIssueSnapshot()")).dialogOpen, true);
  assert.match((await evaluate("qa.libraryIssueSnapshot()")).dialogText, /Defekter Prüftitel\.mp3/);
  assert.match((await evaluate("qa.libraryIssueSnapshot()")).dialogText, /MP3 gelesen/);
  await delay(100);
  await fs.writeFile(path.join(work, 'studio-library-issue-details.png'), (await captureStudioPage()).toPNG());
  await evaluate("document.querySelector('#library-issues-dialog').close(); qa.clearLibraryIssue()");
  assert.equal((await evaluate("qa.libraryIssueSnapshot()")).detailsVisible, false);
  for (const [width,height,mode] of [[1758,920,'dark'],[1758,920,'light'],[1454,760,'dark'],[1454,760,'light']]) {
    win.setSize(width,height);
    await evaluate(`qa.setMode('${mode}'); qa.seedStatusCatalog()`);
    await delay(100);
    await evaluate("qa.observeLibrary()");
    const beforeChecks=await evaluate("qa.libraryStability()");
    await evaluate("qa.backgroundChecks()");
    await delay(70);
    const afterChecks=await evaluate("qa.libraryStability()");
    assert.equal(afterChecks.text,'Bibliothek bereit');
    assert.equal(afterChecks.mutations,0,"unveränderte Hintergrundabgleiche verändern keine sichtbaren Bibliothekselemente");
    assert.equal(afterChecks.sameRow,true,"vorhandene Titelzeilen bleiben erhalten");
    assert.equal(afterChecks.sameFocus,true,"der Tastaturfokus bleibt beim bedienten Titel");
    assert.equal(afterChecks.footerTop,beforeChecks.footerTop,"der Statusbereich springt nicht in der Höhe");
    assert.equal(afterChecks.footerHeight,beforeChecks.footerHeight);
    assert.ok(afterChecks.alignmentError<=1,"Liveübertragung bleibt bündig am rechten Headerrand");
    await fs.writeFile(path.join(work,`studio-library-steady-${width}-${mode}.png`),(await captureStudioPage()).toPNG());
    await evaluate("qa.finishLibraryObservation()");
  }
  await evaluate("qa.libraryProgress({phase:'reading',current:20,total:1050})");
  assert.match((await evaluate("qa.libraryStability()")).text,/Prüfe Titel 20 von 1050/,"ausdrücklich gestartetes Einlesen zeigt weiterhin Fortschritt");
  await evaluate("qa.statusCatalog.tracks.push({id:'status-new',title:'Neu eingelesen',artist:'Prüfinterpret',duration:60}); qa.libraryChanged({kind:'music',catalog:qa.statusCatalog})");
  assert.match((await evaluate("qa.libraryStability()")).text,/1 neuer Titel/,"tatsächlich neue Musik wird weiter sichtbar übernommen");
  await evaluate("qa.clearLibraryIssue(); qa.setMode('dark')");
  win.setSize(1758,920);
}

// Freie Genres und feste Jahrzehnte für automatische Playlists.
async function checkPlaylistSelection(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  const playlistSelection = await evaluate("qa.checkPlaylistSelection()");
  assert.equal(playlistSelection.emptyGenres.length, 0, "ohne Bibliothek werden keine Genre-Vorgaben erfunden");
  assert.equal(playlistSelection.emptyEnabled, true, "eine automatische Playlist kann vor dem Import angelegt werden");
  assert.ok(playlistSelection.populatedGenres.some(option => option.value === 'Dream Pop'));
  assert.ok(playlistSelection.populatedGenres.some(option => option.value === 'Uh La La La'));
  assert.ok(playlistSelection.populatedGenres.some(option => option.value === 'Nü Jazz / Ätherklänge'));
  assert.deepEqual(playlistSelection.dreamIds, ['multi'], "freie Genres treffen einzelne strukturierte Mehrfachwerte");
  assert.deepEqual(playlistSelection.genreIds, ["psy"], "Psytrance übernimmt nur Titel mit passendem Genre");
  assert.equal(playlistSelection.decadeOptions.length, 15);
  assert.deepEqual(playlistSelection.decadeOptions[0], { value: "1950", label: "50er" });
  assert.deepEqual(playlistSelection.decadeOptions.at(-1), { value: "2090", label: "2090er" });
  assert.deepEqual(playlistSelection.decadeIds, ["psy"], "die 90er-Playlist verwendet die Jahresangabe unabhängig vom Genre und schließt das Ankerjahr 1990 aus");
  return playlistSelection;
}

module.exports = { checkYearAndPlaylistSorting, checkIssuesAndBackgroundSync, checkPlaylistSelection };
