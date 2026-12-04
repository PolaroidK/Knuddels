const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { fixture } = require('../../../../test-support/relay-fixture.cjs');
const { empty, createPermissions } = require('../../../permissions');
const auth = { uid: 'delegated', token: { email_verified: true, role: 'admin' } };

test('Seitenentwurf kann nur mit zugehörigem Veröffentlichungsrecht freigegeben werden',async()=>{
  const f=fixture(), writer={uid:'writer',token:{email_verified:true}}, reviewer={uid:'reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/writer',{version:1,revision:1,enabled:true,permissions:{...empty(),pageStartDraft:true}});
  f.docs.set('accountPermissions/reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),pageStartEdit:true}});
  const content={schemaVersion:1,heading:'Neue Überschrift',intro:'Einleitung',welcomeHeading:'',welcomeContent:{version:1,blocks:[]}};
  const data={id:'draftPageTest123456',kind:'page',payload:{pageId:'start',expectedRevision:0,content}};
  await assert.rejects(f.handlers.savePageContent({auth:writer,data:{commandId:'draftPageTest123456',...data.payload}}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.submitEditorialDraft({auth:writer,data})).state,'pending');
  assert.equal(f.docs.has('editorialContent/start'),false);
  assert.equal((await f.handlers.listEditorialDrafts({auth:reviewer,data:{}})).items.length,1);
  await assert.rejects(f.handlers.listEditorialDrafts({auth:{uid:'outsider',token:{email_verified:true}},data:{}}),error=>error.code==='permission-denied');
  await assert.rejects(f.handlers.reviewEditorialDraft({auth:writer,data:{id:data.id,decision:'approve'}}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:data.id,decision:'approve'}})).state,'approved');
  assert.equal(f.docs.get('editorialContent/start').heading,'Neue Überschrift');
});
test('Sendeplanentwurf bleibt bis zur Freigabe unveröffentlicht',async()=>{
  const f=fixture(),writer={uid:'writer',token:{email_verified:true}},reviewer={uid:'reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/writer',{version:1,revision:1,enabled:true,permissions:{...empty(),scheduleDraft:true}});
  f.docs.set('accountPermissions/reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),scheduleEdit:true}});
  const command={commandId:'scheduleDraft123456',operation:'save',week:'2026-11-02',expectedRevision:0,
    entry:{date:'2026-11-07',kind:'live',timing:'fixed',start:'12:00',end:'14:00',nick:'TestDJ',topic:'Musik'}};
  await assert.rejects(f.handlers.submitScheduleChange({auth:writer,data:command}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.submitEditorialDraft({auth:writer,data:{id:command.commandId,kind:'schedule',payload:command}})).state,'pending');
  assert.equal(f.docs.has('publicSchedules/2026-11-02'),false);
  await assert.rejects(f.handlers.reviewEditorialDraft({auth:writer,data:{id:command.commandId,decision:'approve'}}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:command.commandId,decision:'approve'}})).state,'approved');
  assert.equal(f.docs.get('publicSchedules/2026-11-02').entries[0].moderator,'TestDJ');
});
test('Veraltete Sendeplanentwürfe überschreiben keine inzwischen gespeicherten Sendungen',async()=>{
  const f=fixture(),writer={uid:'writer',token:{email_verified:true}},reviewer={uid:'reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/writer',{version:1,revision:1,enabled:true,permissions:{...empty(),scheduleDraft:true}});
  f.docs.set('accountPermissions/reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),scheduleEdit:true}});
  const command={commandId:'scheduleStale123456',operation:'save',week:'2026-11-02',expectedRevision:0,
    entry:{date:'2026-11-07',kind:'live',timing:'fixed',start:'12:00',end:'14:00',nick:'TestDJ',topic:'Musik'}};
  await f.handlers.submitEditorialDraft({auth:writer,data:{id:command.commandId,kind:'schedule',payload:command}});
  f.docs.set('publicSchedules/2026-11-02',{source:'firebase',revision:1,entries:[]});
  await assert.rejects(f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:command.commandId,decision:'approve'}}),error=>error.code==='aborted');
  assert.equal(f.docs.get('editorialDrafts/'+command.commandId).state,'pending');
  assert.equal(f.docs.get('publicSchedules/2026-11-02').revision,1);
});
test('Ein zwischenzeitlich entzogenes Entwurfsrecht verhindert die Freigabe',async()=>{
  const f=fixture(),writer={uid:'writer',token:{email_verified:true}},reviewer={uid:'reviewer',token:{email_verified:true}};
  const row={version:1,revision:1,enabled:true,permissions:{...empty(),pageStartDraft:true}};
  f.docs.set('accountPermissions/writer',row);
  f.docs.set('accountPermissions/reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),pageStartEdit:true}});
  const content={schemaVersion:1,heading:'Entwurf',intro:'',welcomeHeading:'',welcomeContent:{version:1,blocks:[]}};
  const data={id:'revokedDraft123456',kind:'page',payload:{pageId:'start',expectedRevision:0,content}};
  await f.handlers.submitEditorialDraft({auth:writer,data});
  f.docs.set('accountPermissions/writer',{...row,revision:2,permissions:empty()});
  await assert.rejects(f.handlers.reviewEditorialDraft({auth:reviewer,data:{id:data.id,decision:'approve'}}),error=>error.code==='permission-denied');
  assert.equal(f.docs.get('editorialDrafts/'+data.id).state,'pending');assert.equal(f.docs.has('editorialContent/start'),false);
});
test('Freigabeliste bleibt auch bei mehr als 50 Einreichungen erreichbar und zeigt keine fremden Bereiche',async()=>{
  const f=fixture(),reviewer={uid:'reviewer',token:{email_verified:true}};
  f.docs.set('accountPermissions/reviewer',{version:1,revision:1,enabled:true,permissions:{...empty(),pageStartEdit:true}});
  const content={schemaVersion:1,heading:'Entwurf',intro:'',welcomeHeading:'',welcomeContent:{version:1,blocks:[]}};
  for(let i=0;i<55;i++)f.docs.set('editorialDrafts/draft_pagination_'+String(i).padStart(3,'0'),{uid:'other',kind:'page',state:'pending',payload:{pageId:'start',expectedRevision:0,content}});
  const first=await f.handlers.listEditorialDrafts({auth:reviewer,data:{}});
  const second=await f.handlers.listEditorialDrafts({auth:reviewer,data:{cursor:first.nextCursor}});
  assert.equal(first.items.length,50);assert.equal(second.items.length,5);assert.equal(second.nextCursor,null);
  await assert.rejects(f.handlers.listEditorialDrafts({auth:{uid:'outsider',token:{email_verified:true}},data:{}}),error=>error.code==='permission-denied');
});

test('Eigene Sendungen folgen der geschützten Kontozuordnung, fremde Einträge bleiben geschützt',async()=>{
  const f=fixture(),uid=auth.uid,normalizedNick='testdj',revision='link1';
  f.docs.set('accountPermissions/'+uid,{version:1,revision:1,enabled:true,permissions:{...empty(),scheduleOwnEdit:true}});
  f.docs.set('editorialBindings/'+uid,{profileId:'profile-one',revision:1,nick:'TestDJ',nickRevision:revision});
  f.docs.set('editorialProfileOwners/profile-one',{uid,revision:1});
  f.docs.set('djKnuddelsLinks/'+uid,{nick:'TestDJ',normalizedNick,revision});
  f.docs.set('djKnuddelsNickIndex/'+createHash('sha256').update(normalizedNick).digest('hex'),{uid,revision});
  const entry={date:'2026-11-07',kind:'live',timing:'fixed',start:'12:00',end:'14:00',nick:'TestDJ',topic:'Musik'};
  const base={operation:'save',week:'2026-11-02',expectedRevision:0};
  assert.equal((await f.handlers.getScheduleEditorAccess({auth})).ownNick,'TestDJ');
  await assert.rejects(f.handlers.submitScheduleChange({auth,data:{...base,commandId:'testForeignNick123',entry:{...entry,nick:'Fremd'}}}),error=>error.code==='permission-denied');
  assert.equal((await f.handlers.submitScheduleChange({auth,data:{...base,commandId:'testOwnSchedule123',entry}})).saved,true);
  f.docs.set('djKnuddelsLinks/'+uid,{nick:'Fremd',normalizedNick:'fremd',revision:'new'});
  await assert.rejects(f.handlers.submitScheduleChange({auth,data:{...base,commandId:'testRevokedNick123',entry}}),error=>error.code==='failed-precondition');
});
test('Eigene Sendungsentwürfe können nur für die fest zugeordnete Moderation eingereicht werden',async()=>{
  const f=fixture(),uid=auth.uid,normalizedNick='testdj',revision='link1';
  f.docs.set('accountPermissions/'+uid,{version:1,revision:1,enabled:true,permissions:{...empty(),scheduleOwnDraft:true}});
  f.docs.set('editorialBindings/'+uid,{profileId:'profile-one',revision:1,nick:'TestDJ',nickRevision:revision});
  f.docs.set('editorialProfileOwners/profile-one',{uid,revision:1});
  f.docs.set('djKnuddelsLinks/'+uid,{nick:'TestDJ',normalizedNick,revision});
  f.docs.set('djKnuddelsNickIndex/'+createHash('sha256').update(normalizedNick).digest('hex'),{uid,revision});
  const entry={date:'2026-11-07',kind:'live',timing:'fixed',start:'12:00',end:'14:00',nick:'Fremd',topic:'Musik'};
  const command={commandId:'draftOwnSchedule123',operation:'save',week:'2026-11-02',expectedRevision:0,entry};
  await assert.rejects(f.handlers.submitEditorialDraft({auth,data:{id:command.commandId,kind:'schedule',payload:command}}),error=>error.code==='permission-denied');
  command.entry.nick='TestDJ';
  assert.equal((await f.handlers.submitEditorialDraft({auth,data:{id:command.commandId,kind:'schedule',payload:command}})).state,'pending');
});

for (const capability of Object.keys(empty())) {
  test(`Einzelrecht ${capability} erteilt ausschließlich seine fachliche Freigabe`, async () => {
    const f = fixture();
    f.docs.set('accountPermissions/delegated', { version: 1, revision: 1, enabled: true, ownerProtected: false,
      permissions: { ...empty(), [capability]: true } });
    const schedule = await f.handlers.getScheduleEditorAccess({ auth });
    const editorial = await f.handlers.getModeratorEditorAccess({ auth });
    assert.equal(schedule.allowed, ['scheduleEdit','scheduleDraft'].includes(capability));
    assert.equal(editorial.canManageModerators, false);
    for (const [key, allowed] of Object.entries(editorial.capabilities)) assert.equal(allowed, key === capability);
    for (const [key, name, data] of [
      ['scheduleEdit','submitScheduleChange',{}], ['homepageEdit','savePageContent',{}],
      ['teamProfilesEdit','submitModeratorChange',{operation:'saveProfile'}],
    ]) {
      const expected = capability === 'scheduleOwnEdit' && key === 'scheduleEdit' || capability === 'teamOwnEdit' && key === 'teamProfilesEdit'
        ? 'failed-precondition' : key === capability ? 'invalid-argument' : 'permission-denied';
      await assert.rejects(f.handlers[name]({auth,data}), error => error.code === expected);
    }
    if (capability === 'chartsManage') assert.equal((await f.handlers.setSongRatingVisibility({auth,data:{visible:false}})).visible,false);
    else await assert.rejects(f.handlers.setSongRatingVisibility({auth,data:{visible:false}}),error=>error.code==='permission-denied');
    if (capability === 'designManage') {
      assert.equal((await f.handlers.setSeasonalAppearance({ auth, data: { appearance: 'christmas' } })).appearance, 'christmas');
      assert.equal(f.docs.get('appearanceSettings/current').appearance, 'christmas');
    } else {
      await assert.rejects(f.handlers.setSeasonalAppearance({ auth, data: { appearance: 'christmas' } }), error => error.code === 'permission-denied');
    }
    await assert.rejects(f.handlers.submitModeratorChange({auth,data:{operation:'add',nick:'Prüfmoderation'}}),error=>error.code==='permission-denied');
  });
}
test('Sämtliche Fachrechte zusammen vergeben weder Kontenverwaltung noch Bibliotheksleitung', async () => {
  const f=fixture();
  f.docs.set('accountPermissions/delegated',{version:1,revision:1,enabled:true,ownerProtected:false,
    permissions:{...Object.fromEntries(Object.keys(empty()).map(key=>[key,true])),musicManage:true,libraryAuthority:true}});
  const rights=createPermissions({db:{doc:location=>({get:async()=>({data:()=>f.docs.get(location)})})}});
  const value=await rights.get('delegated');
  assert.equal(value.musicManage,false);assert.equal(value.libraryAuthority,false);
  assert.equal(await rights.isManager('delegated'),false);
  await assert.rejects(f.handlers.submitModeratorChange({auth,data:{operation:'remove',nick:'Prüfmoderation'}}),error=>error.code==='permission-denied');
});
test('Ein Rechteentzug wirkt im laufenden Handler ohne Programmneustart',async()=>{
  const f=fixture();
  const row={version:1,revision:1,enabled:true,ownerProtected:false,permissions:{...empty(),scheduleEdit:true}};
  f.docs.set('accountPermissions/delegated',row);
  assert.equal((await f.handlers.getScheduleEditorAccess({auth})).allowed,true);
  f.docs.set('accountPermissions/delegated',{...row,revision:2,permissions:empty()});
  assert.equal((await f.handlers.getScheduleEditorAccess({auth})).allowed,false);
});

test('Einzelnes Seitenrecht erlaubt nur diese Seitentexte; homepageEdit allein ersetzt keine fehlenden Seitenrechte',async()=>{
  const f=fixture();
  f.docs.set('accountPermissions/delegated',{version:1,revision:1,enabled:true,ownerProtected:false,permissions:{...empty(),pageStartEdit:true}});
  const content={schemaVersion:1,heading:'Test',intro:'',welcomeHeading:'',welcomeContent:{version:1,blocks:[]}};
  assert.equal((await f.handlers.savePageContent({auth,data:{commandId:'pageCommand12345678',pageId:'start',expectedRevision:0,content}})).saved,true);
  await assert.rejects(f.handlers.savePageContent({auth,data:{commandId:'pageCommand12345679',pageId:'team',expectedRevision:0,content:{schemaVersion:1,heading:'Team',intro:''}}}),error=>error.code==='permission-denied');
  const legacy={homepageEdit:true};
  f.docs.set('accountPermissions/delegated',{version:1,revision:2,enabled:true,ownerProtected:false,permissions:legacy});
  await assert.rejects(f.handlers.savePageContent({auth,data:{commandId:'pageCommand12345680',pageId:'team',expectedRevision:0,content:{schemaVersion:1,heading:'Team',intro:''}}}),error=>error.code==='permission-denied');
  const access=await f.handlers.getModeratorEditorAccess({auth});
  for(const key of ['pageTeamEdit','designManage','chartsView'])assert.equal(access.capabilities[key],false,key);
});

test('Saisonmodus prüft Konto, Werte und aktuellen Rechteentzug', async () => {
  const f = fixture();
  const row = { version: 1, revision: 1, enabled: true, ownerProtected: false,
    permissions: { ...empty(), designManage: true } };
  f.docs.set('accountPermissions/delegated', row);
  for (const request of [
    { data: { appearance: 'christmas' } },
    { auth: { uid: 'delegated', token: { email_verified: false } }, data: { appearance: 'christmas' } },
  ]) await assert.rejects(f.handlers.setSeasonalAppearance(request), error => error.code === 'unauthenticated');
  for (const data of [{ appearance: 'halloween' }, { appearance: 'christmas', extra: true }, {}])
    await assert.rejects(f.handlers.setSeasonalAppearance({ auth, data }), error => error.code === 'invalid-argument');
  await f.handlers.setSeasonalAppearance({ auth, data: { appearance: 'christmas' } });
  assert.equal(f.docs.get('appearanceSettings/current').appearance, 'christmas');
  f.docs.set('accountPermissions/delegated', { ...row, revision: 2, permissions: empty() });
  await assert.rejects(f.handlers.setSeasonalAppearance({ auth, data: { appearance: 'standard' } }),
    error => error.code === 'permission-denied');
  assert.equal(f.docs.get('appearanceSettings/current').appearance, 'christmas');
});
