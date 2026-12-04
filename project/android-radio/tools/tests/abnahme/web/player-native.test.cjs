const {test,expect}=require('../../hilfen/browser.cjs');
const path=require('node:path');
const shots=path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots');
const settled=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function fixture(page,{hold=false}={}) {
  const errors=[],outside=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(({hold})=>{
    const stamp=Date.now();
    window.nativeTest={holdTeam:hold,holdSchedule:hold,mode:'autodj',station:{updatedAt:stamp,onAir:true,moderatorNick:'Beispielmoderation',topic:'Musik zum Feierabend'},
      team:{ready:true,revision:1,profileRevision:1,contentRevision:1,profiles:[{id:'person-a',nick:'Beispielmoderation',gender:'female',functions:['Moderator'],photo:'',about:'Musik für deinen Feierabend.',music:'Pop und Rock'}],moderators:[]},
      scheduleRevision:1,teamReads:0,scheduleReads:0,events:{play:0,pause:0,load:0},ownReads:[],ownStopped:0,user:{uid:'synthetic-owner'}};
    class SyntheticAudio extends EventTarget {
      constructor(){super();this.paused=true;this.volume=.1;this.attrs={};window.nativeTest.audio=this;}
      getAttribute(key){return this.attrs[key]||null;} setAttribute(key,value){this.attrs[key]=value;} removeAttribute(key){delete this.attrs[key];}
      load(){window.nativeTest.events.load++;}
      play(){window.nativeTest.events.play++;this.paused=false;return window.nativeTest.deferPlay?new Promise((resolve,reject)=>window.nativeTest.rejectPlay=reject):Promise.resolve();}
      pause(){window.nativeTest.events.pause++;this.paused=true;this.dispatchEvent(new Event('pause'));}
    }
    window.Audio=SyntheticAudio;
  },{hold});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/firebase-client.js')) return route.fulfill({contentType:'text/javascript',body:`
      import {publicPage} from './content-contract.generated.mjs';
      const s=window.nativeTest;
      const client={db:{},auth:{get currentUser(){return s.user;}},
        ensureAnonymousUser:async()=>s.user,onUserChanged:fn=>{s.authListeners ||= new Set();s.authListeners.add(fn);s.userChanged=user=>{for(const listener of s.authListeners)listener(user);};fn(s.user);return()=>s.authListeners.delete(fn);},
        callable:name=>async payload=>{
          if(name==='getPublicTeam'){s.teamReads++;if(s.holdTeam)await new Promise(r=>s.releaseTeam=r);if(s.teamError)throw new Error('unavailable');return{data:structuredClone(s.team)};}
          if(name==='getPublicSchedule'){s.scheduleReads++;if(s.holdSchedule)await new Promise(r=>{(s.scheduleWaiters ||= []).push(r);s.releaseSchedule=()=>s.scheduleWaiters.splice(0).forEach(resolve=>resolve());});if(s.scheduleError)throw new Error('unavailable');
            const day=window.radioScheduleEditorContext().day;return{data:{ready:true,week:payload.week,revision:s.scheduleRevision,entries:s.entries||[{id:'show-a',date:day,start:'00:00',end:'00:00',kind:'autodj',timing:'allDay',topic:'MischWerk Radio Show',moderator:'MischWerk am Pult'}]}};}
          if(name==='getPublicPageContent')return{data:publicPage(payload.pageId,null)};
          if(name==='getWishStatus'){if(s.canonicalError)throw new Error('unavailable');return{data:structuredClone(s.canonicalWish)};}
          if(name==='getSongRatingSettings')return{data:{visible:true}};
          if(name==='getRecentSongRatings')return{data:{month:'2026-11',songs:[{id:'a'.repeat(64),title:'Abendlicht',artist:'Beispielband',stars:0}]}};
          throw new Error('Nicht berechtigt.');
        }};
      export async function getRadioFirebaseClient(){return client;}`});
    if(url.pathname.endsWith('/firebase-firestore.js'))return route.fulfill({contentType:'text/javascript',body:`
      const s=window.nativeTest;
      export const doc=(db,...parts)=>({path:parts.join('/')});
      export const getFirestore=()=>({});
      export const collection=(db,...parts)=>({path:parts.join('/')});
      export const query=source=>source;
      export const orderBy=()=>null,limit=()=>null;
      export function onSnapshot(source,next,error,afterError){
        if(typeof next !== 'function'){next=error;error=afterError;}
        if(source.path?.endsWith('/wishStatuses')){s.ownReads.push(source.path);s.ownNext=rows=>next({docs:rows.map(row=>({id:row.id,data:()=>row}))});s.ownError=error;s.ownNext([]);return()=>{s.ownStopped++;};}
        if(source.path==='station/current'){s.queueSignal=revision=>next({data:()=>({queueRevision:revision})});queueMicrotask(()=>s.queueSignal(1));return()=>{};}
        if(source.path?.includes('/wishStatuses/')){queueMicrotask(()=>next({exists:()=>true,data:()=>s.canonicalWish}));return()=>{};}
        queueMicrotask(()=>next({exists:()=>false,data:()=>undefined}));return()=>{};
      }`});
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.pathname.endsWith('/getPublicStationState'))return route.fulfill({json:await page.evaluate(()=>({...window.nativeTest.station,wishboxOpen:window.nativeTest.wishboxOpen===true}))});
    if(url.pathname.endsWith('/whoIsLive.php')){
      const state=await page.evaluate(()=>({mode:nativeTest.mode,error:nativeTest.modeError}));
      return route.fulfill({status:state.error?503:200,body:state.mode});
    }
    if(url.href==='https://mischwerk.sp.radio.fm/statistics?json=1')return route.fulfill({json:{totalstreams:1,activestreams:1,streams:[{id:1,streampath:'/stream',serverurl:'https://mischwerk.spcast.eu',streamstatus:1,backupstatus:0,songtitle:await page.evaluate(()=>`${nativeTest.artist||'Beispielband'} - ${nativeTest.title||'Abendlicht'}`)}]}});
    if(url.pathname.endsWith('/history.json'))return route.fulfill({json:Array.from({length:10},(_,i)=>({timestamp:Math.floor(Date.now()/1000)-i*240,metadata:{song:`Beispielband - Abendlicht ${i+1}`}}))});
    outside.push(url.origin+url.pathname);return route.abort();
  });
  return ()=>{expect(errors).toEqual([]);expect(outside).toEqual([]);};
}
async function goto(page,id){await page.evaluate(id=>{location.hash=id;},id);await expect(page.locator(id==='start'?'#start':`#page-${id}`)).toBeVisible();await settled(page);}
async function own(page,rows){await expect.poll(()=>page.evaluate(()=>typeof nativeTest.ownNext)).toBe('function');await page.evaluate(rows=>nativeTest.ownNext(rows),rows);await settled(page);}
const ownValue=(state,position,extra={})=>({id:'wish-a',state,position,createdAt:1000,updatedAt:2000,...extra});
test('Genau zwei sichtbare Goldreflexe passen in jede Fenstergröße und bleiben frei von Text und Bedienung',async({page},info)=>{
  test.skip(info.project.name!=='desktop','Die vollständige Größenmatrix läuft einmal.');
  const verify=await fixture(page);await page.goto('/preview/?firebase=live');await page.evaluate(()=>document.fonts.ready);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const sizes=[[320,568],[360,640],[390,844],[568,320],[700,400],[768,1024],[1024,600],[1199,800],[1200,600],[1280,720],[1366,768],[1440,900],[1920,952],[1920,1080],[1920,1440],[2560,1440],[3840,2160],[5120,1440]];
  for(const long of [false,true]){
    await own(page,long?[ownValue('queued',77,{text:'Ein ausführlicher eigener Musikwunsch mit Titel und Interpret'})]:[]);
    await page.evaluate(long=>{nativeTest.title=long?'Ein sehr langer Musiktitel mit vielen Worten und einer zusätzlichen Beschreibung':'Vom selben Stern';nativeTest.artist=long?'Eine ausführlich bezeichnete Band mit weiteren Gästen':'Ich + Ich';nativeTest.station.topic=long?'Eine Sendung mit besonders langem Thema und ausführlicher Moderation':'MischWerk Radio Show';window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:nativeTest.title,artist:nativeTest.artist}}));document.getElementById('station-topic').textContent=nativeTest.station.topic;},long);
    for(const [width,height]of sizes){
      await page.setViewportSize({width,height});await settled(page);
      await expect(page.locator('.workshop-seam'),`${width}×${height}, langer Inhalt ${long}`).toHaveCount(2);
      const geometry=await page.evaluate(()=>{
        const deck=document.querySelector('.radio-deck'),box=deck.getBoundingClientRect(),play=document.querySelector('.play-button').getBoundingClientRect();
        const rectangles=[];
        deck.querySelectorAll('button,input,output,img,.volume-control,.own-wish').forEach(n=>{if(!n.closest('[hidden]'))rectangles.push(n.getBoundingClientRect());});
        const walker=document.createTreeWalker(deck,NodeFilter.SHOW_TEXT);let n;
        while((n=walker.nextNode())){if(!n.textContent.trim()||n.parentElement.closest('[hidden],.sr-only,.workshop-lighting'))continue;const range=document.createRange();range.selectNodeContents(n);rectangles.push(...range.getClientRects());}
        const seams=[...deck.querySelectorAll('.workshop-edge')].map(path=>{
          const length=path.getTotalLength(),matrix=path.getScreenCTM();let blocked=false,outside=false,collision=null;
          for(let t=0;t<=1;t+=.01){const p=path.getPointAtLength(length*t);const point=new DOMPoint(p.x,p.y).matrixTransform(matrix);
            outside ||= point.x<box.left+2||point.x>box.right-2||point.y<box.top+2||point.y>box.bottom-2;
            const hit=rectangles.find(r=>point.x>r.left-2&&point.x<r.right+2&&point.y>r.top-2&&point.y<r.bottom+2); if(hit){blocked=true;collision={point:{x:point.x,y:point.y},rectangle:hit.toJSON(),path:path.getAttribute("d"),seam:path.parentNode.getAttribute("transform"),viewBox:document.querySelector(".workshop-lighting").getAttribute("viewBox")};}
          }
          return{length,blocked,outside,collision};
        });
        return{centre:Math.abs(play.x+play.width/2-box.x-box.width/2),seams,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      for(const line of geometry.seams){expect(line.length).toBeGreaterThan(19);expect(line.blocked,`${width}×${height}, langer Inhalt ${long}: Linie über Inhalt ${JSON.stringify(line.collision)}`).toBe(false);expect(line.outside).toBe(false);}
      if(width>=1200)expect(geometry.centre).toBeLessThanOrEqual(1);
      expect(geometry.overflow).toBe(false);
    }
  }
  await page.setViewportSize({width:1920,height:1080});await settled(page);
  const transforms=()=>page.locator('.workshop-glint').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).transform));
  const before=await transforms();await page.waitForTimeout(220);const after=await transforms();
  for(let i=0;i<2;i++)expect(after[i]).not.toBe(before[i]);
  // Auch am Zyklusanfang/-ende bleiben beide Glanzkerne innerhalb ihrer ganzen Leiste.
  for(const time of [0,4500,9000,13500,17999]){
    await page.locator('.workshop-glint').evaluateAll((nodes,time)=>nodes.forEach(n=>{const a=n.getAnimations()[0];a.pause();a.currentTime=time;}),time);
    const lights=await page.locator('.workshop-core').evaluateAll(nodes=>nodes.map(n=>{
      const line=n.closest('.workshop-seam'),span=Number(line.dataset.span),matrix=n.parentNode.getCTM(),inverse=line.getCTM().inverse();
      return [0,n.getTotalLength()].map(length=>{const p=n.getPointAtLength(length);return new DOMPoint(p.x,p.y).matrixTransform(matrix).matrixTransform(inverse);}).every(p=>p.x>=-.1&&p.x<=span+.1&&p.y>=-.1&&p.y<=span+.1);
    }));
    expect(lights).toEqual([true,true]);
  }
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'){
    await own(page,[]);await page.evaluate(()=>{window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:'Vom selben Stern',artist:'Ich + Ich'}}));document.getElementById('station-topic').textContent='MischWerk Radio Show';});
    await page.setViewportSize({width:1920,height:952});await settled(page);
    await page.locator('.radio-shell').screenshot({path:path.join(shots,'workshop-gold-1920.png')});
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const value of await page.locator('.workshop-glint').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).animationName)))expect(value).toBe('none');
  verify();
});

