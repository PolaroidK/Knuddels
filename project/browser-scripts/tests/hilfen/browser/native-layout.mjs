import assert from 'node:assert/strict';
import { join } from 'node:path';
import { distributionPath } from '../../../tools/build.mjs';

export async function checkNativeLayout({ fixture, passed, output, jqueryui }) {
  // Datensparsame Farbauszüge der nativen style0.css/red_color_overwrite.css.
  // Auch wichtige Regeln und Zellfarben müssen neben dem eigenen Theme bestehen.
  const native = `#native-column{width:180px} #content{width:1000px;margin:auto} #footer{text-align:right}
    body{background:#d9abef;color:black} #main{width:600px;margin:auto}
    form{display:inline} h3,h4{color:black;text-align:left;font-size:12px}
    td,tr{background:#ddd} td.Q{background:#eee} th{background:#f0c1ff}
    a{color:rgb(171,3,15)!important;background:none!important;padding-left:inherit!important}
    th,th.O,th.P{color:white!important;background-color:rgb(187,19,31)!important}
    #navi{margin:30px auto 0;padding:4px 0;background:rgb(204,178,180)!important;border:1px solid #ab030f!important}
    #header{background-color:rgb(204,178,180)!important} body{background-image:url(native-bg.gif)!important}
    .userReported{color:#900}.userReporting{color:#060}`;
  const shell = content => '<!doctype html><html lang="de"><head><meta charset="utf-8"><style id="native-style">' + native + '</style>'
    + '<style id="foreign-style">.foreign-marker{color:rgb(12,34,56)}</style></head><body><div id="main"><div id="header"><h1>Knuddels.de - Meldesystem - Meldung 4242</h1></div>'
    + '<div id="navi"><a href="ac_start.pl">Meine Meldungen</a> | <a href="ac_request.pl">Meldung beantragen</a> | <a href="ac_judgestatistic.pl">Statistik</a> | <a href="ac_overview.pl">Übersicht</a> | <a href="ac_search.pl">Suche</a> | <a class="activeNavi" href="ac_overview.pl?settings=1">Einstellungen</a></div><div>Du bist eingeloggt als: <b>PrüfAdmin</b></div><div id="content">' + content
    + '</div></div><div id="footer">Künstliche Prüfung</div></body></html>';
  // Die externe Headergrafik wird im isolierten Test durch eine dunkle Fläche
  // vertreten; ihre unveränderte Produktadresse wird gesondert geprüft.
  const create = (content, theme = 'Dark', path = 'ac_viewcase.pl?id=4242', settings = {}) => fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/' + path, shell(content), {
    initialStorage: { 'admincall.settings.reportStyle': theme, ...settings }
  });
  const nativeStyles = page => page.locator('#native-style, #foreign-style').allTextContents();
  const expected = [native, '.foreign-marker{color:rgb(12,34,56)}'];
  const colors = async (page, theme) => {
    await page.evaluate(() => {
      document.querySelector('#navi a:last-child').classList.add('activeNavi');
      if (document.querySelector('#palette')) return;
      const sample = document.createElement('section'); sample.id = 'palette';
      sample.innerHTML = '<p id="normal-text">Lesbarer Text</p><table><tr><th class="O">Kopf</th><th class="P">Kopf</th></tr><tr><td class="Q">Text</td><td>Text</td></tr><tr><td>Text</td><td>Text</td></tr></table>'
        + '<select id="palette-judgement" name="judgement" size="4"><option>Keine Bewertung</option><option>Berechtigt</option><option>Unberechtigt</option><option>Meldemissbrauch</option></select>'
        + '<span class="userReported" style="color:#fe2e2e">Gemeldeter</span><span class="userReporting" style="color:#01df01">Melder</span><span style="color:#0080ff" id="status-color">Familymitglied</span>'
        + '<span class="log"><span style="color:rgb(1,2,3)" id="kcode">KCode</span></span><span class="foreign-marker">Fremdstil</span>';
      document.querySelector('#content').append(sample);
    });
    await page.mouse.move(0, 0);
    const actual = await page.evaluate(() => {
      const style = selector => { const e = document.querySelector(selector); if (!e) throw new Error('Fehlender synthetischer Farbbeleg: ' + selector); const s = getComputedStyle(e); return { color: s.color, background: s.backgroundColor, image: s.backgroundImage, filter: s.filter }; };
      return Object.fromEntries(['body','#main','#normal-text','#navi','#navi a','#navi .activeNavi','#palette th','#palette th:nth-child(2)',
        '#palette tr:nth-child(2)','#palette tr:nth-child(3)','#palette td.Q','#palette .userReported','#palette .userReporting','#status-color','#kcode','.foreign-marker','#palette-judgement'].map(s=>[s,style(s)]));
    });
    const dark = theme === 'Dark', foreground = dark ? 'rgb(242, 242, 242)' : 'rgb(0, 0, 0)', background = dark ? 'rgb(28, 28, 28)' : 'rgb(255, 255, 255)';
    assert.equal(actual.body.color, foreground); assert.equal(actual.body.background, background); assert.equal(actual.body.image, 'none');
    assert.equal(actual['#main'].background, background); assert.equal(actual['#normal-text'].color, foreground);
    assert.equal(actual['#navi'].background, 'rgba(0, 0, 0, 0)'); assert.equal(actual['#navi'].image, 'none');
    assert.equal(actual['#navi a'].color, 'rgb(255, 255, 255)'); assert.equal(actual['#navi .activeNavi'].color, 'rgb(175, 142, 232)');
    assert.equal(actual['#palette th'].background, 'rgba(175, 142, 232, 0.5)'); assert.equal(actual['#palette th'].color, foreground);
    assert.equal(actual['#palette th:nth-child(2)'].background, dark ? 'rgb(82, 65, 110)' : 'rgba(175, 142, 232, 0.6)');
    assert.equal(actual['#palette tr:nth-child(2)'].background, background);
    assert.equal(actual['#palette tr:nth-child(3)'].background, dark ? 'rgb(0, 0, 0)' : 'rgb(238, 238, 238)');
    assert.equal(actual['#palette td.Q'].background, 'rgba(0, 0, 0, 0)'); assert.equal(actual['#palette td.Q'].color, foreground);
    assert.equal(actual['#palette-judgement'].color, foreground); assert.equal(actual['#palette-judgement'].background, background);
    assert.equal(actual['#palette-judgement'].filter, 'none', 'Keine zweite Umkehrung des nativen Farbschemas.');
    assert.equal(actual['#palette .userReported'].color, 'rgb(254, 46, 46)');
    assert.equal(actual['#palette .userReporting'].color, 'rgb(1, 223, 1)');
    assert.equal(actual['#status-color'].color, 'rgb(0, 128, 255)'); assert.equal(actual['#kcode'].color, 'rgb(1, 2, 3)');
    assert.equal(actual['.foreign-marker'].color, 'rgb(12, 34, 56)');
    await page.locator('#navi a').first().hover();
    assert.equal(await page.locator('#navi a').first().evaluate(e=>getComputedStyle(e).color), 'rgb(175, 142, 232)');
  };
  const centered = async (page, width) => {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: r.x, width: r.width }; };
      return { header: rect('#header'), content: rect('#content'), footer: rect('#footer'), viewport: innerWidth,
        navigationBottom: document.querySelector('#navi').getBoundingClientRect().bottom,
        headerBottom: document.querySelector('#header').getBoundingClientRect().bottom,
        column: document.querySelector('#native-column')?.getBoundingClientRect().width };
    });
    assert.equal(layout.header.x, 0);
    assert.equal(layout.header.width, width, 'Der Headerhintergrund bleibt fensterbreit.');
    assert(layout.navigationBottom <= layout.headerBottom, 'Die Navigation bleibt im Header.');
    for (const part of [layout.content, layout.footer]) {
      assert(Math.abs(part.x - (width - part.width) / 2) < 1, 'Inhalt und Footer bleiben mittig.');
      assert(part.width <= 1000 && part.width <= width);
    }
    if (layout.column) assert.equal(layout.column, 180, 'Native innere Spalten erhalten ihre eigene Breite.');
  };
  for (const theme of ['Light', 'Dark']) {
    const reminderCalendar = await fixture('extended_admincall.js', 'https://fixture.knuddels.de/ac/ac_viewcase.pl?id=4242',
      shell('<h3>Gemeldet: <span style="color:#900">PrüfNickÄ</span></h3><h3>Typ: Allgemein</h3>'
        + '<form onsubmit="event.preventDefault();window.__nativeSubmit=true"><div id="judgementInputsDiv"></div><textarea id="comment" name="comment"></textarea></form>'),
      { initialStorage: { 'admincall.settings.reportStyle': theme }, now: '2026-11-22T12:00:00+01:00' });
    const calendarPage = reminderCalendar.page, calendar = calendarPage.locator('#ui-datepicker-div');
    // Das Kalenderdatum bleibt fest; jQuery-Animationen brauchen jedoch eine
    // fortlaufende Uhr statt des sonst bewusst eingefrorenen Date.now().
    await calendarPage.evaluate(()=>{
      const epoch=Date.now(), start=performance.now();
      Date.now=()=>epoch+performance.now()-start;
    });
    for (const width of [1280, 390]) {
      await calendarPage.setViewportSize({width,height:900});
      await calendarPage.locator('#setReminder').click();
      await calendar.waitFor({state:'visible'});
      await calendarPage.waitForFunction(()=>getComputedStyle(document.querySelector('#ui-datepicker-div')).opacity==='1');
      assert.equal((await calendar.locator('.ui-datepicker-title').innerText()).replace(/\u00a0/g,' '),'November 2026');
      assert.deepEqual(await calendar.locator('th').allTextContents(),['Mo','Di','Mi','Do','Fr','Sa','So']);
      const grid = await calendar.evaluate(element=>({
        width:element.getBoundingClientRect().width,left:element.getBoundingClientRect().left,right:element.getBoundingClientRect().right,
        headers:[...element.querySelectorAll('th')].map(cell=>({width:cell.getBoundingClientRect().width,background:getComputedStyle(cell).backgroundColor})),
        cells:[...element.querySelectorAll('tbody tr:first-child td')].map(cell=>cell.getBoundingClientRect().width),
        disabled:[...element.querySelectorAll('td.ui-state-disabled span')].map(cell=>({background:getComputedStyle(cell).backgroundColor,opacity:getComputedStyle(cell.parentElement).opacity})),
        selected:[...element.querySelectorAll('a.ui-state-active')].map(cell=>({background:getComputedStyle(cell).backgroundColor,color:getComputedStyle(cell).color})),
        page:document.documentElement.scrollWidth,viewport:innerWidth
      }));
      assert(grid.width<=336 && grid.left>=0 && grid.right<=width+1);
      assert(Math.max(...grid.cells)-Math.min(...grid.cells)<1,'Alle sieben Datumsspalten sind gleich breit.');
      assert(Math.max(...grid.headers.map(cell=>cell.width))-Math.min(...grid.headers.map(cell=>cell.width))<1);
      assert(grid.headers.every(cell=>cell.background==='rgba(0, 0, 0, 0)'),'Native rote Tabellenköpfe färben den Kalender nicht ein.');
      assert(grid.disabled.length>0 && grid.disabled.every(cell=>cell.background==='rgba(0, 0, 0, 0)' && cell.opacity==='1'),'Gesperrte Tage erscheinen ohne graue Flächen.');
      assert(grid.selected.length===1 && grid.selected[0].background==='rgb(130, 92, 187)' && grid.selected[0].color==='rgb(255, 255, 255)');
      assert(grid.page<=grid.viewport,'Der Kalender verursacht keinen horizontalen Seitenscroll.');
      assert.equal(await calendar.locator('td.ui-state-disabled a').count(),0,'Gesperrte Tage bleiben nicht auswählbar.');
      assert.deepEqual(await nativeStyles(calendarPage),expected);
      await calendar.screenshot({path:join(output,'wiedervorlage-kalender-'+theme.toLowerCase()+'-'+width+'.png')});
      await calendarPage.locator('#setReminder').press('Escape');
      await calendar.waitFor({state:'hidden'});
      assert(!(await calendar.isVisible()));
    }
    await calendarPage.locator('#setReminder').click();
    await calendar.locator('.ui-datepicker-next').click();
    assert.equal((await calendar.locator('.ui-datepicker-title').innerText()).replace(/\u00a0/g,' '),'Dezember 2026');
    await calendar.locator('.ui-datepicker-prev').click();
    assert.equal((await calendar.locator('.ui-datepicker-title').innerText()).replace(/\u00a0/g,' '),'November 2026');
    await calendarPage.locator('#setReminder').focus();
    await calendarPage.locator('#setReminder').press('Control+ArrowRight');
    assert.equal(await calendar.locator('.ui-datepicker-days-cell-over a').innerText(),'24');
    await calendarPage.locator('#setReminder').press('Enter');
    await calendarPage.locator('#acPrompt .acPromptInput').fill('Künstliche Kalenderprüfung');
    await calendarPage.locator('#acPrompt .acPromptConfirm').click();
    const saved = await calendarPage.evaluate(()=>JSON.parse(GM_getValue('admincall.settings.reminderReportData')));
    assert.equal(saved.length,1); assert.equal(saved[0].note,'Künstliche Kalenderprüfung');
    assert.equal(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(saved[0].remindDate)),'2026-11-24');
    assert(!(await calendarPage.evaluate(()=>window.__nativeSubmit)),'Kalenderwahl sendet kein natives Formular.');
    const settings = await create('', theme, 'ac_overview.pl?settings=1');
    await colors(settings.page, theme);
    assert.deepEqual(await nativeStyles(settings.page), expected);
    await settings.page.locator('label[for="tab-1"]').click();
    for (const value of ['Dark', 'Light', 'Dark']) {
      await settings.page.locator('#styleSelect').selectOption(value);
      await colors(settings.page, value);
      assert.deepEqual(await nativeStyles(settings.page), expected);
      assert.equal(await settings.page.locator('#polaroid-admincall-style').count(), 1);
    }
    await settings.inject();
    await colors(settings.page, 'Dark');
    assert.deepEqual(await nativeStyles(settings.page), expected);
    assert.equal(await settings.page.locator('#polaroid-admincall-style').count(), 1);
    const profileCard = (role, label) => '<div class="memberWrapper"><h3 style="margin-top:0"><div style="width:140px;float:left">' + label
      + ':</div><div style="width:460px;float:left"><span class="' + role + '">PrüfNick</span></div></h3>'
      + '<div style="clear:both"></div><div class="info-label" style="width:140px;float:left"><b>Info:</b></div><div class="info-value" style="width:460px;float:left">40 Jahre, Stammi</div><div style="clear:both"></div></div>';
    const profiles = await create('<div class="memberWrapper reportInfo"><h3><div style="width:140px;float:left">Typ:</div><div style="width:460px;float:left">Aussage melden</div></h3><div style="clear:both"></div><b>Wann:</b> 17.11.2026</div>' + profileCard('userReporting', 'Meldende(r)') + profileCard('userReported', 'Gemeldete(r)')
      + '<form><label>Deine Bewertung: <select name="judgement" size="4"><option>Keine Bewertung</option><option>Berechtigt</option><option>Unberechtigt</option><option>Meldemissbrauch</option></select></label></form>', theme);
    for (const width of [1920, 1280, 390]) {
      await centered(profiles.page, width);
      const rows = await profiles.page.locator('h3:has(.userReported),h3:has(.userReporting)').evaluateAll(elements => elements.map(e => ({
        align:getComputedStyle(e).textAlign, columns:[...e.children].map(c=>getComputedStyle(c).textAlign),
        nickX:e.querySelector('.userReported,.userReporting').getBoundingClientRect().x,
        infoX:e.parentElement.querySelector('.info-value').getBoundingClientRect().x
      })));
      assert.equal(rows.length, 2);
      for (const row of rows) {
        assert.equal(row.align,'left'); assert.deepEqual(row.columns,['left','left']);
        if (width>=1280) {
          assert(Math.abs(row.nickX-row.infoX)<1, 'Nick und Profildaten beginnen an derselben Spalte.');
          const typeX=await profiles.page.locator('.reportInfo h3 > div').nth(1).evaluate(e=>e.getBoundingClientRect().x);
          assert(Math.abs(row.infoX-typeX)<1, 'Typ, Rollen und Profildaten beginnen an derselben Wertespalte.');
        }
      }
      const typography = await profiles.page.locator('.memberWrapper h3, .memberWrapper h3 > div, .memberWrapper h3 .userReported, .memberWrapper h3 .userReporting, .nickTools a').evaluateAll(elements => elements.map(e => ({ size: getComputedStyle(e).fontSize, align: getComputedStyle(e).textAlign })));
      assert(typography.length >= 13);
      assert(typography.every(item => item.size === '14px' && item.align === 'left'), 'Fallübersicht, Rollen, Nicks und beide Schnelllinks sind linksbündig und gleich groß.');
      const control = await profiles.page.locator('select[name="judgement"]').evaluate(e=>({filter:getComputedStyle(e).filter, background:getComputedStyle(e).backgroundColor, color:getComputedStyle(e).color}));
      assert.deepEqual(control,{filter:'none', background:theme==='Dark'?'rgb(28, 28, 28)':'rgb(255, 255, 255)',color:theme==='Dark'?'rgb(242, 242, 242)':'rgb(0, 0, 0)'});
    }
    await profiles.page.setViewportSize({width:1280,height:900});
    await profiles.page.locator('select[name="judgement"]').selectOption({label:'Berechtigt'});
    await profiles.page.locator('.reportInfo h3').click();
    assert.equal(await profiles.page.locator('select[name="judgement"]').inputValue(),'Berechtigt');
    const selected = await profiles.page.locator('select[name="judgement"] option:checked').evaluate(option => ({
      background:getComputedStyle(option).backgroundColor, color:getComputedStyle(option).color,
      focused:document.activeElement === option.parentElement
    }));
    assert.deepEqual(selected,{background:'rgb(147, 113, 207)',color:'rgb(255, 255, 255)',focused:false});
    await profiles.page.screenshot({path:join(output,'native-profile-columns-'+theme.toLowerCase()+'.png'),fullPage:true});
    const caseRow = (label, value, id) => '<div style="width:140px; float:left;"><b>' + label + ':</b></div><div id="' + id
      + '" style="width:460px; float:left; padding-left:10px">' + value + '</div><div style="clear:both"></div>';
    const infoContent = '<div class="memberWrapper reportInfo" id="alignedInfo"><h3><div style="width:140px;float:left">Typ:</div>'
      + '<div style="width:460px;float:left" id="typeValue">Extremistische Aussage melden</div></h3><div style="clear:both"></div>'
      + caseRow('Welcher Inhalt wurde gemeldet', 'Öffentliche Nachrichten melden', 'contentValue')
      + caseRow('Meldende(r)', 'PrüfMelder', 'reporterValue') + caseRow('Gemeldete(r)', 'PrüfNickÄ', 'reportedValue')
      + caseRow('Bewertet als', 'Berechtigt', 'judgedValue') + caseRow('Wann', '22.11.2026, 12:00', 'dateValue') + '</div>'
      + '<div class="memberWrapper" id="alignedLog"><h3><div style="width:600px;float:left">Gemeldete Inhalte</div>'
      + '<div style="float:right;width:300px"><a id="expandNative" href="#" onclick="borderize(this); return false;">Bereich voll anzeigen</a></div></h3>'
      + '<div class="log" id="log0"><div class="content-type-section"><p><b>PrüfNickÄ:</b> Künstlicher Prüftext</p><p><b>James:</b> Künstliche Systemnachricht</p></div></div></div>'
      + '<script>window.borderize=()=>{window.__expansions=(window.__expansions||0)+1;};</script>';
    for (const translation of ['nein', 'ja']) {
      const aligned = await create(infoContent, theme, 'ac_viewcase.pl?id=4242', { 'admincall.settings.enableDeeplTranslation': translation });
      await aligned.page.waitForSelector('.filter-toolbar');
      for (const width of [1920, 1280, 390]) {
        await aligned.page.setViewportSize({width,height:1000});
        const measured = await aligned.page.evaluate(() => {
          const rect = selector => { const r=document.querySelector(selector).getBoundingClientRect(); return {x:r.x,right:r.right,width:r.width,y:r.y}; };
          return {info:rect('#alignedInfo'),panel:rect('#alignedLog'),heading:rect('.reported-content-heading'),
            values:['#typeValue','#contentValue','#reporterValue','#reportedValue','#judgedValue','#dateValue'].map(rect),
            controls:[...document.querySelectorAll('.filter-controls,.filter-option,.filter-expand,.markNav')].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right};}),
            page:document.documentElement.scrollWidth,viewport:innerWidth};
        });
        assert(Math.abs(measured.info.x-measured.panel.x)<1, 'Beide Rahmen haben dieselbe linke Kante.');
        assert(measured.values.every(value=>Math.abs(value.x-measured.values[0].x)<1), 'Alle Fallwerte beginnen an derselben Spalte.');
        assert(Math.abs(measured.heading.x+measured.heading.width/2-(measured.panel.x+measured.panel.width/2))<1, 'Gemeldete Inhalte steht mittig über dem gesamten Rahmen.');
        assert(measured.controls.every(r=>r.x>=measured.panel.x && r.right<=measured.panel.right), 'Filter und Navigation bleiben im Rahmen: '+JSON.stringify(measured));
        assert(measured.page<=measured.viewport, 'Kein horizontaler Seitenüberlauf.');
        assert.deepEqual(await nativeStyles(aligned.page), expected);
        if(width===1280 && translation==='nein') await aligned.page.screenshot({path:join(output,'native-fall-und-log-'+theme.toLowerCase()+'-breit.png'),fullPage:true});
      }
      await aligned.page.locator('.highlightLog').fill('Prüftext');
      await aligned.page.waitForSelector('.highlighted-text');
      await aligned.page.locator('.dataFilterJames').check();
      assert(!(await aligned.page.locator('#log0 p').filter({hasText:'James:'}).isVisible()));
      await aligned.page.locator('.dataFilterJames').uncheck();
      assert(await aligned.page.locator('#log0 p').filter({hasText:'James:'}).isVisible());
      const beforeExpansion = await aligned.page.evaluate(()=>window.__expansions||0);
      await aligned.page.locator('#expandNative').click();
      assert.equal(await aligned.page.evaluate(()=>window.__expansions),beforeExpansion+1,'Der native Aufklapplink behält seinen Handler.');
      await aligned.page.screenshot({path:join(output,'native-fall-und-log-'+theme.toLowerCase()+'-'+translation+'.png'),fullPage:true});
    }
    const searchRow = (label, id, relation) => '<div style="width:170px;float:left">' + label + '</div>'
      + '<div style="width:210px;float:left"><input name="' + id + '" id="' + id + '" value="Prüfwert" style="width:210px;font-size:11px;font-family:Verdana"></div>'
      + '<div style="width:220px;float:left;text-align:right">als <select name="' + relation + '" id="' + relation + '" style="width:165px;font-size:11px;font-family:Verdana"><option value="3">Gemeldete(r)</option></select></div><div style="clear:both;height:6px"></div>';
    const searchForm = await create('<div class="memberWrapper form"><h3>Erneute Suchanfrage</h3><form id="searchform" action="ac_search.pl" style="width:600px;margin:auto">'
      + '<input type="hidden" name="mode" value="search">' + searchRow('Beteiligt. Nickname(s):','involvednick','involvementtype')
      + searchRow('E-Mail-Adresse:','involvedemail','emailtype') + searchRow('In Channel(s):','channels','channeltype')
      + '<div style="width:170px;float:left">Typ:</div><div style="width:430px;float:left"><select id="types" name="types" multiple size="5" style="width:430px;font-size:11px;font-family:Verdana"><option value="77" selected>Extremistische Aussage melden</option><option>Profilbilder melden</option></select><br>Strg oder Shift hilft bei der Auswahl.</div><div style="clear:both;height:6px"></div>'
      + '<div style="width:170px;float:left">Status und Bewertung:</div><div style="width:210px;float:left"><select id="state" name="state"><option value="2">Geschlossene und offene Meldungen</option></select></div><div style="width:220px;float:left;text-align:right">als <select id="judgement" name="judgement" disabled><option>egal</option></select></div><div style="clear:both;height:6px"></div>'
      + '<div style="width:100%;text-align:center"><input type="submit" value="Suchen" style="width:100px;height:25px;font-size:11px;margin-left:-30px"></div></form></div>', theme, 'ac_search.pl');
    for (const width of [1920, 1280, 390]) {
      await centered(searchForm.page, width);
      const position = await searchForm.page.locator('#searchform').evaluate(e => {
        const a=e.getBoundingClientRect(), b=e.parentElement.getBoundingClientRect();
        return { center:a.x+a.width/2, parentCenter:b.x+b.width/2, width:a.width, display:getComputedStyle(e).display };
      });
      assert(Math.abs(position.center-position.parentCenter)<1); assert.equal(position.display,'flow-root');
      if (width>=1280) assert.equal(position.width,900); else assert(position.width<=width-24);
      const fields = await searchForm.page.locator('#searchform input:not([type="hidden"]), #searchform select').evaluateAll(elements=>elements.map(e=>({
        font:getComputedStyle(e).fontSize, width:e.getBoundingClientRect().width, height:e.getBoundingClientRect().height,
        x:e.getBoundingClientRect().x, right:e.getBoundingClientRect().right, id:e.id
      })));
      for (const field of fields) { assert.equal(field.font,'14px'); assert(field.height>=30); assert(field.x>=0&&field.right<=width); }
      if (width>=1280) {
        assert(fields.find(e=>e.id==='involvedemail').width>=340);
        assert(fields.find(e=>e.id==='types').width>=700);
      }
      assert(fields.find(e=>e.id==='types').height>=150);
      assert.equal(await searchForm.page.locator('h3').evaluate(e=>getComputedStyle(e).textAlign), 'center');
      await searchForm.page.mouse.move(0, 0);
      assert.equal(await searchForm.page.locator('h3').evaluate(e=>getComputedStyle(e).color), 'rgb(175, 142, 232)', 'Die Überschrift ist bereits ohne Hover violett.');
      await searchForm.page.locator('.memberWrapper').hover();
      assert.equal(await searchForm.page.locator('h3').evaluate(e=>getComputedStyle(e).color), 'rgb(175, 142, 232)');
    }
    await searchForm.page.locator('#involvednick').focus(); await searchForm.page.keyboard.press('Tab');
    assert.equal(await searchForm.page.evaluate(()=>document.activeElement.id),'involvementtype');
    const valuesBefore = await searchForm.page.locator('#searchform').evaluate(e=>[...new FormData(e)]);
    await searchForm.inject();
    assert.deepEqual(await searchForm.page.locator('#searchform').evaluate(e=>[...new FormData(e)]),valuesBefore);
    assert(await searchForm.page.locator('#judgement').isDisabled());
    await searchForm.page.setViewportSize({width:1280,height:900});
    await searchForm.page.screenshot({ path: join(output, 'native-search-form-' + theme.toLowerCase() + '.png'), fullPage: true });
    for (const state of ['<p>Keine Meldung vorhanden.</p>', '<h3>Abgeschlossene Meldung</h3><div id="native-column">Native Spalte</div>']) {
      const view = await create(state, theme);
      await colors(view.page, theme);
      for (const width of [1920, 1280, 390]) await centered(view.page, width);
    }
    const actions = ['Bewertung / Typänderung vornehmen', 'Meldung zusammenführen', 'Meldung weiterleiten', 'Meldung zurückgeben'];
    const edit = await create('<h3>Meldung bearbeiten</h3><div id="showInputsLink">' + actions.map((label, index) => '<a href="#native-' + index + '" onclick="window.__nativeClicks=(window.__nativeClicks||0)+1;return false">' + label + '</a>').join('<br>')
      + '</div><a id="ordinary" href="#normal">Normaler Link</a><div id="native-column">Native Spalte</div><div id="native-form"></div>', theme);
    const page = edit.page;
    await colors(page, theme);
    for (const width of [1920, 1280, 390]) {
      await centered(page, width);
      const boxes = await page.locator('#showInputsLink a').evaluateAll(elements => elements.map(element => {
        const r = element.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, width: r.width };
      }));
      assert.equal(boxes.length, 4);
      boxes.forEach((box, index) => { assert(box.height >= 36); assert(box.width <= width); if (index) assert(box.top >= boxes[index - 1].bottom + 4); });
    }
    const action = page.locator('#showInputsLink a').first();
    await action.hover();
    assert.deepEqual(await action.evaluate(element => ({ color: getComputedStyle(element).color, background: getComputedStyle(element).backgroundColor })),
      { color: 'rgb(255, 255, 255)', background: 'rgb(148, 113, 207)' });
    await page.locator('#ordinary').hover();
    assert.equal(await page.locator('#ordinary').evaluate(element => getComputedStyle(element).color), 'rgb(255, 0, 0)');
    await action.focus();
    assert.equal(await action.evaluate(element => getComputedStyle(element).color), 'rgb(255, 255, 255)');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#showInputsLink a').nth(1).evaluate(element => getComputedStyle(element).outlineStyle), 'solid');
    await action.hover();
    await page.mouse.down();
    assert.deepEqual(await action.evaluate(element => ({ color: getComputedStyle(element).color, background: getComputedStyle(element).backgroundColor })),
      { color: 'rgb(255, 255, 255)', background: 'rgb(130, 92, 187)' });
    await page.mouse.up();
    await page.evaluate(() => { window.__nativeClicks = 0; });
    for (const link of await page.locator('#showInputsLink a').all()) await link.click();
    assert.equal(await page.evaluate(() => window.__nativeClicks), 4, 'Alle nativen Linkhandler bleiben erhalten.');
    await page.locator('#native-form').evaluate(element => {
      element.innerHTML = '<form><div id="judgementInputsDiv"><select name="judgement"><option value="0">Offen</option></select></div><textarea name="comment" id="comment"></textarea></form>';
    });
    await page.waitForSelector('#commonTexts');
    await colors(page, theme);
    await page.locator('#commonTexts').evaluate(e => e.scrollIntoView({ block: 'center' }));
    await page.locator('#commonTexts').click();
    const choice = page.locator('#warnDropDownCommon .copyWarn').first();
    const choiceColors = () => choice.evaluate(e => ({ color: getComputedStyle(e).color, background: getComputedStyle(e).backgroundColor }));
    assert.equal(await choice.evaluate(e=>getComputedStyle(e).fontSize),'14px');
    assert.equal(await page.locator('#warnDropDownCommon').evaluate(e=>e.getBoundingClientRect().width),340);
    assert.equal(await page.locator('#nagbDropDown a').first().evaluate(e=>getComputedStyle(e).fontSize),'14px','Themen verwenden dieselbe Schriftgröße wie die bisherigen Menüpunkte.');
    await page.mouse.move(0, 0);
    assert.deepEqual(await choiceColors(), { color: 'rgb(255, 255, 255)', background: 'rgb(175, 142, 232)' });
    await choice.hover();
    assert.deepEqual(await choiceColors(), { color: 'rgb(255, 255, 255)', background: 'rgb(148, 113, 207)' });
    await choice.focus();
    await page.mouse.move(0, 0);
    assert.deepEqual(await choiceColors(), { color: 'rgb(255, 255, 255)', background: 'rgb(148, 113, 207)' });
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#warnDropDownCommon .copyWarn').nth(1).evaluate(e => getComputedStyle(e).outlineStyle), 'solid');
    const headings = await page.locator('#warnDropDownCommon .warning-menu-heading').evaluateAll(elements => elements.map(e => ({ align: getComputedStyle(e).textAlign,
      weight: getComputedStyle(e).fontWeight, border: getComputedStyle(e).borderTopStyle, color: getComputedStyle(e).color })));
    assert(headings.length > 4);
    assert.equal(await choice.evaluate(e => getComputedStyle(e).textAlign), 'center');
    for (const heading of headings) {
      assert.equal(heading.align, 'center'); assert(+heading.weight >= 700); assert.equal(heading.border, 'solid');
      assert.equal(heading.color, theme === 'Dark' ? 'rgb(242, 242, 242)' : 'rgb(0, 0, 0)');
    }
    await page.screenshot({ path: join(output, 'native-warning-menu-' + theme.toLowerCase() + '.png'), fullPage: true });
    const menu = page.locator('#warnDropDownCommon');
    await menu.screenshot({ path: join(output, 'native-warning-groups-' + theme.toLowerCase() + '.png') });
    await page.keyboard.press('Escape');
    for (const width of [1920, 1280, 390]) await centered(page, width);
    assert.deepEqual(await nativeStyles(page), expected);
    await page.screenshot({ path: join(output, 'native-admincall-' + theme.toLowerCase() + '.png'), fullPage: true });
  }
  passed.push('Native Admincall-Struktur: eigene einmalige Stilquelle erhält native/fremde Styles bei Themenwechsel und Neuinitialisierung; fensterbreiter Header, mittiger Inhalt/Footer vor und nach dem Öffnen; vier getrennte native Aktionen und weiße violette Buttonzustände in Hell/Dunkel bei 390/1280/1920 Pixeln.');

  const mail = 'test_/grä_ß+&@example.invalid';
  const rawMail = 'test_/gr%E4_%DF%2B%26@example.invalid';
  const search = 'https://fixture.knuddels.de/ac/ac_search.pl?domain=knuddels.de&mode=search&involvedemail=' + rawMail + '&involvementtype=3&types=77&page=0';
  const table = ids => '<table width="100%"><tr><th>Meldenummer / Priorität</th><th>Meldungstyp</th><th>Letzter Bearbeiter / Bewertung</th><th>Gestartet / Status</th></tr>' + ids.map(id => '<tr><td><a class="blind" href="ac_viewcase.pl?id=' + id + '">' + id + '</a><br>Priorität: 5</td><td>Extremistische Aussage melden</td><td>PrüfAdmin<br>Bewert.: berechtigt</td><td>17.11.2026<br>Geschlossen</td></tr>').join('') + '</table>';
  const results = (number, withInput = true) => shell((withInput ? '<input id="involvedemail" value="' + mail.replaceAll('&', '&amp;') + '">' : '')
    + '<h3>Suchergebnis</h3><p>Seite ' + (number + 1) + ' von 10</p>' + table([number * 2 + 1, number * 2 + 2])
    + Array.from({ length: 10 }, (_, index) => '<a href="ac_search.pl?domain=knuddels.de&amp;page=' + index + '">' + (index + 1) + '</a>').join(' '));
  const profile = (label, name, email = rawMail) => '<hr><div><div><b>' + label + ':</b></div><div><span style="color:#900">' + name + '</span></div></div>'
    + '<div><b>E-Mail:</b> <a href="ac_search.pl?domain=knuddels.de&amp;involvedemail=' + email + '">' + mail.replaceAll('&', '&amp;') + '</a></div>'
    + '<div><b>Info:</b></div><div>40 Jahre, männl., 12.345 Minuten (Reg.: 01.01.2010, 12:34), Stammi'
    + '<div style="display:none"><b>E-Mail</b>: <a href="ac_search.pl?involvedemail=' + email + '">Private Zusatzangabe</a></div><b><a href="#">mehr...</a></b></div>';
  const responses = {};
  for (let index = 0; index < 10; index++) responses['search:email:' + index] = { body: results(index) };
  for (let id = 1; id <= 20; id++) responses['case:' + id] = { body: shell('<h3>Typ: Extremistische Aussage melden</h3>'
    + profile('Melder(in)', 'Falscher Melder') + profile('Gemeldete(r)', 'PrüfNick' + (id % 5))) };
  const ems = await fixture('Extended_EMS.js', search, results(0), { responses });
  await ems.page.waitForFunction(() => document.querySelector('.ems-summary')?.dataset.state === 'complete');
  assert.equal(await ems.page.locator('.ems-summary').innerText(), 'Nicks: 5 · Meldungen: 20 · Seiten: 10 von 10 geprüft');
  assert.equal(await ems.page.locator('.nick0').innerText(), 'PrüfNick1\nStatus: Stammi');
  assert.match(await ems.page.locator('.gender0').innerText(), /männlich\n40 Jahre/);
  assert.match(await ems.page.locator('.minutes0').innerText(), /Minuten: 12\.345\nRegistriert: 01\.01\.2010, 12:34/);
  assert(!(await ems.page.locator('.ems-table').innerText()).includes('Falscher Melder'));
  const urls = await ems.page.evaluate(() => window.__gmRequests);
  assert.equal(urls.filter(url => url.includes('ac_viewcase.pl')).length, 20);
  assert.equal(urls.filter(url => url.includes('ac_search.pl')).length, 9);
  for (const url of urls.filter(url => url.includes('ac_search.pl'))) assert(url.includes('involvedemail=' + rawMail));
  const fallback = await fixture('Extended_EMS.js', search, results(0, false), { responses });
  await fallback.page.waitForFunction(() => document.querySelector('.ems-summary')?.dataset.state === 'complete');
  assert.equal(await fallback.page.locator('.ems-summary').innerText(), 'Nicks: 5 · Meldungen: 20 · Seiten: 10 von 10 geprüft');
  assert.match(await fallback.page.locator('.nick0').innerText(), /PrüfNick1\nStatus: Stammi/);
  // Admincall wird auf derselben nativen Seite nach EMS gestartet.
  await ems.page.addScriptTag({ path: jqueryui });
  await ems.page.addScriptTag({ path: distributionPath('extended_admincall.js') });
  assert.deepEqual(await nativeStyles(ems.page), expected);
  assert.equal(await ems.page.locator('#polaroid-ems-style').count(), 1);
  for (const width of [1920, 1280, 390]) {
    await ems.page.setViewportSize({ width, height: 900 });
    const sizes = await ems.page.evaluate(() => {
      const table = document.querySelector('.ems-table'), scroll = table.parentElement, r = table.getBoundingClientRect();
      return { width: r.width, left: r.left, right: r.right, viewport: innerWidth, page: document.documentElement.scrollWidth,
        scroll: scroll.clientWidth, overflow: getComputedStyle(scroll).overflowX, first: table.rows[1].cells[0].getBoundingClientRect().width };
    });
    assert(sizes.width < 1180, 'Inhaltsbreite statt Streckung über breite Fenster: ' + JSON.stringify(sizes));
    assert(sizes.first < 150, 'Die Nummernspalte bleibt schmal.');
    assert(sizes.page <= width, 'Kein horizontaler Seitenscroll.');
    if (sizes.width <= sizes.scroll) assert(Math.abs(sizes.left - (width - sizes.width) / 2) < 2);
    else assert.equal(sizes.overflow, 'auto');
    await ems.page.screenshot({ path: join(output, 'native-ems-' + width + '.png'), fullPage: true });
  }
  passed.push('Native EMS-URL mit Windows-1252-Umlauten: strenger Gemeldetenabgleich, fünf Nicks in 20 Details über zehn reine Seitennummernlinks; unveränderte Suchbytes, gemeinsame Admincall-Stile und kompakte mittige Tabelle mit eigenem mobilem Scrollbereich.');
  passed.push('Fallübersicht und Gemeldete Inhalte: einheitliche Wertespalten und mittige Überschrift, Filter mit/ohne Übersetzung bei 390/1280/1920 Pixeln in Hell/Dunkel ohne Überlauf; Hervorhebung, James-Filter und nativer Aufklapplink bleiben bedienbar. Bewertung bleibt nach Fokusverlust sichtbar ausgewählt.');
  passed.push('Wiedervorlage-Kalender in Hell/Dunkel bei 390/1280 Pixeln: sieben gleiche Spalten ohne native rote Kopfzeile, dezente gesperrte Tage und violette Auswahl; Monatsnavigation, Escape und Datumsauswahl per Strg+Pfeil/Enter speichern genau eine Notiz ohne Formularübernahme.');
}
