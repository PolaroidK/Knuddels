const {test,expect}=require('../../hilfen/browser.cjs');
const {editorFixture,login,openEditing,PAGE_EDIT}=require('../../hilfen/editor.fixture.cjs');

test('Reines Entwurfsrecht reicht Seitentexte ein, ohne sie zu veröffentlichen',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Schreiboberfläche ist für PC-Browser vorgesehen.');
  const fixture=await editorFixture(context,{capabilities:{pageStartDraft:true}});
  await page.goto('/preview/?firebase=live');await login(page);await openEditing(page);
  await page.locator('#hero-title').fill('Einreichung für die Startseite');
  await page.locator('#content-save').click();
  await expect(page.locator('#page-content-message')).toContainText('Zur Freigabe eingereicht');
  expect(fixture.requests.some(row=>row.name==='submitEditorialDraft')).toBe(true);
  expect(fixture.requests.some(row=>row.name==='savePageContent')).toBe(false);
  await page.locator('#editor-submissions').click();
  await expect(page.locator('.editorial-review-dialog')).toContainText('Einreichung für die Startseite');
  await expect(page.locator('.editorial-review-dialog button', {hasText:'Freigeben'})).toHaveCount(0);
  await page.locator('.editorial-review-dialog button',{hasText:'Schließen'}).click();
  fixture.permissions({pageStartEdit:true});await page.evaluate(()=>window.inlinePermissionSignal(2));
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-page-start-edit','true');
  await page.locator('#editor-submissions').click();
  await page.locator('.editorial-review-dialog button',{hasText:'Freigeben'}).click();
  await expect(page.locator('.editorial-review-dialog')).toContainText('Keine offenen Entwürfe');
  expect(fixture.requests.some(row=>row.name==='reviewEditorialDraft'&&row.payload.decision==='approve')).toBe(true);
  fixture.verify();
});
test('Teamprofilentwurf wird eingereicht und verändert kein öffentliches Profil',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Schreiboberfläche ist für PC-Browser vorgesehen.');
  const fixture=await editorFixture(context,{capabilities:{teamOwnDraft:true},ownProfileId:'mara'});
  await page.goto('/preview/?firebase=live');await login(page);
  await page.locator('.nav [data-page-link="team"]').click();await page.locator('[data-member-id="mara"]').click();
  await page.locator('#team-edit-name').fill('Mara Entwurf');await page.locator('#team-edit-save').click();
  await expect(page.locator('#team-edit-feedback')).toContainText('Zur Freigabe eingereicht');
  expect(fixture.requests.some(row=>row.name==='submitEditorialDraft'&&row.payload.kind==='team')).toBe(true);
  expect(fixture.writes).toEqual([]);fixture.verify();
});
test('Sendeplanentwurf wird eingereicht und verändert den öffentlichen Plan nicht',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Schreiboberfläche ist für PC-Browser vorgesehen.');
  const fixture=await editorFixture(context,{capabilities:{scheduleDraft:true}});
  await page.goto('/preview/?firebase=live#sendeplan');await login(page);await openEditing(page);
  await page.locator('.schedule-entry-edit:not([hidden])').click();
  await page.locator('#schedule-edit-topic').fill('Sendung zur Freigabe');
  await page.getByRole('button',{name:'Zur Freigabe einreichen'}).click();
  await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('Zur Freigabe eingereicht');
  expect(fixture.requests.some(row=>row.name==='submitEditorialDraft'&&row.payload.kind==='schedule')).toBe(true);
  expect(fixture.writes).toEqual([]);fixture.verify();
});

test('Eigene Teamfreigabe öffnet nur das fest zugeordnete Profil zur Bearbeitung',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Schreiboberfläche ist für PC-Browser vorgesehen.');
  const fixture=await editorFixture(context,{capabilities:{teamOwnEdit:true},ownProfileId:'mara'});
  await page.goto('/preview/?firebase=live');await login(page);
  await page.locator('.nav [data-page-link="team"]').click();
  await expect(page.locator('#team-edit-new')).toBeHidden();
  await page.locator('[data-member-id="jonas"]').click();
  await expect(page.locator('#team-profile-dialog')).toBeVisible();
  await page.locator('#team-profile-close').click();
  await page.locator('[data-member-id="mara"]').click();
  await expect(page.locator('#local-team-editor')).toBeVisible();
  await expect(page.locator('#team-edit-remove')).toBeHidden();
  fixture.verify();
});

test('Ein einzelnes Seitenrecht erlaubt nur die ausgewählte Seite',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Die Schreiboberfläche ist für PC-Browser vorgesehen.');
  const fixture=await editorFixture(context,{capabilities:{pageStartEdit:true}});
  await page.goto('/preview/?firebase=live');await login(page);
  await expect(page.locator('#editor-edit')).toBeVisible();
  await page.locator('.nav [data-page-link="team"]').click();
  await expect(page.locator('#editor-edit')).toBeHidden();
  await expect(page.locator('#team-edit-new')).toBeHidden();
  fixture.verify();
});

test('Ein Ausfall der Sendeplanprüfung sperrt nicht die unabhängig bestätigte Homepagefreigabe',async({page,context})=>{
  const fixture=await editorFixture(context,{capabilities:{homepageEdit:true,...PAGE_EDIT}});
  fixture.fail('getScheduleEditorAccess',true);
  await page.goto('/preview/?firebase=live');await login(page);
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-homepage-edit','true');
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-schedule-edit','false');
  fixture.verify();
});

