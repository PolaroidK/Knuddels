const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync,spawn}=require('node:child_process');
const {createRequire}=require('node:module');
const {randomUUID}=require('node:crypto');
const {chromium}=require('@playwright/test');
const root=path.resolve(__dirname,'../..'),work=path.join(root,'../../build/android-radio/charts-firebase');
const projectId='demo-radio-mischwerk-charts';
const ports={auth:19209,firestore:18209,functions:15201};
async function run(){
  if(process.platform==='win32'){
    const java=path.join(process.env.ProgramFiles || 'C:/Program Files','Android','Android Studio','jbr');
    if(fs.existsSync(path.join(java,'bin','java.exe'))){process.env.JAVA_HOME=java;process.env.PATH=path.join(java,'bin')+path.delimiter+process.env.PATH;}
  }
  fs.mkdirSync(work,{recursive:true});
  const config=path.join(work,'firebase.json');
  fs.writeFileSync(config,JSON.stringify({functions:[{source:path.relative(work,path.join(root,'project/firebase/functions')).split(path.sep).join('/'),codebase:'default'},
    {source:path.relative(work,path.join(root,'project/firebase/functions-read')).split(path.sep).join('/'),codebase:'station-read'}],
    firestore:{rules:path.join(root,'project/firebase/firestore.rules')},emulators:{...Object.fromEntries(Object.entries(ports).map(([name,port])=>[name,{host:'127.0.0.1',port}])),
      hub:{host:'127.0.0.1',port:14609},logging:{host:'127.0.0.1',port:14709},eventarc:{host:'127.0.0.1',port:19399},tasks:{host:'127.0.0.1',port:19599},ui:{enabled:false},singleProjectMode:true}},null,2));
  const result=spawnSync(process.execPath,[require.resolve('firebase-tools/lib/bin/firebase.js'),'emulators:exec','--only','auth,firestore,functions','--project',projectId,'--config',config,
    `"${process.execPath}" "${__filename}" check${process.argv.includes("--android")?" --android":""}${process.argv.includes("--seasonal-android")?" --seasonal-android":""}`],{cwd:work,stdio:'inherit',timeout:480000,env:{...process.env,FIREBASE_CLI_DISABLE_UPDATE_CHECK:'true'}});
  if(result.error)throw result.error;process.exitCode=result.status??1;
}
async function check(){
  process.env.GCLOUD_PROJECT=projectId;process.env.FIREBASE_AUTH_EMULATOR_HOST=`127.0.0.1:${ports.auth}`;process.env.FIRESTORE_EMULATOR_HOST=`127.0.0.1:${ports.firestore}`;
  const req=createRequire(path.join(root,'project/firebase/functions/package.json'));
  const {initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore,Timestamp}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
  const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app);
  const clock=Date.now(),{monthKey}=require('../firebase/functions/song-rating-contract');
  const month=monthKey(clock),history=Array.from({length:12},(_,i)=>({timestamp:Math.floor(clock/1000)-60*(i+1),metadata:{song:`Beispielband - Titel ${i}`}}));
  const jwt=()=>Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:'team-emulator',app_id:'team-emulator',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.';
  async function signIn(email){const r=await fetch(`http://127.0.0.1:${ports.auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-only`,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'Vorschau123!',returnSecureToken:true})});assert.equal(r.status,200);return(await r.json()).idToken;}
  async function call(name,data,token,appCheck=true){const r=await fetch(`http://127.0.0.1:${ports.functions}/${projectId}/europe-west3/${name}`,{
    method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...(appCheck?{'X-Firebase-AppCheck':jwt()}: {})},body:JSON.stringify({data})});return{status:r.status,...await r.json()};}
  let web;
  try{
    for(const [uid,email]of[['test-admin','admin@example.invalid'],['test-scheduleEditor','editor@example.invalid'],['test-web','web@example.invalid'],['test-app','app@example.invalid']]){
      await auth.createUser({uid,email,emailVerified:uid!=='test-admin',password:'Vorschau123!'});
    }
    await db.doc('permissionManagement/config').set({version:1,ownerUid:'test-admin'});
    await db.doc('_testSongHistory/current').set({rows:history});
    await db.doc('accountPermissions/test-admin').set({version:1,revision:1,enabled:true,ownerProtected:true,permissions:{homepageEdit:true,teamProfilesEdit:true,chartsManage:true,scheduleEdit:true}});
    // Neues Rechteformat: die Designwahl ist ausdrücklich vergeben und folgt nicht mehr aus scheduleEdit.
    await db.doc('accountPermissions/test-scheduleEditor').set({version:1,revision:1,enabled:true,permissions:{scheduleEdit:true,designManage:true}});
    if (process.argv.includes('--seasonal-android')) {
      await auth.updateUser('test-admin', { emailVerified: true });
      await db.doc('appearanceSettings/current').set({ appearance: 'standard' });
      try { await fetch('http://127.0.0.1:18765/preview/', { signal: AbortSignal.timeout(1000) }); }
      catch {
        web = spawn(process.execPath, [path.join(__dirname, 'serve-web.cjs'), '--test'], { cwd: root, stdio: 'ignore', windowsHide: true });
        for (let i = 0; i < 30; i++) {
          try { await fetch('http://127.0.0.1:18765/preview/'); break; }
          catch { await new Promise(resolve => setTimeout(resolve, 100)); }
        }
      }
      await require('./test-seasonal-android.cjs').check({ db, work });
      return;
    }
    let admin=await signIn('admin@example.invalid');const editor=await signIn('editor@example.invalid'),voter=await signIn('web@example.invalid'),android=await signIn('app@example.invalid');
    assert.equal((await call('getRecentSongRatings',{},null)).status,200);
    assert.equal((await call('getRecentSongRatings',{},voter,false)).status,401);
    assert.equal((await call('getSongRatingSettings',{},null)).status,200);
    assert.equal((await call('getSongRatingSettings',{},voter,false)).status,401);
    assert.equal((await call('setSongRatingVisibility',{visible:false},admin)).status,403);
    assert.equal((await call('setSongRatingVisibility',{visible:false},editor)).status,403);
    assert.equal((await call('setSongRatingVisibility',{visible:false},voter)).status,403);
    assert.equal((await call('getSongRatingMonths',{},admin)).status,403);
    assert.equal((await call('getSongRatingMonths',{},editor)).status,403);
    await auth.updateUser('test-admin',{emailVerified:true});admin=await signIn('admin@example.invalid');
    assert.equal((await call('setSeasonalAppearance',{appearance:'christmas'},editor)).status,200);
    assert.equal((await call('setSeasonalAppearance',{appearance:'standard'},voter)).status,403);
    assert.equal((await db.doc('appearanceSettings/current').get()).data().appearance,'christmas');
    assert.equal((await call('setSeasonalAppearance',{appearance:'standard'},admin)).status,200);
    assert.equal((await call('getScheduleEditorAccess',{},admin)).result.allowed,true);
    assert.equal((await call('getModeratorEditorAccess',{},admin)).result.capabilities.chartsManage,true);
    assert.equal((await call('setSongRatingVisibility',{visible:false},admin,false)).status,401);
    assert.equal((await call('getSongRatingSettings',{},voter)).result.visible,true);
    assert.equal((await call('setSongRatingVisibility',{visible:'false'},admin)).status,400);
    const recent=await call('getRecentSongRatings',{},voter);assert.equal(recent.status,200);assert.equal(recent.result.songs.length,10);
    const songs=recent.result.songs;
    const first={commandId:randomUUID(),month,songId:songs[0].id,stars:5};
    assert.equal((await call('submitSongRating',first,voter)).status,200);
    await Promise.all(songs.slice(1).map(async song=>assert.equal((await call('submitSongRating',{...first,commandId:randomUUID(),songId:song.id},voter)).status,200)));
    const parallel=await Promise.all([call('submitSongRating',{...first,commandId:randomUUID(),stars:3},android),call('submitSongRating',{...first,commandId:randomUUID(),stars:1},voter)]);
    assert.deepEqual(parallel.map(value=>value.status),[200,200]);
    assert.equal((await call('submitSongRating',first,voter)).result.replayed,true);
    let report=await call('getMonthlySongRatings',{month},admin);assert.equal(report.status,200);assert.equal(report.result.totalVotes,11);
    const song=report.result.rows.find(row=>row.id===songs[0].id);assert.equal(song.average,2);assert.equal(song.votes,2);
    assert.equal((await call('getRecentSongRatings',{},voter)).result.songs[0].stars,1);
    assert.equal((await call('getRecentSongRatings',{},android)).result.songs[0].stars,3);
    const removal={...first,commandId:randomUUID(),stars:0};
    assert.equal((await call('submitSongRating',removal,null)).status,401);
    assert.equal((await call('submitSongRating',removal,voter,false)).status,401);
    assert.equal((await call('submitSongRating',{...removal,uid:'test-app'},voter)).status,400);
    const removed=await Promise.all([call('submitSongRating',removal,voter),call('submitSongRating',removal,voter)]);
    assert.deepEqual(removed.map(value=>value.status),[200,200]);assert.deepEqual(removed.map(value=>value.result.replayed).sort(),[false,true]);
    assert.equal((await call('getRecentSongRatings',{},voter)).result.songs[0].stars,0);
    let afterRemoval=await call('getMonthlySongRatings',{month},admin),remaining=afterRemoval.result.rows.find(row=>row.id===songs[0].id);
    assert.equal(afterRemoval.result.totalVotes,10);assert.equal(remaining.votes,1);assert.equal(remaining.total,3);assert.deepEqual(remaining.counts,[0,0,1,0,0]);
    assert.equal((await call('getRecentSongRatings',{},android)).result.songs[0].stars,3);
    assert.equal((await call('submitSongRating',{...first,commandId:randomUUID(),stars:1},voter)).result.saved,true);
    assert.equal((await call('submitSongRating',removal,voter)).result.replayed,true);
    assert.equal((await call('getRecentSongRatings',{},voter)).result.songs[0].stars,1);
    assert.equal((await call('submitSongRating',{...removal,commandId:randomUUID()},android)).result.saved,true);
    assert.equal((await call('submitSongRating',{...removal,commandId:randomUUID()},voter)).result.saved,true);
    assert.equal((await db.doc(`listenerChartMonths/${month}/songs/${songs[0].id}`).get()).exists,false);
    assert.equal((await call('getMonthlySongRatings',{month},admin)).result.totalVotes,9);
    assert.equal((await call('getRecentSongRatings',{},android)).result.songs[0].stars,0);
    assert.equal((await call('submitSongRating',{...removal,commandId:randomUUID()},voter)).result.saved,true);
    assert.equal((await call('getMonthlySongRatings',{month},admin)).result.totalVotes,9);
    for(const [token,stars]of[[voter,1],[android,3]])assert.equal((await call('submitSongRating',{...first,commandId:randomUUID(),stars},token)).result.saved,true);
    assert.equal((await call('setSongRatingVisibility',{visible:false},admin)).result.saved,true);
    assert.equal((await call('getSongRatingSettings',{},voter)).result.visible,false);
    assert.equal((await call('getMonthlySongRatings',{month},admin)).result.totalVotes,11);
    assert.equal((await call('setSongRatingVisibility',{visible:true},admin)).result.visible,true);
    const base=`http://127.0.0.1:${ports.firestore}/v1/projects/${projectId}/databases/(default)/documents`;
    for(const operation of ['GET','PATCH']){const r=await fetch(`${base}/listenerChartMonths/${month}/songs/${songs[0].id}`,{method:operation,headers:{authorization:'Bearer '+voter,'content-type':'application/json'},...(operation==='PATCH'?{body:JSON.stringify({fields:{votes:{integerValue:'999'}}})}:{})});assert.equal(r.status,403);}
    // Der bestehende Vertrag erlaubt angemeldeten Clients genau diesen Lesezugriff.
    for(const operation of ['GET','PATCH']){const r=await fetch(`${base}/listenerChartSettings/homepage`,{method:operation,headers:{authorization:'Bearer '+voter,'content-type':'application/json'},...(operation==='PATCH'?{body:JSON.stringify({fields:{visible:{booleanValue:false}}})}:{})});assert.equal(r.status,operation==='GET'?200:403);}
    const priorDate=new Date(`${month}-15T12:00:00Z`);priorDate.setUTCMonth(priorDate.getUTCMonth()-1);const prior=monthKey(priorDate.getTime());
    await db.doc(`listenerChartMonths/${prior}`).set({state:'open'});await db.doc(`listenerChartMonths/${prior}/songs/${songs[0].id}`).set({...song,id:songs[0].id});
    const archive=await call('getMonthlySongRatings',{month:prior},admin);assert.equal(archive.result.closed,true);assert.equal((await db.doc(`listenerChartMonths/${prior}`).get()).data().state,'closed');
    assert.equal((await call('submitSongRating',{...removal,month:prior,commandId:randomUUID()},voter)).status,400);
    assert.deepEqual((await call('getMonthlySongRatings',{month:prior},admin)).result.rows,archive.result.rows);
    console.log('Firebase-Emulator: Rücknahme eigener/letzter Stimmen, atomare Aggregate, Idempotenz, Fremdschutz, Monatsarchiv, Adminprüfung, App Check und direkte Zugriffssperren bestanden.');
    try{await fetch('http://127.0.0.1:18765/preview/',{signal:AbortSignal.timeout(1000)});}catch{web=spawn(process.execPath,[path.join(__dirname,'serve-web.cjs')],{cwd:root,stdio:'ignore',windowsHide:true});for(let i=0;i<30;i++){try{await fetch('http://127.0.0.1:18765/preview/');break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}}
    const browser=await chromium.launch({headless:true});
    try{
      const context=await browser.newContext({viewport:{width:1440,height:900},locale:'de-DE',serviceWorkers:'block'});const outside=[];
      await context.route('**/*',route=>{
        const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&[18765,...Object.values(ports)].includes(Number(u.port)))return route.continue();
        if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/12.19.0/'))return route.continue();
        if(u.pathname.endsWith('/history.json'))return route.fulfill({json:history});
        if(u.pathname.endsWith('/whoIsLive.php'))return route.fulfill({body:'autodj'});
        outside.push(u.origin+u.pathname);return route.abort();
      });
      const page=await context.newPage();await page.goto('http://127.0.0.1:18765/preview/?firebase=charts-emulator#hoerercharts');
      // Der Emulator startet je Callable einen eigenen Prozess; kalte Starts dürfen bis 20 Sekunden brauchen.
      const expect=require('@playwright/test').expect.configure({timeout:20000});await expect(page.locator('.chart-song')).toHaveCount(10,{timeout:20000});
      assert.equal((await auth.listUsers()).users.length,4,'Bloßer Seitenbesuch legt kein Konto an');
      await page.reload(); await expect(page.locator('.chart-song')).toHaveCount(10);
      assert.equal((await auth.listUsers()).users.length,4,'Auch Neuladen legt kein Konto an');
      await page.locator('.chart-song').first().getByRole('radio',{name:'4 Sterne',exact:true}).check();await expect(page.locator('.chart-song-status').first()).toHaveText('4 von 5 Sternen');
      assert.equal((await auth.listUsers()).users.length,5,'Erste Bewertung legt genau einen Gast an');
      const firstCard=page.locator('.chart-song').first();
      await page.reload();await expect(firstCard.getByRole('radio',{name:'4 Sterne',exact:true})).toBeChecked();
      assert.equal((await auth.listUsers()).users.length,5,'Neuladen verwendet dieselbe Gastkennung');
      await firstCard.getByRole('button',{name:'Bewertung entfernen',exact:true}).click();
      await expect(firstCard.locator('.chart-song-status')).toHaveText('Bewertung entfernt');
      await expect(firstCard.locator('input:checked')).toHaveCount(0);
      assert.equal((await call('getMonthlySongRatings',{month},admin)).result.totalVotes,11);
      await page.reload();await expect(page.locator('.chart-song')).toHaveCount(10);
      await expect(firstCard.getByRole('button',{name:'Bewertung entfernen',exact:true})).toBeHidden();
      await firstCard.getByRole('radio',{name:'4 Sterne',exact:true}).check();
      await expect(firstCard.locator('.chart-song-status')).toHaveText('4 von 5 Sternen');
      await page.screenshot({path:path.join(work,'emulator-voting.png'),fullPage:true});
      await page.keyboard.press('Control+Backquote');await expect(page.locator('.preview-switch')).toBeHidden();
      await page.locator('#editor-email').fill('admin@example.invalid');await page.locator('#editor-password').fill('Vorschau123!');await page.locator('#editor-login-form button[type=submit]').click();
      await expect(page.locator('body')).toHaveAttribute('data-editor-can-charts-manage','true',{timeout:20000});await page.evaluate(()=>location.hash='auswertung');await expect(page.locator('#charts-admin')).toBeVisible();
      const visitor=await context.newPage();
      await visitor.goto('http://127.0.0.1:18765/preview/?firebase=charts-emulator#start');
      await expect(visitor.locator('html')).toHaveAttribute('data-appearance','standard');
      await page.locator('#designs-link').click();
      await expect(page.locator('#seasonal-settings')).toBeVisible();
      await page.locator('#seasonal-appearance').check();
      await expect(page.locator('#seasonal-feedback')).toHaveText('Gestaltung gespeichert.');
      await expect(visitor.locator('html')).toHaveAttribute('data-appearance','christmas');
      await page.locator('#seasonal-appearance').uncheck();
      await expect(visitor.locator('html')).toHaveAttribute('data-appearance','standard');
      await visitor.close();
      await page.locator('#charts-admin-link').click();
      await expect(page.locator('#charts-report-rows tr')).toHaveCount(10);await expect(page.locator('#charts-report-status')).toContainText('12 Stimmen');
      await page.locator('#charts-admin').screenshot({path:path.join(work,'emulator-admin.png')});
      await page.locator('#charts-visible').uncheck();
      await expect(page.locator('#charts-visibility-status')).toHaveText('Reiter für Besucher ausgeblendet.');
      assert.equal((await call('getSongRatingSettings',{},voter)).result.visible,false);
      await page.locator('#charts-visibility').screenshot({path:path.join(work,'emulator-settings.png')});
      await page.reload();
      await expect(page.locator('.chart-song')).toHaveCount(10);
      await expect(page.locator('#page-auswertung')).toBeVisible();
      await expect(page.locator('#charts-visible')).not.toBeChecked();
      assert.deepEqual(outside,[]);console.log('Echte Browserbedienung gegen Auth-/Functions-/Firestore-Emulator bestanden; isolierte Aufnahmen liegen unter build/charts-firebase/.');
    }finally{await browser.close();}
    await require('./test-listener-lifecycle-firebase.cjs').check({auth,db,Timestamp:req('firebase-admin/firestore').Timestamp});
    if(process.argv.includes('--android')) await require('./test-listener-android.cjs').check({auth,db,Timestamp:req('firebase-admin/firestore').Timestamp,work});
  }finally{web?.kill();await deleteApp(app);}
}
(process.argv[2]==='check'?check():run()).catch(error=>{console.error(error.stack);process.exitCode=1;});
