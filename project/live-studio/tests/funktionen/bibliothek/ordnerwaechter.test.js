"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createLibraryWatcher } = require("../../../src/library-watcher");

async function waitFor(predicate, message, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(message);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function main() {
  const work = path.resolve(__dirname, "../../../../../build/live-studio/test-work");
  await fs.mkdir(work, {recursive:true});
  const removeFixture = async directory => {
    if (!path.resolve(directory).startsWith(work + path.sep)) throw new Error("Prüfverzeichnis liegt außerhalb des lokalen Prüfbereichs.");
    await fs.rm(directory, {recursive:true,force:true});
  };
  const root = await fs.mkdtemp(path.join(work, "library-watch-"));
  const received = [];
  const observedFiles = [];
  const errors = [];
  const watcher = createLibraryWatcher((kind) => {
    received.push(`${kind}:${Date.now()}`);
    observedFiles.push(require("node:fs").readdirSync(root));
  }, (kind) => errors.push(kind), 25,
    { pollIntervalMs: 50 });
  const first = path.join(root, "Neuer Titel.mp3");
  const renamed = path.join(root, "Umbenannter Titel.mp3");
  try {
    watcher.watch("music", root);
    await new Promise((resolve) => setTimeout(resolve, 60));
    await fs.writeFile(first, "eins");
    await waitFor(() => observedFiles.some(names=>names.includes(path.basename(first))), "Die hinzugefügte Datei wurde nicht erkannt.");
    await fs.rename(first, renamed);
    await waitFor(() => observedFiles.some(names=>names.includes(path.basename(renamed))&&!names.includes(path.basename(first))), "Die umbenannte Datei wurde nicht erkannt.");
    await fs.unlink(renamed);
    await waitFor(() => observedFiles.some(names=>names.length===0), "Die gelöschte Datei wurde nicht erkannt.");
    assert.equal(errors.length, 0);
  } finally {
    watcher.close();
    await removeFixture(root);
  }

  const retryRoot = await fs.mkdtemp(path.join(work, "library-poll-"));
  const polled = [];
  const pollErrors = [];
  let unreadable = true;
  const failedNativeWatch = (_folder, _options, listener) => {
    const failed = new EventEmitter();
    failed.close = () => {};
    setImmediate(() => failed.emit("error", new Error("watch unavailable")));
    return failed;
  };
  const pollingWatcher = createLibraryWatcher((kind) => polled.push(kind), (kind) => pollErrors.push(kind), 20, {
    pollIntervalMs: 50,
    watch: failedNativeWatch,
    readSnapshot: async (folder) => {
      if (unreadable) throw new Error("folder unreadable");
      const entries = await fs.readdir(folder);
      return entries.sort().join("\n");
    },
  });
  try {
    pollingWatcher.watch("music", retryRoot);
    await waitFor(() => pollErrors.length > 0, "Der unlesbare Ordner wurde nicht gemeldet.");
    unreadable = false;
    await new Promise((resolve) => setTimeout(resolve, 80));
    await fs.writeFile(path.join(retryRoot, "Abgleich.mp3"), "zwei");
    await waitFor(() => polled.length > 0, "Der periodische Abgleich hat den ausgefallenen Watcher nicht ersetzt.");
    assert.equal(pollErrors.includes("music"), true);
  } finally {
    pollingWatcher.close();
    await removeFixture(retryRoot);
  }

  // Windows kann Änderungsmeldungen ohne veränderte Audiodateien liefern.
  let notify, fingerprint = "unverändert", reads = 0, refreshes = 0;
  const quietWatcher = createLibraryWatcher(()=>refreshes++,()=>assert.fail("unerwarteter Abgleichfehler"),5,{
    pollIntervalMs:30,
    watch:(_folder,_options,callback)=>{notify=callback;const watch=new EventEmitter();watch.close=()=>{};return watch;},
    readSnapshot:async()=>{reads++;return fingerprint;},
  });
  try {
    quietWatcher.watch("music", root);
    await waitFor(()=>reads>0,"Der Anfangsstand wurde nicht gelesen.");
    for (let i=0;i<27;i++) notify("change","Unveraenderter Titel.mp3");
    notify("rename","cover.tmp");
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(refreshes,0,"27 unveränderte MP3-Meldungen und eine andere Datei lösen keinen Neuaufbau aus");
    fingerprint="ein Titel hinzugefügt";
    notify("rename","Neuer Titel.mp3");
    await waitFor(()=>refreshes===1,"Eine tatsächliche Änderung wurde nicht gemeldet.");
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(refreshes,1,"der periodische Abgleich meldet dieselbe Änderung nicht ein zweites Mal");
    fingerprint="Titel umbenannt";
    notify("rename","Umbenannter Titel.mp3");
    await waitFor(()=>refreshes===2,"Eine zweite Änderung wurde nicht erkannt.");
  } finally { quietWatcher.close(); }

  let failOld, currentNotify;
  const staleErrors=[];
  const switched = createLibraryWatcher(()=>assert.fail("veralteter Ordner löst keinen Abgleich aus"),kind=>staleErrors.push(kind),5,{
    pollIntervalMs:1000,
    watch:(_folder,_options,callback)=>{currentNotify=callback;const watch=new EventEmitter();watch.close=()=>{};return watch;},
    readSnapshot:folder=>folder==="alt"?new Promise((_resolve,reject)=>{failOld=reject;}):Promise.resolve("neu"),
  });
  try {
    switched.watch("music","alt");
    const oldNotify=currentNotify;
    switched.watch("music","neu");
    failOld(new Error("Alter Ordner nicht mehr erreichbar"));
    oldNotify("change","Alt.mp3");
    await new Promise(resolve=>setTimeout(resolve,30));
    assert.deepEqual(staleErrors,[],"verspätete Fehler eines abgewählten Ordners bleiben verworfen");
  } finally { switched.close(); }

  let changingNotify, releaseSnapshot, snapshotValue="Anfang", deferSnapshot=false, concurrentRefreshes=0;
  const concurrent = createLibraryWatcher(()=>concurrentRefreshes++,()=>assert.fail("unerwarteter Fehler"),5,{
    pollIntervalMs:1000,
    watch:(_folder,_options,callback)=>{changingNotify=callback;const watch=new EventEmitter();watch.close=()=>{};return watch;},
    readSnapshot:()=>deferSnapshot?new Promise(resolve=>{releaseSnapshot=resolve;deferSnapshot=false;}):Promise.resolve(snapshotValue),
  });
  try {
    concurrent.watch("music","Prüfordner");
    await new Promise(resolve=>setTimeout(resolve,10));
    deferSnapshot=true;
    changingNotify("rename","Erster Name.mp3");
    await waitFor(()=>releaseSnapshot,"Die verzögerte Bestandsprüfung wurde nicht gestartet.");
    snapshotValue="Letzter Name";
    changingNotify("rename","Letzter Name.mp3");
    releaseSnapshot("Zwischenstand während der Umbenennung");
    await waitFor(()=>concurrentRefreshes>0,"Die aktuelle Änderung wurde nicht übernommen.");
    await new Promise(resolve=>setTimeout(resolve,30));
    assert.equal(concurrentRefreshes,1,"ein während der Prüfung veralteter Zwischenstand wird verworfen");
  } finally { concurrent.close(); }

  console.log(JSON.stringify({
    fileAdded: true,
    fileRenamed: true,
    fileRemoved: true,
    unreadableFolderReported: true,
    pollingRecoversWhenNativeWatcherFails: true,
    unchangedNativeEventsIgnored:true,
    pollDoesNotDuplicateNativeRefresh:true,
    staleFolderEventsIgnored:true,
    changesDuringSnapshotAreRechecked:true,
  }, null, 2));
}

test("Der Ordnerwächter übernimmt Dateiänderungen gebündelt", main);
