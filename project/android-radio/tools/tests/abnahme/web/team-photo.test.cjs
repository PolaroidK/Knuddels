const {test,expect}=require('../../hilfen/browser.cjs');
const path=require('node:path');
const {editorFixture,login,openEditing}=require('../../hilfen/editor.fixture.cjs');

async function picture(page,width=400,height=800){
  return page.evaluate(({width,height})=>{
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const c=canvas.getContext('2d');c.fillStyle='#00aa00';c.fillRect(0,0,width,height);
    c.fillStyle='#ff0000';c.fillRect(0,0,width,40);c.fillStyle='#0000ff';c.fillRect(0,height-40,width,40);
    return canvas.toDataURL('image/png');
  },{width,height});
}
async function visibleWholeImage(image){
  await expect(image).toHaveCSS('object-fit','contain');await expect(image).toHaveCSS('object-position','50% 50%');
  await expect(image).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  expect(await image.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
}

test('Karte und geöffnetes Profil zeigen Hoch- und Querformate vollständig, auch in flachen Fenstern',async({page,context},info)=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');
  for(const [width,height]of [[400,800],[1000,400]]){
    f.team.profiles[0].photo=await picture(page,width,height);f.team.profileRevision++;f.team.contentRevision++;
    await page.evaluate(()=>window.dispatchEvent(new Event('radio:team-refresh')));const card=page.locator('.team-card').first();
    await visibleWholeImage(card.locator('img'));
    const bounds=await card.boundingBox(),imageBounds=await card.locator('img').boundingBox();
    expect(Math.abs(imageBounds.width/imageBounds.height-1)).toBeLessThan(.02);
    if(info.project.name==='desktop')expect(bounds.width).toBeLessThanOrEqual(321);
    if(process.env.CAPTURE_WEB_SCREENSHOTS==='true'&&width<height)await page.screenshot({path:path.resolve(__dirname,`../../../../../../build/android-radio/web-screenshots/team-photo-${info.project.name}-card.png`),animations:'disabled'});
    await card.click();await visibleWholeImage(page.locator('#team-profile-image'));
    await expect(page.locator('#team-profile-dialog')).toHaveCSS('background-color','rgb(20, 20, 20)');
    await expect(page.locator('#team-profile-image')).toHaveAttribute('src',f.team.profiles[0].photo);
    if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.resolve(__dirname,`../../../../../../build/android-radio/web-screenshots/team-photo-${info.project.name}-${width>height?'landscape':'portrait'}.png`),animations:'disabled'});
    await page.locator('#team-profile-close').click();
  }
  if(info.project.name==='desktop'){
    await page.setViewportSize({width:1440,height:650});await visibleWholeImage(page.locator('.team-card img').first());
    await page.locator('.team-card').first().click();await visibleWholeImage(page.locator('#team-profile-image'));
  }
  f.verify();
});

test('Bildausrichtung passt ganzes Foto ein, übernimmt Größe und Position erst bewusst und speichert dasselbe Bild',async({page,context})=>{
  test.skip(test.info().project.name!=='desktop','Bildpflege erfolgt am PC.');
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');f.team.profiles[0].photo=await picture(page);
  f.team.profileRevision++;f.team.contentRevision++;await page.evaluate(()=>window.dispatchEvent(new Event('radio:team-refresh')));await login(page);await openEditing(page);
  await page.getByRole('button',{name:'Mara: Profil bearbeiten',exact:true}).click();
  await visibleWholeImage(page.locator('#team-edit-photo-preview'));await page.locator('#team-photo-adjust summary').click();
  await expect(page.locator('#team-photo-apply')).toBeEnabled();
  const pixels=()=>page.locator('#team-photo-canvas').evaluate(el=>{
    const c=el.getContext('2d');return {top:[...c.getImageData(600,10,1,1).data],bottom:[...c.getImageData(600,790,1,1).data],side:[...c.getImageData(10,400,1,1).data]};
  });
  expect(await pixels()).toEqual({top:[255,0,0,255],bottom:[0,0,255,255],side:[20,20,20,255]});
  await page.locator('#team-photo-zoom').fill('200');await page.locator('#team-photo-x').fill('80');await page.locator('#team-photo-y').fill('-70');
  expect((await pixels()).top).toEqual([0,170,0,255]);expect((await pixels()).bottom).toEqual([0,170,0,255]);
  expect(await page.locator('#team-photo-canvas').evaluate(el=>[...el.getContext('2d').getImageData(250,100,1,1).data])).toEqual([20,20,20,255]);
  expect(f.writes).toEqual([]);await expect(page.locator('#team-edit-photo-preview')).toHaveAttribute('src',f.team.profiles[0].photo);
  await page.locator('#team-photo-fit').click();await expect(page.locator('#team-photo-zoom')).toHaveValue('100');await expect(page.locator('#team-photo-y')).toHaveValue('0');
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots/team-photo-desktop-alignment.png'),fullPage:true,animations:'disabled'});
  await page.locator('#team-photo-apply').click();await expect(page.locator('#team-photo-adjust')).not.toHaveAttribute('open');
  await expect(page.locator('#team-edit-feedback')).toContainText('Ausrichtung übernommen');expect(f.writes).toEqual([]);
  await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.');
  const saved=f.writes[0].payload.profile.photo;expect(saved).toMatch(/^data:image\/webp;base64,/);
  expect(await page.evaluate(async src=>{const image=new Image();image.src=src;await image.decode();return [image.naturalWidth,image.naturalHeight];},saved)).toEqual([1200,800]);
  await page.locator('#team-editor-close').click();await page.locator('#editor-preview').click();
  await expect(page.getByRole('button',{name:'Mara: Profil ansehen',exact:true}).locator('img')).toHaveAttribute('src',saved);
  await page.getByRole('button',{name:'Mara: Profil ansehen',exact:true}).click();await expect(page.locator('#team-profile-image')).toHaveAttribute('src',saved);
  f.verify();
});