test('Unterseiten teilen die Startkante, die Startseite bleibt stabil zentriert; Dokumentlauf und Profil verschieben nichts seitlich',async({page})=>{
  const verify=await fixture(page);await page.goto('/preview/?firebase=live');await page.evaluate(()=>document.fonts.ready);
  const metrics=()=>page.evaluate(()=>{const p=document.getElementById('player').getBoundingClientRect(),h=document.querySelector('[data-page-view]:not([hidden]) h1,[data-page-view]:not([hidden]) h2').getBoundingClientRect();return{gap:h.top-p.bottom,left:p.left,header:document.querySelector('.topbar').getBoundingClientRect().left};});
  const initial=await metrics();let shared;
  for(const id of ['team','sendeplan','historie','hoerercharts','start','team','historie']){
    await goto(page,id);const next=await metrics();if(id!=='start')shared??=next.gap;expect(next.gap).toBeCloseTo(id==='start'?initial.gap:shared,0);expect(next.left).toBe(initial.left);expect(next.header).toBe(initial.header);
    if(id!=='start'){
      const lines=await page.locator(`#page-${id} h2`).first().evaluate(heading=>{
        const rows=new Map();for(const word of heading.textContent.matchAll(/\S+/g)){
          const range=document.createRange();range.setStart(heading.firstChild,word.index);range.setEnd(heading.firstChild,word.index+word[0].length);
          const top=Math.round(range.getBoundingClientRect().top);rows.set(top,(rows.get(top)||0)+1);
        }return [...rows.values()];
      });
      if(lines.length>1)expect(lines.at(-1),`${id}: kein einzelnes Schlusswort in den abgestimmten Überschriften`).toBeGreaterThan(1);
    }
  }
  await page.locator('#history-more').click();const expanded=await metrics();expect(expanded.left).toBe(initial.left);expect(expanded.header).toBe(initial.header);
  await goto(page,'team');await page.locator('.team-card').click();expect((await metrics()).left).toBe(initial.left);await page.locator('#team-profile-close').click();expect((await metrics()).left).toBe(initial.left);
  verify();
});
test('Erstabruf bleibt ruhig; bestätigte Karten und Einträge überleben Hintergrundfehler und alte Antworten',async({page},info)=>{
  const verify=await fixture(page,{hold:true});await page.goto('/preview/?firebase=live#team');
  await expect(page.locator('#team-members')).toHaveAttribute('aria-busy','true');await expect(page.locator('#team-status')).toBeEmpty();
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&info.project.name==='desktop')await page.screenshot({path:path.join(shots,'team-desktop-loading.png')});
  await goto(page,'sendeplan');await expect(page.locator('#schedule-days')).toHaveAttribute('aria-busy','true');await expect(page.locator('#schedule-status')).toBeEmpty();
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&info.project.name==='desktop')await page.screenshot({path:path.join(shots,'sendeplan-desktop-loading.png')});
  await expect.poll(()=>page.evaluate(()=>Boolean(nativeTest.releaseTeam&&nativeTest.releaseSchedule))).toBe(true);
  await page.evaluate(()=>{nativeTest.holdTeam=nativeTest.holdSchedule=false;nativeTest.releaseTeam();nativeTest.releaseSchedule();});
  await expect(page.locator('.team-card')).toHaveCount(1);await expect(page.locator('.schedule-entry')).toHaveCount(1);
  await page.evaluate(()=>{window.cardBefore=document.querySelector('.team-card');window.rowBefore=document.querySelector('.schedule-entry');nativeTest.holdTeam=nativeTest.holdSchedule=true;});
  await goto(page,'team');await goto(page,'sendeplan');
  await page.evaluate(()=>radioRefreshSchedule());
  await expect(page.locator('#team-status')).toBeEmpty();await expect(page.locator('#schedule-status')).toBeEmpty();
  expect(await page.evaluate(()=>cardBefore===document.querySelector('.team-card')&&rowBefore===document.querySelector('.schedule-entry'))).toBe(true);
  await page.evaluate(()=>{nativeTest.teamError=nativeTest.scheduleError=true;nativeTest.holdTeam=nativeTest.holdSchedule=false;nativeTest.releaseTeam();nativeTest.releaseSchedule();});
  await expect(page.locator('#schedule-status')).toContainText('nicht erreichbar');await expect(page.locator('#team-status')).toContainText('nicht erreichbar');
  await expect(page.locator('.team-card')).toHaveCount(1);await expect(page.locator('.schedule-entry')).toHaveCount(1);
  await page.evaluate(()=>{nativeTest.teamError=nativeTest.scheduleError=false;nativeTest.team.revision=nativeTest.team.profileRevision=nativeTest.team.contentRevision=0;nativeTest.team.profiles[0].nick='Veralteter Name';nativeTest.scheduleRevision=0;nativeTest.entries=[];});
  await page.locator('#schedule-retry').click();await goto(page,'team');await page.locator('#team-retry').click();
  await expect(page.locator('.team-card-name')).toHaveText('Beispielmoderation');await expect(page.locator('.schedule-entry')).toHaveCount(1);
  await page.evaluate(()=>{
    nativeTest.team.revision=nativeTest.team.profileRevision=nativeTest.team.contentRevision=2;nativeTest.team.profiles[0].nick='Aktuelle Beispielmoderation';
    nativeTest.scheduleRevision=2;nativeTest.entries=[{id:'show-a',date:radioScheduleEditorContext().day,start:'00:00',end:'00:00',kind:'autodj',timing:'allDay',topic:'Aktuelles Programm',moderator:'MischWerk am Pult'}];radioRefreshSchedule();window.dispatchEvent(new Event('radio:team-refresh'));
  });
  await expect(page.locator('.team-card-name')).toHaveText('Aktuelle Beispielmoderation');await expect(page.locator('.schedule-topic')).toHaveText('Aktuelles Programm');
  expect(await page.evaluate(()=>cardBefore===document.querySelector('.team-card')&&rowBefore===document.querySelector('.schedule-entry'))).toBe(true);
  verify();
});
test('Player bleibt bei langen Texten und eigenen Wunschstatuswechseln stabil, Lautstärke bleibt bedienbar',async({page},info)=>{
  test.setTimeout(60000);const verify=await fixture(page);await page.goto('/preview/?firebase=live');await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('#track-title')).toHaveText('Abendlicht');
  const metrics=()=>page.evaluate(()=>Object.fromEntries(['.radio-deck','.volume-control','.show-program','.now-playing'].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return[selector,{x:r.x,y:r.y,height:r.height,width:r.width}];})));
  for(const width of info.project.name==='desktop'?[320,390,768,1024,1200,1280,1440,1920]:[390]){
    await page.setViewportSize({width,height:1000});await settled(page);const before=await metrics();
    await expect(page.locator('.radio-actions')).toHaveCount(0);
    await expect(page.locator('[data-page-link="sendeplan"]')).toHaveCount(1);
    await expect(page.locator('[data-page-link="wunschbox"]')).toHaveCount(1);
    for(const state of [{open:false,available:false},{open:true,available:true},{open:false,available:true}]){
      await page.evaluate(state=>{nativeTest.wishboxOpen=state.open;window.dispatchEvent(new CustomEvent('radio:wishbox-availability',{detail:state}));},state);
      const tab = page.locator('.nav [data-page-link="wunschbox"]');
      await expect(tab.locator('.wish-icon-lock')).toHaveCSS('display',state.open?'none':'block');
      await expect(tab.locator('.wish-icon-music')).toHaveCSS('display',state.open?'block':'none');
      if (!state.open) await expect(tab).toHaveAttribute('aria-disabled', 'true');
      expect(await metrics()).toEqual(before);
    }
    for(const value of [ownValue('pending',null),ownValue('queued',3),ownValue('preparing',1),ownValue('playing',1),ownValue('done',null),ownValue('discarded',null)]){
      await own(page,[value]);expect(await metrics()).toEqual(before);
    }
    await expect(page.locator('#own-wish')).toBeHidden();
    await own(page,[ownValue('queued',2,{text:'Beispielband – Abendlicht'})]);
    await expect(page.locator('#own-wish-rank')).toHaveText('Platz 2');
    await page.locator('#volume-range').focus();await page.keyboard.press('End');await expect(page.locator('#volume-value')).toHaveText('100 %');
    await expect(page.locator('#volume-range')).toHaveAttribute('aria-valuetext',/100 Prozent/);
    const writing=await page.locator('#volume-range').evaluate(el=>({mode:getComputedStyle(el).writingMode,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}));
    expect(writing.mode).toBe('horizontal-tb');expect(writing.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Home');await expect(page.locator('#volume-value')).toHaveText('0 %');
    await page.keyboard.press('ArrowUp');await expect(page.locator('#volume-value')).toHaveText('1 %');
    await page.locator('#volume-mute').click();await expect(page.locator('#volume-range')).toHaveValue('0');await page.locator('#volume-mute').click();await expect(page.locator('#volume-range')).toHaveValue('1');
    if(info.project.name==='mobile'){
      const hit=await page.locator('#volume-range').boundingBox();await page.touchscreen.tap(hit.x+hit.width*.8,hit.y+hit.height/2);
      expect(Number(await page.locator('#volume-range').inputValue())).toBeGreaterThan(50);
      await page.locator('#volume-mute').tap();await expect(page.locator('#volume-range')).toHaveValue('0');
      await page.locator('#volume-mute').tap();expect(Number(await page.locator('#volume-range').inputValue())).toBeGreaterThan(50);
    }
    if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&info.project.name==='desktop'&&[390,1280,1920].includes(width)){
      await page.locator('.play-button').click();await page.evaluate(()=>nativeTest.audio.dispatchEvent(new Event('playing')));
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.locator('.radio-shell').evaluate(el=>{el.style.animationDelay='-14s';el.style.animationPlayState='paused';});await settled(page);
      await page.screenshot({path:path.join(shots,`player-native-${width}.png`),fullPage:true});
      await page.locator('.radio-shell').evaluate(el=>{el.style.animationDelay='';el.style.animationPlayState='';});await page.emulateMedia({reducedMotion:'reduce'});await page.locator('.play-button').click();
    }
    await page.evaluate(()=>{nativeTest.title='Ein außerordentlich langer Songtitel mit vielen Worten und Zusätzen '.repeat(12);nativeTest.artist='Beispielinterpret mit Orchester und vielen Gästen '.repeat(10);window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:nativeTest.title,artist:nativeTest.artist}}));});
    await settled(page);expect(await metrics()).toEqual(before);
    await expect(page.locator('#track-title')).toHaveAttribute('data-fit-overflow','true');
    await page.locator('#track-title').focus();await page.keyboard.press('PageDown');await expect.poll(()=>page.locator('#track-title').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&info.project.name==='desktop'&&width===1440)await page.screenshot({path:path.join(shots,'player-native-long.png'),fullPage:true,animations:'disabled'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.evaluate(()=>{nativeTest.title='Abendlicht';nativeTest.artist='Beispielband';window.dispatchEvent(new CustomEvent('radio:current-track',{detail:{source:'statistics',available:true,title:nativeTest.title,artist:nativeTest.artist}}));});await settled(page);
  }
  verify();
});
test('Wiedergabe, Sendemodus und rote Moderation bleiben unabhängig; Navigation startet Audio nicht neu',async({page})=>{
  await page.clock.install();const verify=await fixture(page);await page.goto('/preview/?firebase=live');await expect(page.locator('#station-mode')).toHaveText('Es moderiert Beispielmoderation');
  await page.evaluate(()=>nativeTest.deferPlay=true);await page.locator('.play-button').click();await page.locator('.play-button').click();
  await page.evaluate(()=>{nativeTest.deferPlay=false;nativeTest.rejectPlay(new Error('Abgebrochener Start'));});await settled(page);await expect(page.locator('#player-status')).toBeEmpty();
  await page.locator('.play-button').click();await expect(page.locator('.play-button')).toHaveAttribute('aria-pressed','true');await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing','false');await expect(page.locator('#player-status')).toBeEmpty();
  await page.evaluate(()=>nativeTest.audio.dispatchEvent(new Event('playing')));await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing','true');await expect(page.locator('.show-context')).toHaveAttribute('data-mode','live');
  await page.emulateMedia({reducedMotion:'no-preference'});await expect(page.locator('.radio-shell')).toHaveCSS('animation-duration','42s');
  await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.radio-shell')).toHaveCSS('animation-name','none');
  const events=await page.evaluate(()=>({...nativeTest.events}));for(const id of ['team','sendeplan','historie','hoerercharts','start'])await goto(page,id);expect(await page.evaluate(()=>nativeTest.events)).toEqual(events);
  await page.evaluate(()=>nativeTest.audio.dispatchEvent(new Event('waiting')));await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing','false');await expect(page.locator('.play-button')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#player-status')).toBeEmpty();
  await page.evaluate(()=>{nativeTest.mode='live';nativeTest.station={...nativeTest.station,onAir:true,moderatorNick:'Beispielmoderation',updatedAt:Date.now()};});
  await page.clock.fastForward(15000);
  await expect(page.locator('#station-mode')).toHaveText('Es moderiert Beispielmoderation',{timeout:18000});await expect(page.locator('.show-context')).toHaveAttribute('data-mode','live');
  for (const [nick,onAir,mode] of [['MischWerk am Pult',true,'unknown'],['Beispielmoderation',false,'autodj'],['',true,'unknown']]) {
    await page.evaluate(({nick,onAir})=>{nativeTest.station={...nativeTest.station,moderatorNick:nick,onAir,updatedAt:Date.now()};},{nick,onAir});await page.clock.fastForward(15000);await expect(page.locator('.show-context')).toHaveAttribute('data-mode',mode);
  }
  await page.evaluate(()=>{nativeTest.station={...nativeTest.station,moderatorNick:'Beispielmoderation',onAir:true,updatedAt:Date.now()-46000};});
  await page.clock.fastForward(15000);
  await expect(page.locator('.show-context')).toHaveAttribute('data-mode','unknown',{timeout:18000});
  await page.locator('.play-button').click();await expect(page.locator('.play-button')).toHaveAttribute('aria-pressed','false');await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing','false');
  await page.locator('.play-button').click();await page.evaluate(()=>nativeTest.audio.dispatchEvent(new Event('error')));await expect(page.locator('#player-status')).toContainText('nicht erreichbar');await expect(page.locator('.radio-shell')).toHaveAttribute('data-playing','false');
  verify();
});
test('Bestätigter AutoDJ zeigt MischWerk am Pult auch ohne aktuelle Studiomoderation',async({page},info)=>{
  await page.clock.install();const verify=await fixture(page);
  await page.addInitScript(()=>{nativeTest.station={contractVersion:2,broadcastState:'unknown',onAir:false,updatedAt:0,validUntil:0};});
  await page.goto('/preview/?firebase=live');
  await expect(page.locator('#station-mode')).toHaveText('MischWerk am Pult');
  await expect(page.locator('.show-context')).toHaveAttribute('data-mode','autodj');
  await expect(page.locator('#station-topic')).toHaveText('MischWerk Radio Show');
  await page.clock.fastForward(60000);
  await expect(page.locator('#station-mode')).toHaveText('MischWerk am Pult');
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'){
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(shots,`player-autodj-${info.project.name}.png`),fullPage:true,animations:'disabled'});
  }
  await page.evaluate(()=>{nativeTest.mode='live';});await page.clock.fastForward(15000);
  await expect(page.locator('.show-context')).toHaveAttribute('data-mode','unknown');
  await page.evaluate(()=>{nativeTest.mode='autodj';});await page.clock.fastForward(15000);
  await expect(page.locator('#station-mode')).toHaveText('MischWerk am Pult');
  await page.evaluate(()=>{nativeTest.modeError=true;});await page.clock.fastForward(15000);
  await expect(page.locator('.show-context')).toHaveAttribute('data-mode','unknown');
  await page.evaluate(()=>{nativeTest.modeError=false;nativeTest.mode='unbekannt';});await page.clock.fastForward(15000);
  await expect(page.locator('.show-context')).toHaveAttribute('data-mode','unknown');
  verify();
});
test('Eigene Wünsche bleiben auf das Konto begrenzt; Fehler und Abmeldung erfinden keinen Platz oder Erfolg',async({page})=>{
  const verify=await fixture(page);await page.goto('/preview/?firebase=live');
  await own(page,[ownValue('constructor',1)]);await expect(page.locator('#own-wish')).toBeHidden();
  await own(page,[ownValue('pending',9)]);
  await expect(page.locator('#own-wish-rank')).toBeHidden();await expect(page.locator('#own-wish-title')).toBeHidden();
  await own(page,[ownValue('queued',4,{updatedAt:4000})]);await expect(page.locator('#own-wish-rank')).toHaveText('Platz 4');
  await own(page,[ownValue('queued',8,{updatedAt:3000})]);await expect(page.locator('#own-wish-rank')).toHaveText('Platz 4');
  await page.evaluate(()=>nativeTest.ownError(new Error('offline')));await expect(page.locator('#own-wish-rank')).toBeHidden();await expect(page.locator('#own-wish-stage')).toContainText('nicht erreichbar');
  await own(page,[ownValue('done',1,{updatedAt:5000})]);await expect(page.locator('#own-wish')).toBeHidden();
  await page.evaluate(()=>{nativeTest.previousOwnNext=nativeTest.ownNext;nativeTest.user=null;nativeTest.userChanged(null);nativeTest.previousOwnNext([{id:'wish-a',state:'queued',position:1,updatedAt:6000}]);});await expect(page.locator('#own-wish')).toBeHidden();
  expect(await page.evaluate(()=>nativeTest.ownReads)).toEqual(['users/synthetic-owner/wishStatuses']);expect(await page.evaluate(()=>nativeTest.ownStopped)).toBeGreaterThan(0);
  verify();
});
test('V2-Signal berechnet eigenen Platz neu und feste Studiogültigkeit läuft ohne nächsten Poll ab',async({page})=>{
  await page.clock.install();const verify=await fixture(page);await page.goto('/preview/?firebase=live');
  await page.evaluate(()=>{nativeTest.canonicalWish={state:'queued',position:4,wishRevision:2,text:'Mein eigener Titel'};});
  await own(page,[ownValue('queued',99,{wishRevision:2})]);await expect(page.locator('#own-wish-rank')).toHaveText('Platz 4');
  await page.evaluate(()=>{nativeTest.canonicalWish={...nativeTest.canonicalWish,position:3};nativeTest.queueSignal(2);});
  await expect(page.locator('#own-wish-rank')).toHaveText('Platz 3');
  await page.evaluate(()=>{nativeTest.canonicalError=true;nativeTest.queueSignal(3);});await expect(page.locator('#own-wish-rank')).toBeHidden();
  await page.evaluate(()=>{nativeTest.mode='live';nativeTest.station={...nativeTest.station,contractVersion:2,broadcastState:'live',onAir:true,updatedAt:Date.now(),validUntil:Date.now()+20000};});
  await page.clock.fastForward(15000);await expect(page.locator('.show-context')).toHaveAttribute('data-mode','live');
  await page.clock.fastForward(5001);await expect(page.locator('.show-context')).toHaveAttribute('data-mode','unknown');
  await expect(page.locator('#station-mode')).not.toHaveText('Es moderiert Beispielmoderation');verify();
});

