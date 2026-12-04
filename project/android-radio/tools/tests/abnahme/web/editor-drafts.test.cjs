const {test,expect}=require('../../hilfen/browser.cjs');
const path=require('node:path');
const {editorFixture,login,openEditing}=require('../../hilfen/editor.fixture.cjs');
test.beforeEach(async({},info)=>test.skip(info.project.name!=='desktop'&&!info.title.startsWith('Erster Seitenaufbau'),'Redaktionelle Änderungen erfolgen ausschließlich am PC.'));
const heading=page=>page.getByRole('textbox',{name:'Überschrift bearbeiten',exact:true});
const unsaved=page=>page.evaluate(()=>{const event=new Event('beforeunload',{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented;});
async function draft(page,label){await page.locator('#editor-draft-index summary').click();await page.locator('#editor-draft-index').getByRole('button',{name:label,exact:true}).click();}
async function teamEditor(page,name='Mara'){await page.getByRole('button',{name:`${name}: Profil bearbeiten`,exact:true}).click();}

test('Erfolgsmeldungen verschwinden und löschen keine neueren Entwurfs- oder Fehlermeldungen',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await page.clock.install();await openEditing(page);
  await heading(page).fill('Ein verworfener Entwurf');await page.locator('#content-discard').click();
  await expect(page.locator('#page-content-message')).toHaveText('Entwurf verworfen.');
  await page.clock.runFor(4001);await expect(page.locator('#page-content-message')).toBeEmpty();
  await page.evaluate(()=>location.hash='start');await page.evaluate(()=>location.hash='team');await expect(page.locator('#page-content-message')).toBeEmpty();
  await openEditing(page);await heading(page).fill('Gespeicherter Text');await page.locator('#content-save').click();
  await expect(page.locator('#page-content-message')).toHaveText('Texte gespeichert.');
  await openEditing(page);await heading(page).fill('Neuer offener Entwurf');await page.clock.runFor(4001);
  await expect(page.locator('#page-content-message')).toHaveText('Entwurf – noch nicht gespeichert.');
  f.failSave(true);await page.locator('#content-save').click();await expect(page.locator('#page-content-message')).toHaveText('Testverbindung unterbrochen.');
  await page.clock.runFor(4001);await expect(page.locator('#page-content-message')).toHaveText('Testverbindung unterbrochen.');f.verify();
});

test('Teambilder akzeptieren 20 MB und weisen größere Dateien ohne Bildverlust ab',async({page,context})=>{
  // Geprüft wird die 20-MB-Grenze, keine Geschwindigkeit; private GitHub-Runner sind deutlich langsamer.
  test.setTimeout(240000);const langsam={timeout:60000};
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);await teamEditor(page);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  const boundary=Buffer.concat([png,Buffer.alloc(20*1024*1024-png.length)]);
  // Im Browser vergleichen: toHaveAttribute würde die rund 27 MB große Adresse bei jeder Abfrage übertragen.
  const previewIsPng=()=>expect.poll(()=>page.locator('#team-edit-photo-preview').evaluate(image=>image.getAttribute('src').startsWith('data:image/png;base64,')),langsam).toBe(true);
  await page.locator('#team-edit-photo').setInputFiles({name:'grenze.png',mimeType:'image/png',buffer:boundary});
  await previewIsPng();
  await expect(page.locator('#team-edit-save')).toBeEnabled(langsam);await expect(page.locator('#team-edit-feedback')).toBeEmpty(langsam);
  await page.locator('#team-edit-photo').setInputFiles({name:'zu-groß.png',mimeType:'image/png',buffer:Buffer.concat([boundary,Buffer.alloc(1)])});
  await expect(page.locator('#team-edit-feedback')).toContainText('höchstens 20 MB',langsam);
  await previewIsPng();
  await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.',langsam);
  expect(Buffer.from(f.writes[0].payload.profile.photo.split(',')[1],'base64').equals(boundary)).toBe(true);f.verify();
});

