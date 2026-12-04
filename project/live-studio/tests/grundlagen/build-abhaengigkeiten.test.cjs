"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createRequire } = require("node:module");
const { EventEmitter } = require("node:events");
const { spawnSync } = require("node:child_process");
const { glob } = require("../../tools/node-gyp-glob");
const { testTools } = require("../hilfen/voraussetzungen.cjs");
const root = path.resolve(__dirname, "../..");

test("node-gyp-Dateileser erhält Dateien und Reihenfolge; echte Verbraucher wählen Solution oder Make", async () => {
  assert.equal(process.platform,"win32","Der echte node-gyp-Verbraucherzweig benötigt Windows");
  await fs.mkdir(path.join(root,"../../build/live-studio/test-work"),{recursive:true});
  const work = await fs.mkdtemp(path.join(root,"../../build/live-studio/test-work/node-gyp-glob-"));
  const previous = process.cwd();
  try {
    process.chdir(work);
    assert.deepEqual(await glob("build/*.sln",{expandDirectories:false}),[]);
    await fs.mkdir("build");
    for (const name of ["Zeta.sln","Äther Grüße.sln",".versteckt.sln","A.mk",".versteckt.mk","unpassend.txt"])
      await fs.writeFile(path.join("build",name),"");
    await fs.mkdir("build/fake.sln");await fs.mkdir("build/fake.mk");
    const order=(await fs.readdir("build",{withFileTypes:true})).filter(e=>e.isFile()&&e.name.endsWith(".sln")&&!e.name.startsWith("."))
      .map(e=>"build/"+e.name);
    assert.deepEqual(await glob("build/*.sln",{expandDirectories:false}),order);
    assert.deepEqual(await glob("build/*.mk",{expandDirectories:false}),["build/A.mk"]);
    testTools();
    const gypPaths=[require.resolve("node-gyp/package.json"),path.join(root,"../../build/live-studio/test-tools/firebase-cli/node_modules/node-gyp/package.json")];
    const config={target_defaults:{default_configuration:"Release"},variables:{target_arch:"x64",nodedir:work,python:"unused",msbuild_path:"controlled-msbuild.exe"}};
    await fs.writeFile("build/config.gypi",JSON.stringify(config));
    for(const gypPath of gypPaths){
    const consumerRequire=createRequire(gypPath);
    assert.ok(["12.4.0","13.1.0"].includes(consumerRequire("./package.json").version));
    const consumerSource=await fs.readFile(consumerRequire.resolve("./lib/build.js"),"utf8");
    const patterns=[...consumerSource.matchAll(/glob\('([^']+)', \{ expandDirectories: false \}\)/g)].map(match=>match[1]);
    assert.deepEqual(patterns,["build/*.sln","build/*.mk"],"Beide installierten node-gyp-Stände verwenden ausschließlich die geprüften festen Aufrufe");
    const installed=consumerRequire("tinyglobby");
    assert.equal(consumerRequire("tinyglobby/package.json").name,"@mischwerk/node-gyp-glob");
    assert.equal(await fs.readFile(consumerRequire.resolve("tinyglobby"),"utf8"),await fs.readFile(path.join(root,"tools/node-gyp-glob/index.cjs"),"utf8"));
    assert.deepEqual(await installed.glob("build/*.sln",{expandDirectories:false}),order);
    const build=consumerRequire("./lib/build.js"),calls=[];
    const gyp={opts:{make:process.execPath},spawn(command,args){calls.push({command,args:[...args]});const child=new EventEmitter();setImmediate(()=>child.emit("exit",0,null));return child;}};
    await build(gyp,[]);
    assert.equal(calls[0].command,"controlled-msbuild.exe");assert.equal(calls[0].args[0],order[0]);
    assert.ok(calls[0].args.includes("/p:Configuration=Release;Platform=x64"));
    for(const name of ["Zeta.sln","Äther Grüße.sln"])await fs.unlink(path.join("build",name));
    await build(gyp,[]);
    assert.equal(calls[1].command,process.execPath);assert.ok(calls[1].args.includes("build"));
    assert.ok(calls[1].args.includes("BUILDTYPE=Release"),"Die echte node-gyp-Make-Ausweichstrecke verwendet das mk-Muster");
    for(const name of ["Zeta.sln","Äther Grüße.sln"])await fs.writeFile(path.join("build",name),"");
    }
  } finally { process.chdir(previous); }
});

test("Dateisymlink-Metadaten, Verzeichnislinks und Verschwinden an kontrollierter FS-Grenze", async () => {
  // Windows erlaubt hier keine Dateisymlink-Anlage ohne zusätzliche Systemrechte.
  // Dirent-/Linkauflösung ist deshalb kontrolliert; Zieldateien und Stat-Ergebnisse sind echt.
  const work=await fs.mkdtemp(path.join(root,"../../build/live-studio/test-work/node-gyp-glob-"));
  await fs.writeFile(path.join(work,"Ziel.sln"),"");await fs.mkdir(path.join(work,"Ordner.sln"));
  await fs.writeFile(path.join(work,"Verschwindet.sln"),"");
  const readdir=fs.readdir,stat=fs.stat;
  const names=["Z-Link.sln","A-Link.sln","Ordner.sln","Defekt.sln","Rennen.sln"];
  fs.readdir=async()=>names.map(name=>({name,isFile:()=>false,isSymbolicLink:()=>true}));
  fs.stat=async filename=>{
    const name=path.basename(filename);
    if(name==="Rennen.sln") {await fs.unlink(path.join(work,"Verschwindet.sln"));return stat(path.join(work,"Verschwindet.sln"));}
    return stat(path.join(work,name.endsWith("-Link.sln")?"Ziel.sln":name));
  };
  try { assert.deepEqual(await glob("build/*.sln",{expandDirectories:false}),["build/Z-Link.sln","build/A-Link.sln"]); }
  finally { fs.readdir=readdir;fs.stat=stat; }
});

test("Unbekannte Muster, Optionen und Extglob-Angriffe scheitern vor einem Parser", async () => {
  const started=performance.now();
  for(const pattern of ["+(*)","+(*a)","a".repeat(200000),"build/**/*.sln","../*.sln",["build/*.sln"]])
    await assert.rejects(glob(pattern,{expandDirectories:false}),TypeError);
  for(const options of [undefined,{}, {expandDirectories:true}, {expandDirectories:false,cwd:"elsewhere"}])
    await assert.rejects(glob("build/*.sln",options),TypeError);
  assert.ok(performance.now()-started<1000,"Bösartige Muster werden ohne Regex-Auswertung unmittelbar abgewiesen");
});

test("Beide Lockdateien enthalten keinen verwundbaren Globparser und echte Adaptermetadaten", async () => {
  for(const filename of ["package-lock.json","tools/firebase-cli/package-lock.json"]){
    const lock=JSON.parse(await fs.readFile(path.join(root,filename),"utf8"));
    assert.ok(!Object.keys(lock.packages).some(key=>key.endsWith("/picomatch")||key.endsWith("/fdir")));
    const adapters=Object.values(lock.packages).filter(value=>value.name==="@mischwerk/node-gyp-glob");
    assert.equal(adapters.length,1);assert.equal(adapters[0].version,"1.0.0");
  }
});

// Einmalige Gegenprobe beim Sicherheitsabschluss, nicht Teil jedes späteren Builds.
test("Bekannte picomatch-4.0.7-ReDoS-Gegenprobe wird im Kindprozess zeitlich beendet", {skip:!process.env.MISCHWERK_REDOS_BASELINE}, () => {
  const baseline=path.resolve(process.env.MISCHWERK_REDOS_BASELINE);
  assert.equal(require(path.join(baseline,"package.json")).version,"4.0.7");
  const code=`const match=require(${JSON.stringify(baseline)})("+(*a)");console.log(match(${JSON.stringify("a".repeat(40)+"!")}));`;
  const result=spawnSync(process.execPath,["-e",code],{timeout:1500,windowsHide:true,encoding:"utf8"});
  assert.equal(result.error?.code,"ETIMEDOUT","Der tatsächliche alte Parser zeigt am Angriff die begrenzte Zeitüberschreitung");
  assert.equal(result.status,null);
});
