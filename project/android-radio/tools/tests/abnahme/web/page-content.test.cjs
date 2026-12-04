const {test,expect}=require('../../hilfen/browser.cjs');
const path=require('node:path');
async function fixture(context){
  const errors=[],outside=[];
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/firebase-client.js'))return route.fulfill({contentType:'text/javascript',body:'export async function getRadioFirebaseClient(){return null;}'});
    if(url.hostname==='127.0.0.1')return route.continue();
    if(url.hostname==='www.gstatic.com'&&url.pathname.endsWith('/firebase-firestore.js'))return route.fulfill({contentType:'text/javascript',body:'export const doc=()=>({});export const getFirestore=()=>({});export const onSnapshot=()=>()=>{};'});
    if(url.pathname.endsWith('/getPublicStationState'))return route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:true,onAir:false}});
    if(url.pathname.endsWith('/history.json'))return route.fulfill({json:[]});
    if(url.pathname.endsWith('/whoIsLive.php'))return route.fulfill({body:'autodj'});
    if(url.href==='https://mischwerk.sp.radio.fm/statistics?json=1')return route.fulfill({json:{totalstreams:1,activestreams:1,streams:[{id:1,streampath:'/stream',serverurl:'https://mischwerk.spcast.eu',streamstatus:1,backupstatus:0,songtitle:'Beispielband - Abendlicht'}]}});
    outside.push(url.origin+url.pathname);return route.abort();
  });
  return()=>{expect(errors).toEqual([]);expect(outside).toEqual([]);};
}
async function role(page,role){await expect(page.locator('body')).not.toHaveAttribute('inert');await page.keyboard.press('Control+Backquote');await page.locator(`button[data-preview-role="${role}"]`).click();}
async function edit(page){await page.locator('#editor-edit').click();}
const heading=page=>page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true});
test('Redaktionsleiste steht neben der Wortmarke und verdeckt die Navigation nicht',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Textpflege erfolgt im PC-Browser.');
  const verify=await fixture(context);await page.goto('/preview/');await role(page,'admin');
  const toolbar=page.locator('#editor-toolbar'),brand=page.locator('.wordmark'),nav=page.locator('#site-nav');
  for(const width of [1920,1440,1093]){
    await page.setViewportSize({width,height:900});
    for(const mode of ['read','edit']){
      if(mode==='edit')await edit(page);
      const [a,b,n]=await Promise.all([brand.boundingBox(),toolbar.boundingBox(),nav.boundingBox()]);
      expect(b.x).toBeGreaterThanOrEqual(a.x+a.width-1);
      if(await nav.isVisible())expect(b.x+b.width<=n.x+1||b.y+b.height<=n.y+1).toBeTruthy();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
      if(mode==='edit')await page.locator('#content-discard').click();
    }
  }
  verify();
});
test('Nur Admin sieht Seitentexte; Chartstürmer verwendet Namen, Überschrift und das freigegebene Symbol',async({page,context})=>{
  const verify=await fixture(context);await page.goto('/preview/#hoerercharts');
  await expect(page.locator('#charts-title')).toHaveText('Ab in die Charts');
  await expect(page.locator('#page-hoerercharts .charts-heading > p')).toContainText('Wie gefallen dir die zuletzt gespielten Songs?');
  await expect(page.locator('#page-hoerercharts .charts-heading > p')).toContainText('Manche Songs bleiben hängen, andere werden zu echten Lieblingsliedern.');
  await expect(page.locator('#page-hoerercharts .charts-heading > p')).toContainText('Aus euren Favoriten werden Monat für Monat unsere Hörercharts.');
  const tab=page.locator('.nav [data-page-link="hoerercharts"]');await expect(tab).toContainText('Chartstürmer');
  await expect(tab.locator('path').first()).toHaveAttribute('d','M16 7h6v6');await expect(tab.locator('path').last()).toHaveAttribute('d','m22 7-8.5 8.5-5-5L2 17');
  await role(page,'scheduleEditor');await expect(page.locator('#page-content-editor')).toBeHidden();
  await role(page,'admin');if(test.info().project.name==='mobile'){await expect(page.locator('#editor-toolbar')).toBeHidden();verify();return;}await edit(page);await expect(page.locator('#page-content-editor')).toBeVisible();
  verify();
});
test('Zwei geöffnete Ansichten aktualisieren öffentlich, erhalten Entwürfe und erkennen Revisionskonflikte',async({page,context})=>{
  test.skip(test.info().project.name==='mobile','Die Textpflege erfolgt im PC-Browser.');
  const verify=await fixture(context);await page.goto('/preview/');const other=await context.newPage();await other.goto('/preview/');
  await role(page,'admin');await role(other,'admin');
  await edit(page);await edit(other);
  await heading(other).fill('Mein offener Entwurf');
  await heading(page).fill('Musik aus dem MischWerk');await page.locator('#content-save').click();
  await expect(page.locator('#page-content-message')).toHaveText('Texte lokal gespeichert.');
  await expect(other.locator('#page-content-message')).toContainText('inzwischen geändert',{timeout:5000});
  await expect(heading(other)).toHaveText('Mein offener Entwurf');
  await other.locator('#content-save').click();await expect(other.locator('#page-content-message')).toContainText('inzwischen geändert');
  await other.locator('#content-discard').click();await expect(other.locator('#hero-title')).toHaveText('Musik aus dem MischWerk');
  await other.reload();await expect(other.locator('#hero-title')).toHaveText('Musik aus dem MischWerk');verify();
});
test('Begrüßung bleibt zunächst unsichtbar und unterstützt Formatierungsbuttons sowie langen Dokumentlauf',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Textpflege erfolgt im PC-Browser.');
  const verify=await fixture(context);await page.goto('/preview/');await expect(page.locator('#page-welcome')).toBeHidden();await role(page,'admin');await edit(page);
  const body=page.getByRole('textbox',{name:'Begrüßungstext',exact:true});await body.fill('Musik verbindet.');await body.focus();await page.keyboard.press('Control+a');
  const toolbar=page.getByRole('toolbar',{name:'Begrüßungstext formatieren'});
  await toolbar.getByRole('button',{name:'Fett',exact:true}).click();await expect(body.locator('strong,b')).toHaveCount(1);
  await toolbar.getByRole('button',{name:'Kursiv',exact:true}).click();await expect(body.locator('em,i')).toHaveCount(1);
  await toolbar.getByRole('button',{name:'Aufzählung',exact:true}).click();await expect(body.locator('ul')).toHaveCount(1);
  await toolbar.getByRole('button',{name:'Nummerierte Liste',exact:true}).click();await expect(body.locator('ol')).toHaveCount(1);
  await page.locator('#welcome-heading').fill('Willkommen im Studio');await page.locator('#content-save').click();
  await expect(page.locator('#page-content-message')).toHaveText('Texte lokal gespeichert.');
  await expect(page.locator('#page-welcome')).toBeVisible();await expect(page.locator('#welcome-body ol strong')).toHaveText('Musik verbindet.');await expect(page.locator('#welcome-body em')).toHaveText('Musik verbindet.');
  await page.evaluate(()=>location.hash='team');await expect(page.locator('#page-team')).toBeVisible();await expect(page.locator('#page-welcome')).toBeHidden();
  await page.evaluate(()=>location.hash='start');await edit(page);await body.fill('Ein ausführlicher Begrüßungstext aus dem Teststudio. '.repeat(80));await page.locator('#content-save').click();
  await expect(page.locator('#page-content-message')).toHaveText('Texte lokal gespeichert.');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight>innerHeight)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'){
    await edit(page);await body.fill('Willkommen im Teststudio.\nHier teilen wir Musik und Geschichten.');await page.locator('#content-save').click();
    await expect(page.locator('#page-content-message')).toHaveText('Texte lokal gespeichert.');
    await page.screenshot({path:path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots',`content-${info.project.name}-welcome.png`),fullPage:true,animations:'disabled'});
    await edit(page);await page.locator('#page-welcome').scrollIntoViewIfNeeded();await page.screenshot({path:path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots',`content-${info.project.name}-editor.png`),fullPage:true,animations:'disabled'});
  }
  verify();
});

test('Einfügen übernimmt nur unterstützte Textformatierung und führt keine fremden Inhalte aus',async({page,context})=>{
  test.skip(test.info().project.name==='mobile','Die Textpflege erfolgt im PC-Browser.');
  const verify=await fixture(context);await page.goto('/preview/');await role(page,'admin');await edit(page);
  const body=page.getByRole('textbox',{name:'Begrüßungstext',exact:true});await body.fill('');await body.focus();
  await body.evaluate(el=>{
    const clipboardData=new DataTransfer();clipboardData.setData('text/html','<p><strong>Musik</strong> und <em>Geschichten</em></p><ul><li><a href="https://example.invalid">Pop</a><img src="https://example.invalid/pixel"></li></ul><script>window.untrustedPasteExecuted=true</script><style>body{display:none}</style>');
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));
  });
  await expect(body.locator('strong')).toHaveText('Musik');await expect(body.locator('em')).toHaveText('Geschichten');
  await expect(body.locator('a,img,script,style,iframe')).toHaveCount(0);
  await page.locator('#content-save').click();await expect(page.locator('#page-content-message')).toHaveText('Texte lokal gespeichert.');
  await expect(page.locator('#welcome-body ul')).toContainText('Pop');
  expect(await page.evaluate(()=>window.untrustedPasteExecuted)).toBeUndefined();verify();
});
test('Gespeicherte Begrüßung bleibt im Handybrowser als normaler Seiteninhalt lesbar',async({page,context},info)=>{
  test.skip(info.project.name!=='mobile','Die öffentliche mobile Begrüßung ergänzt die PC-Pflegeprüfung.');const verify=await fixture(context);
  await page.addInitScript(()=>localStorage.setItem('radio-mischwerk.page-content-demo.v1',JSON.stringify({start:{schemaVersion:1,revision:1,heading:'Die Mischung macht’s.',intro:'Musik für deinen Tag.',welcomeHeading:'Willkommen im Studio',welcomeContent:{version:1,blocks:[{type:'paragraph',runs:[{text:'Musik verbindet.',strong:true}]}]}}})));
  await page.goto('/preview/');await expect(page.locator('#welcome-body strong')).toHaveText('Musik verbindet.');await expect(page.locator('#page-welcome')).toBeVisible();await expect(page.locator('#editor-toolbar')).toBeHidden();if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots/content-mobile-welcome.png'),fullPage:true,animations:'disabled'});verify();
});