test('Eigene Vorschau bleibt sauber und privat; Escape kehrt ohne Datenverlust zur Bearbeitung zurück',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');const visitor=await context.newPage();await visitor.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);
  const original=await visitor.locator('#team-title').innerText();await heading(page).fill('Unser persönlicher Seitenentwurf');await page.locator('#editor-preview').click();
  await expect(page.locator('#editor-toolbar')).toBeHidden();await expect(page.locator('.editor-inline')).toHaveCount(0);await expect(page.locator('[contenteditable="plaintext-only"]')).toHaveCount(0);await expect(page.locator('#team-profile-form')).toBeHidden();await expect(page.locator('#team-title')).toHaveText('Unser persönlicher Seitenentwurf');await expect(visitor.locator('#team-title')).toHaveText(original);expect(f.writes).toEqual([]);
  if(process.env.CAPTURE_WEB_SCREENSHOTS==='true')await page.screenshot({path:path.resolve(__dirname,'../../../../../../build/android-radio/web-screenshots/editor-desktop-clean-preview.png'),fullPage:true,animations:'disabled'});
  await page.keyboard.press('Escape');await expect(heading(page)).toHaveText('Unser persönlicher Seitenentwurf');await expect(page.locator('#editor-toolbar')).toBeVisible();expect(f.writes).toEqual([]);
  await page.locator('#content-save').click();await expect(page.locator('#page-content-message')).toHaveText('Texte gespeichert.');expect(f.writes).toHaveLength(1);await visitor.evaluate(()=>window.inlineRevisionSignal({schemaVersion:1,pages:{team:1},team:1}));await expect(visitor.locator('#team-title')).toHaveText('Unser persönlicher Seitenentwurf');expect(await unsaved(page)).toBe(false);f.verify();
});

test('Entwurfsübersicht erhält beide Teamprofile, offene Funktionsangaben und einen getrennten Seitenentwurf',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);await teamEditor(page);
  await page.locator('#team-edit-name').fill('Mara Entwurf');await page.locator('#team-edit-function').fill('Technik');await page.locator('#team-editor-close').click();await teamEditor(page,'Jonas');await page.locator('#team-edit-name').fill('Jonas Entwurf');await page.locator('#team-editor-close').click();
  await expect(page.locator('#editor-draft-index summary')).toHaveText('Entwürfe (2)');await draft(page,'Team · Mara Entwurf');await expect(page.locator('#team-edit-function')).toHaveValue('Technik');await expect(page.locator('#team-edit-name')).toHaveValue('Mara Entwurf');
  await page.evaluate(()=>location.hash='start');await openEditing(page);await heading(page).fill('Mein Startentwurf');await draft(page,'Team · Jonas Entwurf');await expect(page.locator('#team-edit-name')).toHaveValue('Jonas Entwurf');await expect(page.locator('#editor-draft-index summary')).toHaveText('Entwürfe (3)');
  await page.locator('#editor-preview').click();await expect(page.locator('.team-card-name')).toHaveText(['Mara Entwurf','Jonas Entwurf']);await expect(page.locator('#editor-toolbar')).toBeHidden();await page.getByRole('button',{name:'Mara Entwurf: Profil ansehen',exact:true}).click();await expect(page.locator('#team-profile-name')).toHaveText('Mara Entwurf');
  f.team.profileRevision++;f.team.contentRevision++;f.team.profiles[0].nick='Parallel geändert';await page.evaluate(()=>window.dispatchEvent(new Event('radio:team-refresh')));await expect(page.locator('#team-profile-name')).toHaveText('Mara Entwurf');await page.locator('#team-profile-close').click();await page.keyboard.press('Escape');await expect(page.locator('#team-edit-name')).toHaveValue('Jonas Entwurf');expect(f.writes).toEqual([]);expect(await unsaved(page)).toBe(true);f.verify();
});

test('Profilkonflikt und fehlgeschlagenes Verwerfen erhalten den Entwurf; verlorene Speicherantwort wird idempotent wiederholt',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);await teamEditor(page);await page.locator('#team-edit-about').fill('Mein offener Profiltext');
  const other=await context.newPage();await other.goto('/preview/?firebase=live#team');await login(other);await openEditing(other);await teamEditor(other);await other.locator('#team-edit-name').fill('Mara aus der zweiten Ansicht');await other.locator('#team-edit-save').click();await expect(other.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.');
  await page.evaluate(()=>window.dispatchEvent(new Event('radio:team-refresh')));await expect(page.locator('#team-edit-draft-state')).toContainText('inzwischen geändert');await expect(page.locator('#team-edit-about')).toHaveText('Mein offener Profiltext');await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-feedback')).toContainText('inzwischen geändert');expect(f.writes).toHaveLength(1);
  f.fail('getPublicTeam',true);await page.locator('#team-edit-cancel').click();await expect(page.locator('#team-edit-feedback')).toContainText('Entwurf bleibt erhalten');await expect(page.locator('#team-edit-about')).toHaveText('Mein offener Profiltext');f.fail('getPublicTeam',false);await page.locator('#team-edit-cancel').click();await expect(page.locator('#team-edit-name')).toHaveValue('Mara aus der zweiten Ansicht');expect(f.writes).toHaveLength(1);
  await page.locator('#team-edit-music').fill('Eine neue Musikauswahl');f.loseNext('submitModeratorChange');await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-feedback')).toContainText('nicht bestätigt');expect(await unsaved(page)).toBe(true);const command=f.requests.filter(x=>x.name==='submitModeratorChange').at(-1).payload.commandId;
  await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.');expect(f.requests.filter(x=>x.name==='submitModeratorChange').at(-1).payload.commandId).toBe(command);expect(f.writes).toHaveLength(2);expect(await unsaved(page)).toBe(false);f.verify();
});

