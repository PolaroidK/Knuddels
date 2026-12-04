const {test,expect}=require('../../hilfen/browser.cjs');

test('Lokaler Echtzugang verwendet Firebase-Daten und erlaubt nur dem Admin die Profilpflege',async({page})=>{
  test.skip(test.info().project.name==='mobile','Die Profilpflege erfolgt ausschließlich im PC-Browser.');
  const unexpected=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/firebase-client.js'))return route.fulfill({contentType:'text/javascript',body:`
      const data={version:1,ready:true,revision:0,profileRevision:1,moderators:[],profiles:[
        {id:'test-profile',nick:'Firebase-Beispiel',functions:['Moderator'],gender:'female',about:'Aus Firebase',music:'Pop',photo:''}]};
      let chartsVisible=true;const authListeners=new Set();
      const client={auth:{currentUser:null},db:{},onUserChanged:fn=>{authListeners.add(fn);fn(client.auth.currentUser);return()=>authListeners.delete(fn);},ensureAnonymousUser:async()=>({uid:'guest'}),
        signInEditor:async(email)=>{client.auth.currentUser={uid:email,email,emailVerified:true,isAnonymous:false};for(const fn of authListeners)fn(client.auth.currentUser);return{user:client.auth.currentUser};},
        signOut:async()=>{client.auth.currentUser=null;for(const fn of authListeners)fn(null);},callable:name=>async(payload)=>{
          const admin=client.auth.currentUser?.email==='admin@example.invalid';
          if(name==='getPublicTeam')return{data:JSON.parse(JSON.stringify(data))};
          if(name==='getSongRatingSettings')return{data:{visible:chartsVisible}};
          if(name==='setSongRatingVisibility'){
            if(!admin)throw{code:'functions/permission-denied'};
            chartsVisible=payload.visible;window.__sharedChartsVisible=chartsVisible;
            return{data:{saved:true,visible:chartsVisible}};
          }
          if(name==='getPublicSchedule'){
            window.__firebaseScheduleReads=(window.__firebaseScheduleReads||0)+1;
            const day=window.radioScheduleEditorContext().day;
            return{data:{ready:true,week:payload.week,revision:42,entries:[{id:'firebase-example',date:day,start:'12:00',end:'14:00',kind:'live',timing:'fixed',topic:'Sendung aus Firebase',moderator:'Firebase-Beispiel'}]}};
          }
          if(name==='getScheduleEditorAccess')return{data:{allowed:!!client.auth.currentUser,role:admin?'admin':'scheduleEditor'}};
          if(name==='getModeratorEditorAccess')return{data:{allowed:admin,role:admin?'admin':null,canManageModerators:admin,capabilities:{scheduleEdit:!!client.auth.currentUser,homepageEdit:admin,pageStartEdit:admin,pageTeamEdit:admin,pageWishEdit:admin,pageScheduleEdit:admin,pageHistoryEdit:admin,pageChartsEdit:admin,teamProfilesEdit:admin,chartsManage:admin}}};
          if(name==='submitModeratorChange'){
            if(!admin)throw{code:'functions/permission-denied'};
            data.profiles=[payload.profile];data.profileRevision++;
            window.__profileSavedToFirebase=true;
            return{data:{state:'applied',profileId:payload.profile.id,resultRevision:data.profileRevision}};
          }
          return{data:{ready:false,entries:[],wishboxOpen:false,updatedAt:Date.now()}};
        }};
      export async function getRadioFirebaseClient(){return client;}
    `});
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.href==='https://mischwerk.sp.radio.fm/statistics?json=1')return route.fulfill({status:503,body:''});
    if(url.hostname==='www.gstatic.com'&&url.pathname.endsWith('/firebase-firestore.js'))return route.fulfill({contentType:'text/javascript',body:'export const doc=()=>({});export const getFirestore=()=>({});export const onSnapshot=()=>()=>{};'});
    if(url.pathname.endsWith('/getPublicStationState'))return route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:false,onAir:false}});
    if(url.pathname.endsWith('/history.json'))return route.fulfill({json:[]});
    if(url.pathname.endsWith('/whoIsLive.php'))return route.fulfill({body:'autodj'});
    unexpected.push(url.origin+url.pathname);return route.abort();
  });
  await page.goto('/preview/?firebase=live#team');
  await expect(page.locator('.charts-local-note')).toHaveCount(0);
  await expect(page.locator('.team-card')).toHaveCount(1);
  await expect(page.locator('.team-card')).toContainText('Firebase-Beispiel');
  await page.keyboard.press('Control+Backquote');
  await expect(page.locator('.preview-switch')).toBeHidden();
  await page.locator('#editor-email').fill('admin@example.invalid');
  await page.locator('#editor-password').fill('SynthetischesPasswort');
  await page.locator('#editor-login-form button[type=submit]').click();
  await expect(page.locator('#editor-drawer')).toHaveAttribute('aria-hidden','true');
  await page.locator('#editor-edit').click();
  await page.locator('.team-card').first().click();
  await expect(page.locator('#team-profile-form')).toBeVisible();
  await expect(page.locator('#team-editor-storage-note')).toHaveText('Mit Firebase verbunden · Änderungen werden dauerhaft gespeichert.');
  await page.locator('#team-edit-about').fill('Im echten Speicherweg geändert');
  await page.locator('#team-edit-save').click();
  await expect(page.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.');
  expect(await page.evaluate(()=>window.__profileSavedToFirebase)).toBe(true);
  await page.evaluate(()=>{window.__profileSavedToFirebase=false;});
  await page.locator('#team-edit-about').focus();await page.keyboard.press('Control+a');
  await page.getByRole('toolbar',{name:'Über mich formatieren'}).getByRole('button',{name:'Fett',exact:true}).click();
  await page.locator('#team-edit-save').click();
  await expect(page.locator('#team-edit-feedback')).toContainText('benötigen die vorbereiteten Firebase-Dienste');
  expect(await page.evaluate(()=>window.__profileSavedToFirebase)).toBe(false);
  await page.evaluate(()=>location.hash='auswertung');
  await expect(page.locator('#charts-visibility-scope')).toHaveCount(0);
  await page.locator('#charts-visible').uncheck();
  await expect(page.locator('#charts-visibility-status')).toHaveText('Reiter für Besucher ausgeblendet.');
  expect(await page.evaluate(()=>window.__sharedChartsVisible)).toBe(false);
  await page.locator('#charts-visible').check();
  await expect(page.locator('#charts-visibility-status')).toHaveText('Reiter für Besucher sichtbar.');
  expect(await page.evaluate(()=>localStorage.getItem('radio-mischwerk.team-preview.v1'))).toBeNull();
  await page.keyboard.press('Control+Backquote');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#editor-signout').click();
  await expect(page.locator('#editor-login-form')).toBeVisible();
  await page.locator('#editor-email').fill('sendeplan@example.invalid');
  await page.locator('#editor-password').fill('SynthetischesPasswort');
  await page.locator('#editor-login-form button[type=submit]').click();
  await expect(page.locator('#editor-drawer')).toHaveAttribute('aria-hidden','true');
  await page.evaluate(()=>location.hash='team');
  await expect(page.locator('#team-profile-form')).toBeHidden();
  await page.goto('about:blank');
  await page.goto('/preview/?firebase=live#sendeplan');
  await expect(page.locator('#schedule-days')).toContainText('Sendung aus Firebase');
  expect(await page.evaluate(()=>window.radioScheduleEditorContext().revision)).toBe(42);
  await page.locator('#week-next').click();
  await expect.poll(()=>page.evaluate(()=>window.__firebaseScheduleReads)).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);expect(unexpected).toEqual([]);
});