test('Gespeichertes Foto wird mit CORS neu geladen und bleibt im Canvas bearbeitbar',async({page,context})=>{
  test.skip(test.info().project.name!=='desktop','Bildpflege erfolgt am PC.');
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');
  const data=await picture(page),remote='https://firebasestorage.googleapis.com/v0/b/radio-mischwerk.firebasestorage.app/o/team-profiles%2Fmara%2F11111111-1111-4111-8111-111111111111.webp?alt=media&token=22222222-2222-4222-8222-222222222222',requests=[];
  await context.route(remote,async route=>{requests.push(await route.request().allHeaders());return route.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'http://127.0.0.1:18765'},body:Buffer.from(data.split(',')[1],'base64')});});
  f.team.profiles[0].photo=remote;f.team.profileRevision++;f.team.contentRevision++;await page.evaluate(()=>window.dispatchEvent(new Event('radio:team-refresh')));
  await visibleWholeImage(page.locator('.team-card img').first());await login(page);await openEditing(page);
  await page.getByRole('button',{name:'Mara: Profil bearbeiten',exact:true}).click();await page.locator('#team-photo-adjust summary').click();
  await expect(page.locator('#team-photo-apply')).toBeEnabled();
  expect(await page.locator('#team-photo-canvas').evaluate(el=>el.toDataURL('image/webp').startsWith('data:image/webp'))).toBe(true);
  expect(requests.some(headers=>headers.origin==='http://127.0.0.1:18765')).toBe(true);expect(requests.length).toBeGreaterThan(1);
  await expect(page.locator('#team-photo-feedback')).toHaveText('');expect(f.writes).toEqual([]);f.verify();
});

test('Bildausrichtung verwirft verspätete Bildantworten nach Profilwechsel und erhält Fotos bei Ladefehlern',async({page,context})=>{
  test.skip(test.info().project.name!=='desktop','Bildpflege erfolgt am PC.');
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');
  const remote='https://firebasestorage.googleapis.com/v0/b/radio-mischwerk.firebasestorage.app/o/team-profiles%2Fmara%2F11111111-1111-4111-8111-111111111111.webp?alt=media&token=11111111-1111-4111-8111-111111111111';
  let release;const held=new Promise(resolve=>release=resolve);
  await context.route(remote,async route=>{await held;await route.abort();});
  f.team.profiles[0].photo=remote;f.team.profileRevision++;f.team.contentRevision++;await page.evaluate(()=>window.dispatchEvent(new Event('radio:team-refresh')));await login(page);await openEditing(page);
  await page.getByRole('button',{name:'Mara: Profil bearbeiten',exact:true}).click();await page.locator('#team-photo-adjust summary').click();
  await expect(page.locator('#team-photo-feedback')).toHaveText('Bild wird geladen …');
  await page.locator('#team-editor-close').click();await page.getByRole('button',{name:'Jonas: Profil bearbeiten',exact:true}).click();release();
  await expect(page.locator('#team-photo-adjust')).toBeHidden();await expect(page.locator('#team-photo-apply')).toBeDisabled();expect(f.writes).toEqual([]);
  await page.locator('#team-editor-close').click();await page.getByRole('button',{name:'Mara: Profil bearbeiten',exact:true}).click();await page.locator('#team-photo-adjust summary').click();
  await expect(page.locator('#team-photo-feedback')).toContainText('Dein Foto bleibt erhalten.');await expect(page.locator('#team-photo-apply')).toBeDisabled();
  expect(f.team.profiles[0].photo).toBe(remote);expect(f.writes).toEqual([]);f.verify();
});