test('Neuladen und Abmelden warnen nur vor tatsächlichem Entwurfsverlust; Abbrechen erhält den Inhalt',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);expect(await unsaved(page)).toBe(false);await heading(page).fill('Dieser Text darf nicht verschwinden');expect(await unsaved(page)).toBe(true);
  const dialogPromise=page.waitForEvent('dialog');const reload=page.reload({timeout:5000}).catch(()=>{});const dialog=await dialogPromise;expect(dialog.type()).toBe('beforeunload');await dialog.dismiss();await reload;await expect(heading(page)).toHaveText('Dieser Text darf nicht verschwinden');
  await page.keyboard.press('Control+Backquote');const confirm=page.waitForEvent('dialog');const click=page.locator('#editor-signout').click();const question=await confirm;expect(question.type()).toBe('confirm');await question.dismiss();await click;await expect(page.locator('#drawer-account')).toBeVisible();await page.keyboard.press('Control+Backquote');await expect(heading(page)).toHaveText('Dieser Text darf nicht verschwinden');
  await page.locator('#content-discard').click();await expect(page.locator('#page-content-message')).toHaveText('Entwurf verworfen.');expect(await unsaved(page)).toBe(false);expect(f.writes).toEqual([]);f.verify();
});

test('Sendungswechsel erhalten alle Entwürfe; auch eine extern entfernte Sendung bleibt über die Übersicht erreichbar',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#sendeplan');await login(page,'yves.klewer@example.invalid');const key=await page.evaluate(()=>radioScheduleEditorContext().week),current=f.week(key);current.entries.push({...current.entries[0],id:'show-b',start:'16:00',end:'18:00',topic:'Abendprogramm'});await page.evaluate(()=>radioRefreshSchedule());await openEditing(page);
  await page.locator('[data-entry-id="show-a"] .schedule-entry-edit').click();await page.locator('#schedule-edit-topic').fill('Mein Mittagsentwurf');await page.getByRole('button',{name:'Zurück zum Plan',exact:true}).click();await page.locator('[data-entry-id="show-b"] .schedule-entry-edit').click();await page.locator('#schedule-edit-topic').fill('Mein Abendentwurf');await page.locator('#day-next').click();await page.locator('#schedule-add').click();await page.locator('#schedule-edit-topic').fill('Ein neuer Tagesentwurf');
  await draft(page,`Sendeplan · ${current.entries[0].date} · Mein Mittagsentwurf`);await expect(page.locator('#schedule-edit-topic')).toHaveValue('Mein Mittagsentwurf');await page.locator('#editor-preview').click();await expect(page.locator('.schedule-topic')).toContainText(['Mein Mittagsentwurf','Mein Abendentwurf']);await expect(page.locator('#editor-toolbar')).toBeHidden();await page.keyboard.press('Escape');
  current.entries=current.entries.filter(entry=>entry.id!=='show-b');current.revision++;await page.evaluate(()=>radioRefreshSchedule());await draft(page,`Sendeplan · ${current.entries[0].date} · Mein Abendentwurf`);await expect(page.locator('#schedule-edit-topic')).toHaveValue('Mein Abendentwurf');await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('inzwischen geändert');
  f.fail('getPublicSchedule',true);await page.getByRole('button',{name:'Verwerfen',exact:true}).click();await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('Entwurf bleibt erhalten');f.fail('getPublicSchedule',false);await page.getByRole('button',{name:'Verwerfen',exact:true}).click();await expect(page.locator('#schedule-edit-form')).toBeHidden();expect(f.writes).toEqual([]);await expect(page.locator('#editor-draft-index summary')).toHaveText('Entwürfe (2)');f.verify();
});

