const {test,expect}=require('../../hilfen/browser.cjs');
const path=require('node:path');
const {editorFixture,login,openEditing}=require('../../hilfen/editor.fixture.cjs');

for(const motion of ['reduce','no-preference'])test(`Start nutzt die natürliche Bühnengröße auch mit Konto und Informationstext (${motion})`,async({page,context},info)=>{
  test.skip(info.project.name!=='desktop','Die Fensterprüfung läuft einmal.');test.setTimeout(60_000);
  await page.emulateMedia({reducedMotion:motion});
  const f=await editorFixture(context);
  await context.route('**/getPublicStationState',route=>route.fulfill({json:{updatedAt:Date.now(),wishboxOpen:true,onAir:true,moderatorNick:'MaraDJ',topic:'Musik am Mittag',ticker:{enabled:true,text:'Synthetische Senderinformation',speed:48,direction:'left'}}}));
  await page.goto('/preview/?firebase=live');await page.evaluate(()=>document.fonts.ready);await expect(page.locator('.ticker')).toBeVisible();
  for(const mode of ['visitor','account','preview']){
    if(mode==='account')await login(page);
    if(mode==='preview'){await openEditing(page);await page.locator('#editor-preview').click();}
    for(const [width,height]of [[1440,900],[1920,1080],[2560,1440],[2560,1600],[3440,1440],[3840,2160],[3840,2880],[5120,1440],[5120,2160],[2160,3840],[1440,900]]){
      await page.setViewportSize({width,height});await page.evaluate(()=>location.hash='start');
      await page.evaluate(async()=>{for(let frame=0;frame<4;frame++)await new Promise(requestAnimationFrame);});
      await expect.poll(() => page.evaluate(() => {
        const hero = document.getElementById('start');
        const main = document.querySelector('main');
        const contentBottom = Math.max(...['.hero-copy','.hero-stage'].map(s => hero.querySelector(s).getBoundingClientRect().bottom)) + scrollY;
        const naturalHeight = contentBottom + parseFloat(getComputedStyle(hero).paddingBottom) + parseFloat(getComputedStyle(main).paddingBottom);
        return Math.abs(document.documentElement.scrollHeight - Math.max(innerHeight, naturalHeight));
      }), { message: `${mode}, ${width} × ${height}: natürlicher Seitenlauf für Bild und Text` }).toBeLessThanOrEqual(2);
      // Beide Positionen aus demselben Bild lesen, auch wenn der Browser noch sanft scrollt.
      const {stage,copy}=await page.locator('#start').evaluate(element=>({
        stage:element.querySelector('.hero-stage').getBoundingClientRect().toJSON(),
        copy:element.querySelector('.hero-copy').getBoundingClientRect().toJSON(),
      }));
      const hero=await page.locator('#start').boundingBox();
      expect(stage.width).toBeGreaterThan(200);
      expect(stage.x).toBeGreaterThanOrEqual(copy.x + copy.width);
      expect(Math.abs(stage.width/stage.height-1609/977)).toBeLessThan(.02);
      expect(Math.abs(stage.y+stage.height/2-copy.y-copy.height/2),`${mode}, ${width} × ${height}: gemeinsame Mittelachse`).toBeLessThanOrEqual(1);
    }
  }
  await page.evaluate(()=>{document.querySelector('.hero-copy > p').textContent='Dieser längere redaktionelle Text bleibt vollständig lesbar. '.repeat(60);});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBeGreaterThan(100);
  expect(await page.locator('.hero-copy > p').evaluate(el=>getComputedStyle(el).overflow)).toBe('visible');
  f.verify();expect(f.writes).toEqual([]);
});