test('Historisches playing bleibt im neuen Wunschablauf Vorbereitung und verworfen wird nicht gespielt',async({page})=>{
  const verify=await fixture(page);await page.goto('/preview/?firebase=live');
  await own(page,[ownValue('playing',3)]);
  await expect(page.locator('#own-wish-stage')).toHaveText('Wird vorbereitet');
  await expect(page.locator('#own-wish-rank')).toHaveText('Platz 3');
  await own(page,[ownValue('discarded',null,{updatedAt:3000})]);
  await expect(page.locator('#own-wish')).toBeHidden();verify();
});
test('Ganztägige Sendungen sind benannt und ungewählte Sterne wirken bedienbar, ohne Chartplatznummern',async({page})=>{
  const verify=await fixture(page);await page.goto('/preview/?firebase=live#sendeplan');await expect(page.locator('.schedule-time')).toHaveText('Ganztägig');
  await page.evaluate(()=>{const day=radioScheduleEditorContext().day;nativeTest.scheduleRevision++;nativeTest.entries=[{id:'time-a',date:day,start:'22:00',end:'00:00',kind:'live',timing:'fixed',topic:'Abendmusik',moderator:'Beispielmoderation'}];radioRefreshSchedule();});
  await expect(page.locator('.schedule-time').last()).toHaveText('22:00 – 00:00 Uhr');
  await goto(page,'hoerercharts');await expect(page.locator('.chart-song-number')).toHaveCount(0);await expect(page.locator('.chart-star-input').first()).toBeEnabled();
  await expect(page.locator('.chart-star-label').first()).toHaveCSS('color','rgb(186, 161, 110)');
  verify();
});