test('Laufende Sendungs- und Profilspeicherungen sperren widersprüchliche Aktionen; unklare Antworten melden keinen Erfolg',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#team');await login(page);await openEditing(page);await teamEditor(page);await page.locator('#team-edit-name').fill('Mara bestätigt');const release=f.holdNext('submitModeratorChange');await page.locator('#team-edit-save').click();await expect(page.locator('#team-edit-save')).toBeDisabled();await expect(page.locator('#team-edit-new')).toBeDisabled();await expect(page.locator('#editor-preview')).toBeDisabled();await page.locator('#team-profile-form').evaluate(form=>form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})));expect(f.requests.filter(x=>x.name==='submitModeratorChange')).toHaveLength(1);release();await expect(page.locator('#team-edit-feedback')).toHaveText('Profil gespeichert.');
  await page.evaluate(()=>location.hash='sendeplan');await openEditing(page);await page.locator('.schedule-entry-edit:not([hidden])').click();await page.locator('#schedule-edit-topic').fill('Neue bestätigte Sendung');f.respondOnce('submitScheduleChange',{state:'unknown'});await page.getByRole('button',{name:'Sendung speichern',exact:true}).click();await expect(page.locator('#schedule-edit-form [role=status]')).not.toContainText('Sendeplan gespeichert.');await expect(page.locator('#schedule-edit-topic')).toHaveValue('Neue bestätigte Sendung');expect(f.writes.filter(x=>x.name==='submitScheduleChange')).toHaveLength(0);
  const releaseSchedule=f.holdNext('submitScheduleChange');await page.getByRole('button',{name:'Sendung speichern',exact:true}).click();await expect(page.locator('#schedule-add')).toBeDisabled();await expect(page.getByRole('button',{name:'Zurück zum Plan',exact:true})).toBeDisabled();await page.locator('#schedule-edit-form form').evaluate(form=>form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})));releaseSchedule();await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('Sendeplan gespeichert.');expect(f.writes.filter(x=>x.name==='submitScheduleChange')).toHaveLength(1);expect(await unsaved(page)).toBe(false);f.verify();
});
for(const live of [true,false])test(`Mitglied entfernen erhält den offenen Entwurf des nächsten Profils (${live?'Firebase':'Demo'})`,async({page,context})=>{test.setTimeout(60000);
  const f=await editorFixture(context);await page.goto(live?'/preview/?firebase=live#team':'/preview/#team');
  if(live)await login(page);else{await expect(page.locator('body')).not.toHaveAttribute('inert');await page.keyboard.press('Control+Backquote');await page.locator('[data-preview-role="admin"]').click();}await openEditing(page);const first=live?'Mara':'Mitglied 1',second=live?'Jonas':'Mitglied 2';
  await teamEditor(page,second);await page.locator('#team-edit-name').fill('Mein erhaltenes Profil');await page.locator('#team-edit-function').fill('Technik noch offen');await page.locator('#team-editor-close').click();await teamEditor(page,first);await page.locator('#team-edit-remove').click();await page.locator('#team-edit-confirm-remove').click();await expect(page.locator('#team-edit-name')).toHaveValue('Mein erhaltenes Profil');await expect(page.locator('#team-edit-function')).toHaveValue('Technik noch offen');await expect(page.locator('#editor-draft-index summary')).toHaveText('Entwürfe (1)');expect(await unsaved(page)).toBe(true);f.verify();
});
test('Verlorene Speicherantwort wiederholt denselben Beleg ohne doppelte Sendung',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#sendeplan');await login(page,'yves.klewer@example.invalid');await openEditing(page);await page.locator('.schedule-entry-edit:not([hidden])').click();await page.locator('#schedule-edit-topic').fill('Nur einmal übernommen');f.loseNext('submitScheduleChange');await page.getByRole('button',{name:'Sendung speichern',exact:true}).click();await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('nicht erreichbar');expect(f.writes).toHaveLength(1);const first=f.requests.filter(x=>x.name==='submitScheduleChange').at(-1).payload;
  await page.evaluate(()=>radioRefreshSchedule());await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('inzwischen geändert');await expect(page.locator('#schedule-edit-topic')).toHaveValue('Nur einmal übernommen');await page.getByRole('button',{name:'Sendung speichern',exact:true}).click();await expect(page.locator('#schedule-edit-form [role=status]')).toContainText('Sendeplan gespeichert.');expect(f.requests.filter(x=>x.name==='submitScheduleChange').at(-1).payload).toEqual(first);expect(f.writes).toHaveLength(1);expect(await unsaved(page)).toBe(false);
  const visitor=await context.newPage();await visitor.goto('/preview/?firebase=live#sendeplan');await expect(visitor.locator('.schedule-topic')).toContainText(['Nur einmal übernommen']);f.verify();
});
test('Hauptreiter werden beim Sichtbarkeitsabruf und beim Vorschauwechsel nicht neu aufgebaut oder seitlich verschoben',async({page,context})=>{
  const f=await editorFixture(context,{visibilitySnapshot:false}),release=f.holdNext('getSongRatingSettings');await page.addInitScript(()=>localStorage.setItem('radio-mischwerk.chart-visibility.v1.firebase',JSON.stringify({version:1,visible:true})));await page.goto('/preview/?firebase=live#team');await page.evaluate(()=>document.fonts.ready);
  const positions=()=>page.locator('.nav [data-page-link]').evaluateAll(links=>links.filter(link=>link.dataset.pageLink!=='hoerercharts'&&link.id!=='charts-admin-link').map(link=>({page:link.dataset.pageLink,x:link.getBoundingClientRect().x,width:link.getBoundingClientRect().width})));
  await page.evaluate(()=>window.initialNavigation=[...document.querySelectorAll('.nav [data-page-link]')]);const before=await positions();release();await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeVisible();expect(await positions()).toEqual(before);
  await login(page);await openEditing(page);const editorPositions=await positions();await page.locator('#editor-preview').click();expect(await positions()).toEqual(editorPositions);await page.keyboard.press('Escape');expect(await positions()).toEqual(editorPositions);expect(await page.evaluate(()=>initialNavigation.every((node,index)=>document.querySelectorAll('.nav [data-page-link]')[index]===node))).toBe(true);expect(f.writes).toEqual([]);f.verify();
});

