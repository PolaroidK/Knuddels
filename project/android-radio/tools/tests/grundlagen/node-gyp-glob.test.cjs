'use strict';
const TOOLS = require('node:path').resolve(__dirname, '../..');
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {createRequire}=require('node:module'),{EventEmitter}=require('node:events');
const {glob}=require('../../node-gyp-glob');
const root=path.resolve(TOOLS,'..');

test('Installierter node-gyp verwendet den begrenzten Leser für seine beiden echten Muster',async()=>{
 const consumer=createRequire(require.resolve('node-gyp/package.json'));
 assert.equal(consumer('./package.json').version,'13.1.0');
 const source=await fs.readFile(consumer.resolve('./lib/build.js'),'utf8');
 assert.deepEqual([...source.matchAll(/glob\('([^']+)', \{ expandDirectories: false \}\)/g)].map(x=>x[1]),['build/*.sln','build/*.mk']);
 assert.equal(consumer('tinyglobby/package.json').name,'@mischwerk/node-gyp-glob');
 assert.equal(await fs.readFile(consumer.resolve('tinyglobby'),'utf8'),await fs.readFile(path.join(TOOLS,'node-gyp-glob/index.cjs'),'utf8'));
 const workRoot=path.join(root,'../../build/android-radio/tool-glob-tests');await fs.mkdir(workRoot,{recursive:true});
 const work=await fs.mkdtemp(path.join(workRoot,'consumer-')),previous=process.cwd();
 try{
  process.chdir(work);assert.deepEqual(await glob('build/*.sln',{expandDirectories:false}),[]);await fs.mkdir('build');
  for(const name of ['Zeta.sln','Äther Grüße.sln','.versteckt.sln','A.mk','unpassend.txt'])await fs.writeFile(path.join('build',name),'');
  await fs.mkdir('build/Ordner.sln');
  const expected=(await fs.readdir('build',{withFileTypes:true})).filter(x=>x.isFile()&&x.name.endsWith('.sln')&&!x.name.startsWith('.')).map(x=>'build/'+x.name);
  assert.deepEqual(await consumer('tinyglobby').glob('build/*.sln',{expandDirectories:false}),expected);
  assert.deepEqual(await glob('build/*.mk',{expandDirectories:false}),['build/A.mk']);
  // Den echten Windows-Verbraucher lokal prüfen; die CI prüft Auflösung und Dateisemantik auf Linux.
  if(process.platform==='win32'){
   await fs.writeFile('build/config.gypi',JSON.stringify({target_defaults:{default_configuration:'Release'},variables:{target_arch:'x64',nodedir:work,python:'unused',msbuild_path:'controlled-msbuild.exe'}}));
   const build=consumer('./lib/build.js'),calls=[];
   const gyp={opts:{make:process.execPath},spawn(command,args){calls.push({command,args:[...args]});const child=new EventEmitter();setImmediate(()=>child.emit('exit',0,null));return child;}};
   await build(gyp,[]);assert.equal(calls[0].command,'controlled-msbuild.exe');assert.equal(calls[0].args[0],expected[0]);
   for(const name of ['Zeta.sln','Äther Grüße.sln'])await fs.unlink(path.join('build',name));
   await build(gyp,[]);assert.equal(calls[1].command,process.execPath);assert.ok(calls[1].args.includes('BUILDTYPE=Release'));
  }
 }finally{process.chdir(previous)}
});

test('Extglob-Angriffe, fremde Muster und Optionen werden vor Dateizugriff abgewiesen',async()=>{
 for(const pattern of ['+(*)','+(*a)','a'.repeat(200000),'build/**/*.sln','../*.sln',['build/*.sln']])await assert.rejects(glob(pattern,{expandDirectories:false}),TypeError);
 for(const options of [undefined,{}, {expandDirectories:true},{expandDirectories:false,cwd:'elsewhere'}])await assert.rejects(glob('build/*.sln',options),TypeError);
});

test('Lockdatei entfernt den verwundbaren Parser und benennt den tatsächlichen privaten Adapter',async()=>{
 const lock=JSON.parse(await fs.readFile(path.join(TOOLS,'package-lock.json'),'utf8'));
 assert.ok(!Object.keys(lock.packages).some(x=>x.endsWith('/picomatch')||x.endsWith('/fdir')));
 const own=Object.values(lock.packages).filter(x=>x.name==='@mischwerk/node-gyp-glob');assert.equal(own.length,1);assert.equal(own[0].version,'1.0.0');
});
