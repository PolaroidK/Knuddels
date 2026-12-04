const {test,expect}=require('../../hilfen/browser.cjs');
const {editorFixture,login,openEditing}=require('../../hilfen/editor.fixture.cjs');
const path=require('node:path');
const shots=path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots');
test.beforeEach(async({},info)=>{test.skip(info.project.name==='mobile'&&!info.title.startsWith('Auswertung hat')&&!info.title.startsWith('Handybrowser'), 'Redaktionelle Änderungen sind ausschließlich für PC-Browser vorgesehen.');});
test('Direkte Aktionen öffnen Team, Sendeplan und Texte getrennt ohne automatische Speicherung',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);
  await expect(page.locator('#team-edit-new')).toBeVisible();await expect(page.locator('#team-title')).not.toHaveAttribute('contenteditable');
  await page.locator('.team-card').first().click();await expect(page.locator('#local-team-editor')).toBeVisible();
  await expect(page.locator('#team-title')).not.toHaveAttribute('contenteditable');await page.locator('#team-editor-close').click();
  await page.locator('#editor-edit').click();await expect(page.locator('#team-title')).toHaveAttribute('contenteditable','plaintext-only');
  await page.evaluate(()=>location.hash='sendeplan');await expect(page.locator('#schedule-add')).toBeVisible();
  await expect(page.locator('#sendeplan-title')).not.toHaveAttribute('contenteditable');await page.locator('#schedule-add').click();
  await expect(page.locator('#schedule-edit-topic')).toBeVisible();await expect(page.locator('#sendeplan-title')).not.toHaveAttribute('contenteditable');
  expect(f.writes).toEqual([]);f.verify();
});
test('Bestätigter Login schließt das Panel; Konto begrüßt persönlich und Abmeldung entfernt die Redaktion',async({page,context},info)=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await expect(page.locator('.team-card')).toHaveCount(2);
  await login(page);await expect(page.locator('#editor-page-name')).toHaveText('Das Team');
  await expect(page.locator('#hero-title')).not.toHaveAttribute('contenteditable','plaintext-only');await expect(page.locator('#local-team-editor')).toBeHidden();
  await page.keyboard.press('Control+Backquote');await expect(page.locator('#drawer-title')).toHaveText('Willkommen, Alex!');
  await expect(page.locator('#editor-login-form')).toBeHidden();await expect(page.locator('#drawer-description')).toBeHidden();await expect(page.locator('#drawer-role-label')).toHaveText('Angemeldet: Freigegebene Aufgaben');
  await expect(page.locator('#editor-drawer #page-content-editor')).toHaveCount(0);await expect(page.locator('#editor-drawer #charts-visibility')).toHaveCount(0);
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.join(shots,`editor-${info.project.name}-account.png`),animations:'disabled'});
  await page.locator('#editor-signout').click();await expect(page.locator('#editor-login-form')).toBeVisible();await expect(page.locator('#editor-toolbar')).toBeHidden();
  await page.keyboard.press('Control+Backquote');await login(page,'YVES.KLEWER@example.invalid');await page.keyboard.press('Control+Backquote');
  await expect(page.locator('#drawer-title')).toHaveText('Willkommen, Yves!');await page.keyboard.press('Control+Backquote');
  await expect(page.locator('#editor-edit')).toBeHidden();await expect(page.locator('#team-edit-new')).toBeHidden();await expect(page.locator('#charts-admin')).toBeHidden();
  await page.evaluate(()=>location.hash='sendeplan');await openEditing(page);await expect(page.locator('#page-content-editor')).toBeHidden();await expect(page.locator('#sendeplan-title')).not.toHaveAttribute('contenteditable','plaintext-only');
  await page.locator('.schedule-entry-edit:not([hidden])').click();await expect(page.locator('#schedule-edit-topic')).toHaveValue('Musik am Mittag');
  await page.locator('#schedule-edit-topic').fill('Ein neuer Sendungstitel');await page.getByRole('button',{name:'Sendung speichern',exact:true}).click();
  await expect.poll(()=>f.writes.filter(x=>x.name==='submitScheduleChange').length).toBe(1);expect(f.writes.filter(x=>x.name==='savePageContent'||x.name==='submitModeratorChange')).toEqual([]);f.verify();
});
test('Seitentexte werden am Originalort bearbeitet; Navigation und Vorschau speichern nichts und Entwürfe bleiben je Seite erhalten',async({page,context},info)=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);
  await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Unser Team am Mikrofon.');await page.getByRole('textbox',{name:'Einleitung bearbeiten',exact:true}).fill('Ein offener Team-Entwurf.');
  await page.locator('#editor-preview').click();await expect(page.locator('#team-title')).toHaveText('Unser Team am Mikrofon.');await expect(page.locator('#team-title')).not.toHaveAttribute('contenteditable');expect(f.writes).toEqual([]);
  await page.evaluate(()=>location.hash='start');await expect(page.locator('#editor-page-name')).toHaveText('Start');await openEditing(page);await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Musik für deinen Tag.');
  await page.evaluate(()=>location.hash='team');await expect(page.locator('#editor-page-name')).toHaveText('Das Team');await expect(page.locator('#team-title')).toHaveText('Unser Team am Mikrofon.');expect(f.writes).toEqual([]);
  await openEditing(page);
  await page.locator('#content-save').click();await expect(page.locator('#page-content-message')).toHaveText('Texte gespeichert.');expect(f.pages.team.heading).toBe('Unser Team am Mikrofon.');expect(f.pages.start.heading).not.toBe('Musik für deinen Tag.');
  await page.evaluate(()=>location.hash='start');await expect(page.locator('#hero-title')).toHaveText('Musik für deinen Tag.');await page.locator('#content-discard').click();await expect(page.locator('#hero-title')).toHaveText('Die Mischung macht’s.');
  await openEditing(page);await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Ein sichtbarer Seitenentwurf.');
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.join(shots,`editor-${info.project.name}-page-draft.png`),fullPage:true,animations:'disabled'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);f.verify();
});
test('Teamkarte öffnet das passende Profil; Vorschau schreibt nicht und native Ernennung ist entfernt',async({page,context},info)=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await expect(page.locator('.team-card')).toHaveCount(2);await login(page);await openEditing(page);
  await page.getByRole('button',{name:'Mara: Profil bearbeiten',exact:true}).click();await expect(page.locator('#team-edit-name')).toHaveValue('Mara');await expect(page.locator('#team-members')).toBeHidden();
  await page.locator('#team-edit-name').fill('Mara am Mikrofon');await page.locator('#team-edit-preview').click();await expect(page.locator('#team-profile-name')).toHaveText('Mara am Mikrofon');expect(f.writes).toEqual([]);await page.locator('#team-profile-close').click();
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.join(shots,`editor-${info.project.name}-team.png`),fullPage:true,animations:'disabled'});
  await page.locator('#team-editor-close').click();await page.getByRole('button',{name:'Jonas: Profil bearbeiten',exact:true}).click();await page.locator('#team-editor-close').click();await page.getByRole('button',{name:'Mara: Profil bearbeiten',exact:true}).click();await expect(page.locator('#team-edit-name')).toHaveValue('Mara am Mikrofon');
  await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.');expect(f.team.profiles.find(x=>x.id==='mara').nick).toBe('Mara am Mikrofon');
  await page.locator('#team-editor-close').click();await expect(page.locator('#team-nick-toggle')).toHaveCount(0);await expect(page.locator('#moderator-add-form')).toHaveCount(0);expect(f.writes).toHaveLength(1);f.verify();
});
test('Hintergrundrevision und Speicherfehler lassen den offenen Seitenentwurf erhalten; Konflikt erfordert Verwerfen',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);
  await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Mein offener Entwurf.');f.pages.team={...f.pages.team,heading:'Parallel geändert.',revision:2};
  await page.evaluate(()=>window.inlineRevisionSignal({schemaVersion:1,pages:{team:2},team:1}));await expect(page.locator('#page-content-message')).toContainText('inzwischen geändert');await expect(page.locator('#team-title')).toHaveText('Mein offener Entwurf.');
  await page.locator('#content-save').click();await expect(page.locator('#page-content-message')).toContainText('inzwischen geändert');expect(f.writes).toEqual([]);
  await page.locator('#content-discard').click();await expect(page.locator('#team-title')).toHaveText('Parallel geändert.');await openEditing(page);await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Noch ein Entwurf.');f.failSave(true);await page.locator('#content-save').click();await expect(page.locator('#team-title')).toHaveText('Noch ein Entwurf.');await expect(page.locator('#page-content-message')).toContainText('unterbrochen');expect(f.writes).toEqual([]);f.verify();
});
test('Sendeplanvorschau zeigt den Entwurf ohne Speicherung; Navigation und Hintergrundabgleich erhalten die Felder',async({page,context},info)=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#sendeplan');await login(page,'yves.klewer@example.invalid');await openEditing(page);
  await page.locator('.schedule-entry-edit:not([hidden])').click();await page.locator('#schedule-edit-topic').fill('Musik bis zum Abend');
  await page.locator('#editor-preview').click();await expect(page.locator('#schedule-edit-form')).toBeHidden();await expect(page.locator('.schedule-topic')).toContainText(['MischWerk Radio Show','Musik bis zum Abend','MischWerk Radio Show']);expect(f.writes).toEqual([]);
  await openEditing(page);await expect(page.locator('#schedule-edit-topic')).toHaveValue('Musik bis zum Abend');await page.evaluate(()=>location.hash='historie');await page.evaluate(()=>location.hash='sendeplan');await expect(page.locator('#schedule-edit-topic')).toHaveValue('Musik bis zum Abend');
  await page.locator('#day-next').click();await expect(page.locator('#schedule-edit-form')).toBeHidden();await page.locator('#day-previous').click();await page.locator('.schedule-entry-edit:not([hidden])').click();await expect(page.locator('#schedule-edit-topic')).toHaveValue('Musik bis zum Abend');
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.join(shots,`editor-${info.project.name}-schedule.png`),fullPage:true,animations:'disabled'});
  const current=f.week(await page.evaluate(()=>radioScheduleEditorContext().week));current.revision++;current.entries[0].topic='Parallel bearbeitet';await page.evaluate(()=>radioRefreshSchedule());await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('inzwischen geändert');await expect(page.locator('#schedule-edit-topic')).toHaveValue('Musik bis zum Abend');
  await page.getByRole('button',{name:'Verwerfen',exact:true}).click();await expect(page.locator('#schedule-edit-topic')).toHaveValue('Parallel bearbeitet');expect(f.writes).toEqual([]);f.verify();
});
test('Speichern bleibt an der ursprünglichen Seite; eine späte Antwort nach Abmeldung öffnet keine Redaktion',async({page,context})=>{test.setTimeout(60000);
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Gespeichertes Team');
  const release=f.holdSave();await page.locator('#content-save').click();await page.evaluate(()=>location.hash='start');await openEditing(page);await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Mein Startentwurf');release();await expect.poll(()=>f.writes.length).toBe(1);await expect(page.locator('#hero-title')).toHaveText('Mein Startentwurf');await expect(page.locator('#editor-page-name')).toHaveText('Start');expect(f.pages.start.heading).not.toBe('Mein Startentwurf');
  await page.evaluate(()=>location.hash='team');await expect(page.locator('#team-title')).toHaveText('Gespeichertes Team');await openEditing(page);await page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true}).fill('Vor der Abmeldung gespeichert');const releaseLate=f.holdSave();await page.locator('#content-save').click();await page.keyboard.press('Control+Backquote');page.once('dialog',dialog=>dialog.accept());await page.locator('#editor-signout').click();releaseLate();await expect.poll(()=>f.writes.length).toBe(2);await expect(page.locator('#editor-toolbar')).toBeHidden();await expect(page.locator('#editor-login-form')).toBeVisible();await expect(page.locator('#team-title')).not.toHaveAttribute('contenteditable');f.verify();
});
test('Auswertung hat einen eigenen Hauptreiter nur für Admin; Bearbeitungsleiste wächst mit ihrem Inhalt',async({page,context},info)=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#auswertung');await expect(page.locator('#start')).toBeVisible();await expect(page.locator('#charts-admin-link')).toBeHidden();
  await login(page);await expect(page.locator('#page-auswertung')).toBeVisible();await expect(page.locator('#page-hoerercharts')).toBeHidden();await expect(page.locator('#charts-report-status')).toContainText('0 Stimmen');await expect(page.locator('#editor-toolbar')).toBeHidden();
  for(const width of info.project.name==='desktop'?[320,768,1024,1100,1280,1440]:[390]){await page.setViewportSize({width,height:900});await page.evaluate(()=>location.hash='start');if(await page.locator('#menu-toggle').isVisible())await page.locator('#menu-toggle').click();await page.locator('#charts-admin-link').click();await expect(page.locator('#page-auswertung')).toBeVisible();await expect(page.locator('#charts-admin-link')).toHaveAttribute('aria-current','page');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.setViewportSize({width:info.project.name==='desktop'?1440:390,height:900});
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.join(shots,`editor-${info.project.name}-report.png`),fullPage:true,animations:'disabled'});
  await page.evaluate(()=>location.hash='start');if(info.project.name==='desktop')await expect(page.locator('#editor-toolbar')).toBeVisible();else await expect(page.locator('#editor-toolbar')).toBeHidden();
  if(info.project.name==='desktop'){const width=await page.locator('#editor-toolbar').evaluate(el=>el.getBoundingClientRect().width);expect(width).toBeLessThan(450);}
  await page.evaluate(()=>location.hash='auswertung');await page.keyboard.press('Control+Backquote');await page.locator('#editor-signout').click();await expect(page.locator('#charts-admin-link')).toBeHidden();await expect(page.locator('#page-auswertung')).toBeHidden();await expect(page.locator('#charts-report-rows')).toBeEmpty();
  await page.keyboard.press('Control+Backquote');await login(page,'yves.klewer@example.invalid');await expect(page.locator('#charts-admin-link')).toBeHidden();await page.evaluate(()=>location.hash='auswertung');await expect(page.locator('#start')).toBeVisible();expect(f.writes).toEqual([]);f.verify();
});
test('Handybrowser bleibt auch nach bestätigtem Admin-Login ohne redaktionelle Schreibbedienung',async({page,context},info)=>{
  test.skip(info.project.name!=='mobile','Die mobile Lesebeschränkung wird mit einem echten Touch-Browserprofil geprüft.');
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await expect(page.locator('#editor-toolbar')).toBeHidden();await expect(page.locator('#team-profile-form')).toBeHidden();await expect(page.locator('[contenteditable="plaintext-only"]')).toHaveCount(0);
  await page.locator('.team-card').first().click();await expect(page.locator('#team-profile-name')).toHaveText('Mara');await page.locator('#team-profile-close').click();
  await page.evaluate(()=>{window.dispatchEvent(new CustomEvent('radio:schedule-editor-open',{detail:{id:'show-a'}}));document.getElementById('team-profile-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));document.getElementById('moderator-add-form')?.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));document.getElementById('page-content-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  await page.evaluate(()=>location.hash='auswertung');await expect(page.locator('#charts-report-status')).toContainText('0 Stimmen');await expect(page.locator('#charts-visibility')).toBeHidden();await expect(page.locator('#charts-visible')).toBeDisabled();await page.locator('#charts-visible').evaluate(el=>{el.checked=false;el.dispatchEvent(new Event('change',{bubbles:true}));});expect(f.writes).toEqual([]);f.verify();
});