test('Sendung mit leerem Thema wird ohne Formularpflicht und ohne Knuddels-Statusabruf gelöscht',async({page,context})=>{
  const f=await editorFixture(context);await page.goto('/preview/?firebase=live#sendeplan');await login(page,'yves.klewer@example.invalid');
  const week=await page.evaluate(()=>radioScheduleEditorContext().week);f.week(week).entries[0].topic='';await page.evaluate(()=>radioRefreshSchedule());
  await openEditing(page);await page.locator('.schedule-entry-edit:not([hidden])').click();await expect(page.locator('#schedule-edit-topic')).toHaveValue('');
  await page.getByRole('button',{name:'Sendung entfernen',exact:true}).click();await expect(page.locator('#schedule-edit-form [role=status]')).toHaveText('Sendeplan gespeichert.');
  expect(f.writes.filter(entry=>entry.name==='submitScheduleChange')).toHaveLength(1);expect(f.writes[0].payload.operation).toBe('delete');expect(f.week(week).entries).toEqual([]);
  expect(f.requests.filter(entry=>entry.name==='getScheduleChangeStatus')).toHaveLength(0);expect(await unsaved(page)).toBe(false);f.verify();
});
test('Erster Seitenaufbau enthält die bestätigte Chartfreigabe; Sperren und Freigaben werden ohne Poll-Wartezeit übernommen',async({page,context})=>{
  const referenceTime = Date.now();
  await page.clock.install({ time: referenceTime - 60_000 });
  await page.clock.pauseAt(referenceTime);
  const f=await editorFixture(context,{visibilitySnapshot:false}),release=f.holdNext('getSongRatingSettings');await page.goto('/preview/?firebase=live');await expect(page.locator('html')).toHaveAttribute('data-navigation-ready','false');await expect(page.locator('body')).toHaveCSS('opacity','0');await expect(page.locator('body')).toHaveAttribute('inert','');release();await expect(page.locator('html')).toHaveAttribute('data-navigation-ready','true');await expect(page.locator('body')).not.toHaveAttribute('inert');if(await page.locator('#menu-toggle').isVisible())await page.locator('#menu-toggle').click();await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeVisible();
  await page.evaluate(()=>location.hash='hoerercharts');await expect(page.locator('#page-hoerercharts')).toBeVisible();f.visibility(false);await page.evaluate(()=>window.inlineVisibilitySignal(false));await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeHidden();await expect(page.locator('#start')).toBeVisible();await page.reload();await expect(page.locator('html')).toHaveAttribute('data-navigation-ready','true');await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeHidden();
  if(await page.locator('#menu-toggle').isVisible())await page.locator('#menu-toggle').click();f.visibility(true);await page.evaluate(()=>window.inlineVisibilitySignal(true));await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeVisible();await page.evaluate(()=>window.inlineVisibilitySignal(false,{fromCache:true}));await expect(page.locator('.nav [data-page-link="hoerercharts"]')).toBeVisible();expect(f.writes).toEqual([]);f.verify();
});