test('Homepage nutzt breite und hohe Browserflächen, ohne Inhalte oder Player beim Resize zu verlieren',async({page,context},info)=>{
  test.skip(info.project.name!=='desktop','Die Größenmatrix läuft einmal.');test.setTimeout(60_000);
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live');await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>{window.responsivePlayer=document.getElementById('player');window.responsiveAudio=[];for(const type of ['play','pause'])document.addEventListener(type,()=>responsiveAudio.push(type),true);});
  const readings=[];
  for(const [width,height]of [[1440,900],[1440,1440],[1480,900],[1920,1080],[2560,1440],[3440,1440],[3840,2160],[5120,1440],[1920,900],[1440,900]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>location.hash='start');
    await expect(page.locator('#start')).toBeVisible();await page.evaluate(async()=>{for(let frame=0;frame<4;frame++)await new Promise(requestAnimationFrame);});
    const player=await page.locator('#player').boundingBox();
    expect(player.width,`${width}: Player nutzt die Fensterbreite`).toBeGreaterThan(width*.93);
    expect(player.x).toBeGreaterThanOrEqual(16);expect(player.x+player.width).toBeLessThanOrEqual(width-16);
    readings.push({width,height,player:player.width,playerHeight:player.height,heading:await page.locator('#hero-title').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),intro:await page.locator('.hero-copy > p').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),song:await page.locator('#track-title').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))});
    expect(await page.locator('#hero-title').evaluate(el=>{
      const text=el.firstChild,start=text.textContent.indexOf('Mischung');const range=document.createRange();range.setStart(text,start);range.setEnd(text,start+8);
      return new Set([...range.getClientRects()].map(rect=>Math.round(rect.y))).size;
    }),'Mischung bleibt ein vollständiges Wort').toBe(1);
    for(const [id,content]of [['start','.hero-stage'],['team','.team-selection'],['wunschbox','.wishbox-card'],['sendeplan','#schedule-editor-content'],['historie','.history-card'],['hoerercharts','.charts-content']]){
      await page.evaluate(id=>location.hash=id,id);await expect(page.locator(id==='start'?'#start':`#page-${id}`)).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width} × ${height}: ${id} ohne seitlichen Überlauf`).toBe(true);
      const area=await page.locator(content).boundingBox();expect(area.width).toBeGreaterThan(0);expect(area.x+area.width).toBeLessThanOrEqual(width+1);
      if(id==='team'){
        const card=await page.locator('.team-card').first().boundingBox();expect(card.width).toBeGreaterThanOrEqual(300);
        if(width>=2560)expect(card.width,'Karten wachsen mit ihrer verfügbaren Spalte').toBeGreaterThan(500);
        await page.locator('.team-card').first().click();const dialog=await page.locator('#team-profile-dialog').boundingBox();
        expect(dialog.x).toBeGreaterThanOrEqual(0);expect(dialog.y).toBeGreaterThanOrEqual(0);
        expect(dialog.x+dialog.width).toBeLessThanOrEqual(width);expect(dialog.y+dialog.height).toBeLessThanOrEqual(height);
        if(width>=2560)expect(dialog.width).toBeGreaterThan(800);
        await page.locator('#team-profile-close').click();
      }
      if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&['start','team'].includes(id)&&[2560,3440,3840].includes(width)){
        await page.screenshot({path:path.resolve(__dirname,`../../../../../../build/android-radio/web-screenshots/fluid-${id}-${width}x${height}.png`),animations:'disabled'});
      }
    }
    expect(await page.evaluate(()=>responsivePlayer===document.getElementById('player'))).toBe(true);
    expect(await page.evaluate(()=>responsiveAudio)).toEqual([]);
  }
  for(const dimension of ['heading','intro','playerHeight','song']){
    expect(readings.find(x=>x.width===3840)[dimension],`4K: ${dimension} wächst deutlich mit`).toBeGreaterThan(readings[0][dimension]*2);
    expect(readings.find(x=>x.width===1440&&x.height===1440)[dimension],`Mehr Höhe: ${dimension} wächst`).toBeGreaterThan(readings[0][dimension]);
    expect(readings.find(x=>x.width===1920&&x.height===900)[dimension],`Mehr Breite: ${dimension} wächst`).toBeGreaterThan(readings[0][dimension]);
  }
  expect(readings.at(-1)).toEqual(readings[0]);f.verify();
});
