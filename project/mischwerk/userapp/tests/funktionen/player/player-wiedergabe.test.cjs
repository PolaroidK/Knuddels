// Vertragstests für öffentliche konfigurierte Quellen, ohne echten Produktzugang.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createHarness}=require('../../hilfen/knuddels.cjs');
const {configureStream,spcastStatistics}=require('../../hilfen/player.fixture.cjs');
const {playbackHarness}=require('../../hilfen/playback.cjs');
test('Startvarianten verwenden 4, 1, 2, 3 und danach wieder 4',()=>{
 const p=playbackHarness(),calls=[];
 p.audio.play=()=>{calls.push(p.audio.muted);return new Promise(()=>{});};p.play();assert.deepEqual(calls,[false]);
 p.audio.error={code:2};p.audio.emit('error');p.advance(1000);assert.deepEqual(calls,[false,false]);
 p.audio.error={code:2};p.audio.emit('error');p.advance(2000);assert.deepEqual(calls,[false,false,true]);
 p.audio.error={code:2};p.audio.emit('error');p.advance(4000);assert.equal(p.audio.muted,false);assert.equal(calls.length,3);
 p.audio.readyState=4;p.audio.emit('loadeddata');p.advance(4000);assert.equal(calls.length,3,'Variante 3 wartet auch beim Pausenexperiment auf canplay');
 p.audio.emit('canplay');assert.equal(calls.length,4);assert.equal(calls[3],false);
 p.audio.error={code:2};p.audio.emit('error');p.advance(8000);assert.equal(calls.length,5);assert.equal(calls[4],false);
});
test('Audio-Markup enthält keine preload-none-Vorgabe und die Startfrist beträgt 30 Sekunden',()=>{
 assert.doesNotMatch(fs.readFileSync('app/www/index.html','utf8'),/<audio[^>]+id="radio-audio"[^>]+preload="none"/);
 const p=playbackHarness();p.audio.play=()=>new Promise(()=>{});p.play();p.advance(29900);
 assert.equal(p.connection.state().error,'');p.advance(200);assert.equal(p.connection.state().error,'START_TIMEOUT');
});
test('Play-Ablehnung blockiert ohne Startzeitablauf und ohne Fehlerbericht',async()=>{
 const p=playbackHarness();let calls=0;p.audio.play=()=>{calls++;return Promise.reject({name:'NotAllowedError',message:'private'});};
 p.play();await Promise.resolve();assert.equal(p.connection.state().phase,'blocked');
 assert.match(p.document.getElementById('stream-label').textContent,/Tippen zum Starten/);
 p.advance(120000);p.window.emit('online');p.document.emit('visibilitychange');p.advance(120000);
 assert.equal(calls,1);assert.equal(p.requests.some(e=>e.type==='mw:playback.error'),false);
});
test('Wiedergabe-Heartbeat sendet ausschließlich alle drei Minuten mit frischer Antwort',()=>{
 const p=playbackHarness();p.advance(600000);assert.equal(p.slashes.length,0);
 p.play();p.advance(180000);assert.equal(p.slashes.length,0);p.advance(2000);assert.equal(p.slashes.length,1);
 p.advance(364000);assert.equal(p.slashes.length,3);assert.ok(p.slashes.every(s=>s.command==='/confirm'));
 for(let i=1;i<p.slashes.length;i++)assert.ok(p.slashes[i].at-p.slashes[i-1].at>=180000);
 assert.deepEqual(p.errors,[]);
});
function station(){const h=createHarness();configureStream(h.config);const user=h.user(1,'Otterchen','owner');return h.state(user,h.open(user)).station;}
function client(respond,{xhr=false,contentType='text/plain; charset=utf-8'}={}){
 const requests=[],factories={};
 const text=async url=>{const body=await respond(url);return typeof body==='string'?body:JSON.stringify(body);};
 const fetch=async(url,options)=>{requests.push({url,options});return {ok:true,headers:{get:()=>contentType},text:()=>text(url)};};
 class XMLHttpRequest{
  open(method,url){this.url=url;}getResponseHeader(){return contentType;}
  abort(){this.onabort();}
  send(){requests.push({url:this.url});text(this.url).then(body=>{this.status=200;this.responseText=body;this.onload();},()=>this.onerror());}
 }
 const scope={URL,AbortController,setTimeout,clearTimeout,fetch,XMLHttpRequest,window:xhr?{}:{fetch,AbortController},
  MischWerkUI:{define(name,value){factories[name]=value;}}};
 for(const file of ['metadata.js','requests.js','api.js'])vm.runInNewContext(fs.readFileSync('app/www/js/radio/'+file,'utf8'),scope);
 return {api:factories.radioApi({metadata:factories.songMetadata(),requests:factories.radioRequests()}),requests};
}
function productStation(){const h=createHarness(),u=h.user(1,'Otterchen','owner');return h.state(u,h.open(u)).station;}
function providerClient(overrides={}){
 const factories={},timers=new Map(),songs=[],calls={metadata:0,mode:0,status:0};let now=100000,id=0;
 const document={hidden:false},state={station:productStation()},model={view:'radio',current:()=>state};
 const api={streamUrls:s=>s?{metadata:s.metadataUrl,mode:s.modeUrl,status:s.statusUrl}:null,
  fetchMetadata:()=>{calls.metadata++;return overrides.metadata?overrides.metadata():Promise.resolve({title:'Frischer Titel'});},
  fetchBroadcastMode:()=>{calls.mode++;return Promise.resolve(false);},
  fetchProviderStatus:()=>{calls.status++;return overrides.status?overrides.status():Promise.resolve('started');},cancelRequests(){}};
 vm.runInNewContext(fs.readFileSync('app/www/js/radio/provider.js','utf8'),{document,Promise,Date:{now:()=>now},
  setTimeout:(fn,ms)=>{timers.set(++id,{fn,at:now+ms});return id;},clearTimeout:key=>timers.delete(key),
  MischWerkUI:{define:(name,value)=>{factories[name]=value;}}});
 const provider=factories.provider({model,api,dom:{el:()=>({}),setText(){},time:()=>''},
  signals:{emit(){}},presentation:{renderSong:s=>songs.push(s?.title||'')}});
 const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
 async function advance(ms){const end=now+ms;await flush();for(let step=0;step<100;step++){
  const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;
  timers.delete(next[0]);now=next[1].at;next[1].fn();await flush();}now=end;await flush();}
 return {provider,calls,songs,document,state,flush,advance};
}
test('Unbekannter oder widersprüchlicher Senderstatus wird niemals als Sendepause oder AutoDJ erfunden',async()=>{
 const s=station();let body={stream_status:'other',slug:s.stationId};const {api}=client(()=>body);
 assert.equal(await api.fetchProviderStatus(s),'unknown');body={stream_status:'stopped',slug:'fremde-station'};
 assert.equal(await api.fetchProviderStatus(s),'unknown');body={title:'Song',artist:'Band',is_live:0};
 assert.equal((await api.fetchMetadata(s)).isLive,null);
});
test('Browser verwirft fremde Hosts, Zugangsdaten und gefährliche Feldpfade',async()=>{
 const s=station(),{api,requests}=client(()=>({title:'Song',artist:'Band'}));
 for(const patch of [{streamUrl:'http://stream.example.com/stream'},{streamUrl:'https://user:secret@stream.example.com/stream'},
  {metadataUrl:'https://foreign.example.com/metadata'},{modeUrl:'https://foreign.example.com/mode'},
  {statusUrl:'https://stats.example.com/status?%74oken=private'},
  {provider:'unknown'},{allowedHosts:[]}])assert.equal(api.streamUrls({...s,...patch}),null);
 assert.equal(requests.length,0);s.fields.title='constructor.name';s.fields.artist='__proto__.name';await assert.rejects(api.fetchMetadata(s));
});
