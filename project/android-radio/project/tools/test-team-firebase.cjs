const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { chromium } = require('@playwright/test');
const { seed, projectId, bucket, ports, root, work } = require('./team-firebase.cjs');
const req = createRequire(path.join(root, 'project/firebase/functions/package.json'));
const { initializeApp, deleteApp } = req('firebase-admin/app');
const { getFirestore } = req('firebase-admin/firestore');
const { getStorage } = req('firebase-admin/storage');
const sharp = req('sharp');
const imageName = 'team-firebase-test';

async function signIn(email) {
  const response = await fetch(`http://127.0.0.1:${ports.auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-only`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({email,password:'Vorschau123!',returnSecureToken:true}),
  });
  assert.equal(response.status,200); return (await response.json()).idToken;
}
async function call(name, data, token, appCheck=true) {
  const appToken = Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url') + '.' +
    Buffer.from(JSON.stringify({sub:'team-emulator',app_id:'team-emulator',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url') + '.';
  const response = await fetch(`http://127.0.0.1:${ports.functions}/${projectId}/europe-west3/${name}`, {
    method:'POST', headers:{'content-type':'application/json',...(appCheck?{'X-Firebase-AppCheck':appToken}:{}),...(token?{authorization:'Bearer '+token}:{})}, body:JSON.stringify({data}),
  });
  return {status:response.status,...await response.json()};
}
async function main() {
  await seed();
  const app=initializeApp({projectId,storageBucket:bucket},'team-integration');
  const db=getFirestore(app);
  try {
    if(process.argv[2]==='restart') {
      const data=(await db.doc('editorialTeam/current').get()).data();
      assert.equal(data.profiles[0].nick,'Beispielmoderation');
      assert.equal(data.profiles[0].functions.includes('Technik'),true);
      const photo=await fetch(data.profiles[0].photo);
      assert.equal(photo.status,200);
      assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format,'webp');
      console.log('Neustartprüfung bestanden: Profil, Bild und Konten aus dem Emulator-Export wiederhergestellt.');
      return;
    }
    const admin=await signIn('admin@example.invalid');
    const editor=await signIn('sendeplan@example.invalid');
    const stranger=await signIn('fremd@example.invalid');
    await require('./test-schedule-firebase.cjs')({db,call,admin,editor,stranger,projectId,ports});
    const payload={commandId:'profileIntegration001',operation:'saveProfile',expectedRevision:0,
      profile:{id:imageName,nick:'Beispielmoderation',functions:['Moderator','Technik'],gender:'female',about:'Grüße aus dem Teststudio.',music:'Rock und Pop',photo:''}};
    for(const token of [null,editor,stranger]) {
      const denied=await call('submitModeratorChange',payload,token);
      assert.ok([401,403].includes(denied.status));
    }
    const bytes=await sharp(path.join(root,'project/firebase/hosting/preview/assets/team-profile-placeholder.png'))
      .resize({width:800,height:600,fit:'inside'}).png().toBuffer();
    assert.ok(bytes.length<=1024*1024);
    fs.mkdirSync(path.join(work,'fixtures'),{recursive:true});
    const file=path.join(work,'fixtures/portrait.png'); fs.writeFileSync(file,bytes);
    payload.profile.photo='data:image/png;base64,'+bytes.toString('base64');
    const saved=await call('submitModeratorChange',payload,admin);
    assert.equal(saved.status,200,JSON.stringify(saved.error));
    assert.equal(saved.result.state,'applied');
    const repeated=await call('submitModeratorChange',payload,admin);
    assert.equal(repeated.result.resultRevision,1);
    const publicTeam=await call('getPublicTeam',{});
    assert.equal(publicTeam.result.profiles[0].nick,'Beispielmoderation');
    assert.equal('photoPath' in publicTeam.result.profiles[0],false);
    const image=await fetch(publicTeam.result.profiles[0].photo); assert.equal(image.status,200);
    const objects=await getStorage(app).bucket().getFiles({prefix:'team-profiles/'});
    assert.equal(objects[0].length,1);
    const forbiddenWrite=await fetch(`http://127.0.0.1:${ports.firestore}/v1/projects/${projectId}/databases/(default)/documents/editorialTeam/current`,{
      method:'PATCH',headers:{authorization:'Bearer '+admin,'content-type':'application/json'},body:JSON.stringify({fields:{forbidden:{booleanValue:true}}}),
    });
    assert.equal(forbiddenWrite.status,403);
    const forbiddenUpload=await fetch(`http://127.0.0.1:${ports.storage}/v0/b/${bucket}/o?name=team-profiles%2Fforbidden.webp`,{
      method:'POST',headers:{authorization:'Bearer '+admin,'content-type':'image/webp'},body:bytes,
    });
    assert.equal(forbiddenUpload.status,403);
    const conflict=await call('submitModeratorChange',{...payload,commandId:'profileConflict0001'},admin);
    assert.equal(conflict.error.status,'ABORTED');
    assert.equal((await getStorage(app).bucket().getFiles({prefix:'team-profiles/'}))[0].length,1);
    console.log('Firebase-Integration bestanden: Callable, Rollen, Konflikte, Bildumwandlung und direkte Schreibsperren.');
    await browserCheck(file,db,admin);
    await db.doc('accountPermissions/outside-allowlist').set({version:1,revision:1,enabled:true,ownerProtected:false,
      permissions:{pageStartDraft:true,scheduleDraft:true,teamDraft:true}});
    const pageBefore=await db.doc('editorialContent/start').get();
    const pageDraft={id:'emulatorPageDraft001',kind:'page',payload:{pageId:'start',expectedRevision:pageBefore.data()?.revision||0,
      content:{schemaVersion:1,heading:'Prüfentwurf',intro:'Test',welcomeHeading:'',welcomeContent:{version:1,blocks:[]}}}};
    assert.equal((await call('submitEditorialDraft',pageDraft,stranger)).result.state,'pending');
    assert.equal((await db.doc('editorialContent/start').get()).data()?.revision||0,pageDraft.payload.expectedRevision);
    const queue=await call('listEditorialDrafts',{},admin);
    assert.ok(queue.result.items.some(item=>item.id===pageDraft.id&&item.canReview));
    assert.equal((await call('reviewEditorialDraft',{id:pageDraft.id,decision:'approve'},admin)).result.state,'approved');
    assert.equal((await db.doc('editorialContent/start').get()).data().heading,'Prüfentwurf');
    const schedule={commandId:'emulatorScheduleDraft1',operation:'save',week:'2030-01-07',expectedRevision:0,
      entry:{date:'2030-01-07',kind:'live',timing:'fixed',start:'12:00',end:'14:00',nick:'TestDJ',topic:'Prüfsendung'}};
    assert.equal((await call('submitEditorialDraft',{id:schedule.commandId,kind:'schedule',payload:schedule},stranger)).result.state,'pending');
    assert.equal((await call('reviewEditorialDraft',{id:schedule.commandId,decision:'approve'},admin)).result.state,'approved');
    assert.equal((await db.doc('publicSchedules/2030-01-07').get()).data().entries[0].topic,'Prüfsendung');
    const large=Buffer.concat([bytes,Buffer.alloc(20*1024*1024-bytes.length)]);
    const teamBefore=(await db.doc('editorialTeam/current').get()).data();
    const team={commandId:'emulatorTeamDraft0001',operation:'saveProfile',expectedRevision:teamBefore.profileRevision||0,
      profile:{id:'draft-profile',nick:'Entwurfsteam',functions:['Moderation'],gender:'unspecified',about:'Test',music:'Musik',photo:'data:image/png;base64,'+large.toString('base64')}};
    const submitted=await call('submitEditorialDraft',{id:team.commandId,kind:'team',payload:team},stranger);
    assert.equal(submitted.status,200,JSON.stringify(submitted.error));
    assert.equal(submitted.result.state,'pending');
    assert.equal((await db.doc('editorialTeam/current').get()).data().profiles.length,teamBefore.profiles.length);
    const approved=await call('reviewEditorialDraft',{id:team.commandId,decision:'approve'},admin);
    assert.equal(approved.status,200,JSON.stringify(approved.error));
    assert.equal((await db.doc('editorialTeam/current').get()).data().profiles.length,teamBefore.profiles.length+1);
    console.log('Freigabeprüfung bestanden: Seiten, Sendeplan und Team einschließlich 20-MB-Bild im isolierten Firebase-Emulator.');
  } finally { await deleteApp(app); }
}

async function browserCheck(file,db,admin) {
  const browser=await chromium.launch();
  const external=[];
  const errors=[];
  try {
    const context=await browser.newContext({viewport:{width:1440,height:900},locale:'de-DE',reducedMotion:'reduce',serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='127.0.0.1'&&[18765,...Object.values(ports)].includes(Number(url.port))) return route.continue();
      // Nur der öffentliche, fest versionierte SDK-Code kommt von außen; alle Nutzerdaten bleiben im Emulator.
      if(url.hostname==='www.gstatic.com'&&url.pathname.startsWith('/firebasejs/12.19.0/')) return route.continue();
      // Der SDK-Netzwerktest nach Offline/Wiederverbindung erhält einen synthetischen lokalen Pixel.
      if(url.origin==='https://www.google.com'&&url.pathname==='/images/cleardot.gif')return route.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
      if(url.pathname.endsWith('/getPublicStationState')) return route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:false,onAir:false}});
      if(url.pathname.endsWith('/history.json')) return route.fulfill({json:[]});
      if(url.pathname.endsWith('/whoIsLive.php')) return route.fulfill({body:'autodj'});
      external.push(url.origin+url.pathname); return route.abort();
    });
    const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:18765/preview/?firebase=emulator#team');
    await page.locator('.team-card').waitFor();
    await page.waitForFunction(()=>document.documentElement.dataset.navigationReady==='true'&&!document.body.inert);
    assert.equal(await page.locator('.preview-switch').isVisible(),false);
    await page.keyboard.press('Control+Backquote');
    await page.locator('#editor-email').fill('admin@example.invalid');
    await page.locator('#editor-password').fill('Vorschau123!');
    await page.locator('#editor-login-form button[type=submit]').click();
    await page.locator('#editor-toolbar').waitFor({state:'visible'});
    await page.locator('#editor-edit').click();await page.locator('.team-card').first().click();
    await page.locator('#team-profile-form').waitFor({state:'visible'});
    const ownStatus=db.doc('users/test-admin/wishStatuses/native-ui-check');
    const foreignStatus=db.doc('users/outside-allowlist/wishStatuses/native-ui-check');
    const now=new Date();
    await foreignStatus.set({state:'queued',position:1,createdAt:now,updatedAt:now});
    const beforeOwn=await page.locator('.radio-deck').boundingBox();
    await ownStatus.set({state:'queued',position:3,createdAt:now,updatedAt:now});
    await page.waitForFunction(()=>document.getElementById('own-wish-rank').textContent==='Platz 3');
    assert.equal(await page.locator('#own-wish-title').isVisible(),false,'Ohne bestätigten Songtext wird kein Titel erfunden.');
    assert.deepEqual(await page.locator('.radio-deck').boundingBox(),beforeOwn,'Eigener Wunsch verändert die Playergeometrie nicht.');
    await ownStatus.update({state:'preparing',position:1,updatedAt:new Date()});
    await page.waitForFunction(()=>document.getElementById('own-wish-stage').textContent==='Wird vorbereitet');
    assert.equal(await page.locator('#own-wish-rank').textContent(),'Platz 1');
    await ownStatus.update({state:'done',position:null,updatedAt:new Date()});
    await page.locator('#own-wish').waitFor({state:'hidden'});
    await ownStatus.delete();await foreignStatus.delete();
    console.log('Eigener Wunschstatus bestanden: echte authentifizierte Sammlung, Position/Status, fremde Daten getrennt, keine erfundenen Titel und stabile Geometrie.');
    await page.locator('#team-edit-about').fill('Dauerhaft gespeichert: Grüße aus dem Teststudio.');
    await page.locator('#team-edit-photo').setInputFiles(file);
    await page.waitForFunction(()=>!document.getElementById('team-edit-save').disabled);
    await page.locator('#team-edit-save').click();
    await page.getByText('Profil gespeichert.',{exact:true}).waitFor();
    await page.reload();
    await page.locator('#editor-toolbar').waitFor({state:'visible'});await page.locator('#editor-edit').click();await page.locator('.team-card').first().click();
    await page.locator('#team-profile-form').waitFor({state:'visible'});
    assert.equal(await page.locator('#team-edit-about').innerText(),'Dauerhaft gespeichert: Grüße aus dem Teststudio.');
    assert.ok((await page.locator('#team-edit-photo-preview').getAttribute('src')).startsWith('http://127.0.0.1:19199/'));
    await page.locator('#team-edit-new').click();
    await page.locator('#team-edit-name').fill('Beispielredaktion');
    await page.locator('#team-edit-gender').selectOption('male');
    await page.locator('#team-edit-function').fill('Redakteur');
    await page.locator('#team-function-add').click();
    await page.locator('#team-edit-save').click();
    await page.getByText('Profil gespeichert.',{exact:true}).waitFor();
    assert.equal(await page.locator('.team-card').count(),2);
    await page.locator('#team-edit-remove').click();
    await page.locator('#team-edit-confirm-remove').click();
    await page.getByText('Mitglied entfernt.',{exact:true}).waitFor();
    assert.equal(await page.locator('.team-card').count(),1);
    // Antwortverlust nach echtem Commit: derselbe Entwurf darf kein zweites Bild/Profil erzeugen.
    await page.locator('#team-edit-music').fill('Rock, Pop und elektronische Musik');
    await page.route('**/europe-west3/submitModeratorChange',async route=>{
      await route.fetch(); await route.abort('failed');
    },{times:1});
    await page.locator('#team-edit-save').click();
    await page.getByText('Die Änderung konnte nicht bestätigt werden. Bitte versuche es erneut.',{exact:true}).waitFor();
    await page.locator('#team-edit-save').click();
    await page.getByText('Profil gespeichert.',{exact:true}).waitFor();
    const captures=path.join(work,'screenshots');fs.mkdirSync(captures,{recursive:true});
    await page.locator('#local-team-editor').evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.screenshot({path:path.join(captures,'desktop-editor.png'),fullPage:false});
    await page.locator('#team-edit-preview').click();
    await page.screenshot({path:path.join(captures,'desktop-profile.png'),fullPage:false});
    await page.locator('#team-profile-close').click();
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(captures,'mobile-editor.png'),fullPage:true});
    await page.locator('#team-edit-preview').click();
    await page.screenshot({path:path.join(captures,'mobile-profile.png'),fullPage:false});
    await page.locator('#team-profile-close').click();
    const publicContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    // Dieselben Sperren gelten auch für einen unabhängigen Browserkontext.
    await publicContext.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&[18765,...Object.values(ports)].includes(Number(u.port)))return route.continue();
      if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/12.19.0/'))return route.continue();
      if(u.origin==='https://www.google.com'&&u.pathname==='/images/cleardot.gif')return route.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
      if(u.pathname.endsWith('/getPublicStationState'))return route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:false,onAir:false}});
      if(u.pathname.endsWith('/history.json'))return route.fulfill({json:[]});
      if(u.pathname.endsWith('/whoIsLive.php'))return route.fulfill({body:'autodj'});
      external.push(u.origin+u.pathname);return route.abort();
    });
    const other=await publicContext.newPage();
    await other.goto('http://127.0.0.1:18765/preview/?firebase=emulator#team');
    await other.locator('.team-card').waitFor();
    await other.waitForFunction(()=>document.documentElement.dataset.navigationReady==='true'&&!document.body.inert);
    assert.equal(await other.locator('#team-profile-form').isVisible(),false);
    await other.locator('.team-card').first().click();
    assert.ok((await other.locator('#team-profile-sections').innerText()).includes('Dauerhaft gespeichert:'));
    await other.locator('#team-profile-close').click();
    await other.keyboard.press('Control+Backquote');
    await other.locator('#editor-email').fill('sendeplan@example.invalid');
    await other.locator('#editor-password').fill('Vorschau123!');
    await other.locator('#editor-login-form button[type=submit]').click();
    await other.waitForFunction(()=>document.body.dataset.editorCanScheduleEdit==='true'&&document.body.dataset.editorCanTeamProfilesEdit==='false');
    assert.equal(await other.locator('#editor-toolbar').isVisible(),false);
    assert.equal(await other.locator('#team-profile-form').isVisible(),false);
    await other.evaluate(()=>location.hash='sendeplan');
    await other.locator('#editor-toolbar').waitFor({state:'visible'});
    await other.evaluate(()=>location.hash='team');
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    await require('./test-page-content-firebase.cjs')({page,other,publicContext,db,call,admin,file});
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('Browserintegration bestanden: echter SDK-Login, Profilspeicherung, Bild, Neuladen, unabhängiger Browser und Sendeplanrolle.');
  } finally { await browser.close(); }
}

main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