test('Ein Ausfall der Homepageprüfung sperrt nicht die unabhängig bestätigte Sendeplanfreigabe',async({page,context})=>{
  const fixture=await editorFixture(context,{capabilities:{scheduleEdit:true}});
  fixture.fail('getModeratorEditorAccess',true);
  await page.goto('/preview/?firebase=live');await login(page);
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-homepage-edit','false');
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-schedule-edit','true');
  fixture.verify();
});

for(const capability of ['homepageEdit','designManage','teamProfilesEdit','chartsView','chartsManage','scheduleEdit']){
  test(`Einzelfreigabe ${capability} zeigt keine fremden Verwaltungsbereiche`,async({page,context})=>{
    // Die volle Homepagefreigabe enthält serverseitig ausdrücklich alle sechs Seitenrechte.
    const fixture=await editorFixture(context,{capabilities:{[capability]:true,...(capability==='homepageEdit'?PAGE_EDIT:{})}});
    await page.goto('/preview/?firebase=live');await login(page);
    for(const key of ['homepageEdit','designManage','teamProfilesEdit','chartsView','chartsManage','scheduleEdit'])
      await expect(page.locator('body')).toHaveAttribute('data-editor-can-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),String(key===capability));
    await expect(page.locator('body')).toHaveAttribute('data-editor-can-manage-moderators','false');
    await expect(page.locator('#charts-admin-link')).toHaveJSProperty('hidden',!['chartsView','chartsManage'].includes(capability));
    if (['chartsView','chartsManage'].includes(capability)) {
      if (await page.locator('#menu-toggle').isVisible()) await page.locator('#menu-toggle').click();
      await page.locator('#charts-admin-link').click();
      await expect(page.locator('#charts-report-content')).toHaveJSProperty('hidden',capability!=='chartsView');
      await expect(page.locator('#charts-visibility')).toHaveJSProperty('hidden',capability!=='chartsManage' || test.info().project.name==='mobile');
    }
    const canDesign = capability === 'designManage';
    await expect(page.locator('#designs-link')).toHaveJSProperty('hidden', !canDesign);
    await page.evaluate(() => { location.hash = 'designs'; });
    if (canDesign) {
      await expect(page.locator('#page-designs')).toBeVisible();
      await expect(page.locator('#seasonal-appearance')).toBeEnabled();
    } else {
      await expect(page.locator('#page-designs')).toBeHidden();
      await expect(page.locator('#seasonal-appearance')).toBeDisabled();
    }
    await page.evaluate(() => { location.hash = 'start'; });
    if(test.info().project.name==='desktop'){
      if(capability==='homepageEdit'){
        await test.step('Homepage öffnen',async()=>{await openEditing(page);await expect(page.locator('#page-content-editor')).toBeVisible();});
        await page.locator('.nav [data-page-link="team"]').click();
        await openEditing(page);await expect(page.locator('#team-edit-new')).toBeHidden();await expect(page.locator('#team-nick-toggle')).toBeHidden();
      }else if(capability==='teamProfilesEdit'){
        await expect(page.locator('#editor-toolbar')).toBeHidden();
        await page.locator('.nav [data-page-link="team"]').click();
        await expect(page.locator('#team-edit-new')).toBeVisible();await expect(page.locator('#editor-edit')).toBeHidden();await page.locator('.team-card').first().click();await expect(page.locator('#local-team-editor')).toBeVisible();await expect(page.locator('#page-content-editor')).toBeHidden();
        await expect(page.locator('#team-nick-toggle')).toBeHidden();
      }else if(capability==='scheduleEdit'){
        await page.locator('.nav [data-page-link="sendeplan"]').click();
        await expect(page.locator('#schedule-add')).toBeVisible();await expect(page.locator('#editor-edit')).toBeHidden();await openEditing(page);await expect(page.locator('#page-content-editor')).toBeHidden();
      }else await expect(page.locator('#editor-toolbar')).toBeHidden();
    }
    fixture.verify();
  });
}

test('Geänderte Freigabe wechselt den Bereich ohne neue Anmeldung',async({page,context},info)=>{
  test.skip(info.project.name==='mobile','Schreiboberfläche für PC-Browser.');
  const fixture=await editorFixture(context,{capabilities:{homepageEdit:true,...PAGE_EDIT,designManage:true}});
  await page.goto('/preview/?firebase=live');await login(page);await openEditing(page);
  await expect(page.locator('#hero-title')).toHaveAttribute('contenteditable','plaintext-only');
  await page.locator('#designs-link').click();
  await expect(page.locator('#page-designs')).toBeVisible();
  fixture.permissions({chartsManage:true});
  await page.evaluate(()=>window.inlinePermissionSignal(2));
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-homepage-edit','false');
  await expect(page.locator('body')).toHaveAttribute('data-editor-can-charts-manage','true');
  await expect(page.locator('#hero-title')).not.toHaveAttribute('contenteditable');
  await expect(page.locator('#editor-toolbar')).toBeHidden();
  await expect(page.locator('#charts-admin-link')).toHaveJSProperty('hidden',false);
  await expect(page.locator('#designs-link')).toBeHidden();
  await expect(page.locator('#page-designs')).toBeHidden();
  await expect(page.locator('#start')).toBeVisible();
  fixture.permissions({});await page.evaluate(()=>window.inlinePermissionSignal(3));
  await expect(page.locator('#charts-admin-link')).toHaveJSProperty('hidden',true);
  await expect(page.locator('body')).not.toHaveAttribute('data-editor-role');
  expect(fixture.writes).toEqual([]);fixture.verify();
});
