import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Ausschließlich künstliche Last und nachgebildete Beitragsgestaltung.
export async function checkForumPerformance({ fixture, forumShell, topicRow, nativeTable, post, passed, output }) {
  const base = 'https://forum.knuddels.de/ubbthreads.php', file = 'Extended_Forum.js', measurements = [];
  for (const kind of ['topics', 'posts', 'deferred']) {
    const body = kind === 'topics'
      ? nativeTable(Array.from({ length: 100 }, (_, index) => topicRow({ id: 1000 + index, title: 'Künstliches Thema ' + index, pinned: index < 8, replies: index })).join(''))
      : Array.from({ length: kind === 'deferred' ? 1 : 20 }, (_, index) => post(2000 + index,
        '<section style="background:white;padding:12px">' + Array.from({ length: 40 }, (_, paragraph) =>
          '<p>Absatz ' + paragraph + ' mit <strong>künstlichem Inhalt</strong> und <a href="#">einem Link</a>.</p>').join('') + '</section>')).join('');
    const html = forumShell(body).replace('</head>', (kind === 'deferred' ? '<script defer src="/synthetic-slow.js"></script>' : '') + '</head>');
    let releaseDeferred;
    const deferredGate = new Promise(resolve => { releaseDeferred = resolve; });
    const current = await fixture(file, base + (kind === 'topics' ? '?ubb=postlist&Board=9' : '?ubb=showflat&Number=2000'), html, {
      documentStart: true, measureForum: true, cpuRate: 4, waitUntil: kind === 'deferred' ? 'commit' : 'load',
      resourceRoute: async route => {
        if (!route.request().url().endsWith('/synthetic-slow.js')) return false;
        // Die Antwort erst nach der Sichtprüfung freigeben; Hintergrundtimer dürfen später feuern.
        await deferredGate;
        await route.fulfill({ contentType: 'text/javascript', body: '' }); return true;
      }
    });
    try {
    const { page } = current;
    if (kind === 'deferred') await page.waitForFunction(() => window.__forumPerformance?.samples.length > 0);
    await page.waitForTimeout(300);
    const initial = await page.evaluate(() => structuredClone(window.__forumPerformance));
    assert(initial.ready !== null && initial.ready < 2000, JSON.stringify({ kind, initial }));
    if (kind === 'topics') {
      assert(initial.reads < 100, 'Die Themenübersicht braucht keine Kontrastprüfung aller Tabellenzellen.');
      assert.equal(await page.locator('.pf-pinned').getAttribute('open'), '', 'Auch bereits gelesene angeheftete Themen beginnen sichtbar.');
      const positions = await page.evaluate(() => ({ pinned: document.querySelector('.pf-pinned').getBoundingClientRect().top,
        discussion: document.querySelector('.pf-topic-table:not(.pf-announcements):not(.pf-pinned *)').getBoundingClientRect().top }));
      assert(positions.pinned < positions.discussion);
      await page.locator('.pf-pinned > summary').click();
      assert.equal(await page.locator('.pf-pinned').getAttribute('open'), null, 'Bewusstes Einklappen bleibt möglich.');
    }
    if (kind === 'posts') {
      assert(initial.reads < 3500, 'Nur Beitragskörper prüfen, nicht die gesamte Forumoberfläche.');
      const themeInk = await page.evaluate(() => {
        window.__forumPerformance.reads = 0;
        const paper = window.__forumNativeStyle(document.querySelector('.pf-main')).backgroundColor;
        for (const section of [...document.querySelectorAll('.post_inner section')].slice(0, 2)) {
          section.style.background = 'transparent'; section.style.color = paper;
        }
        return window.__forumNativeStyle(document.documentElement).color;
      });
      await page.waitForFunction(ink => [...document.querySelectorAll('.post_inner section')].slice(0, 2)
        .every(node => !node.hasAttribute('data-pf-content-palette') && window.__forumNativeStyle(node.querySelector('p')).color === ink), themeInk);
      const mutationReads = await page.evaluate(() => window.__forumPerformance.reads);
      assert(mutationReads > 0 && mutationReads < 650, 'Zwei geänderte Beitragskörper gemeinsam prüfen, übrige Beiträge auslassen: ' + mutationReads);
      assert.deepEqual(await page.locator('.post_inner section').evaluateAll(nodes => nodes.slice(0, 2).map(node => getComputedStyle(node.querySelector('p')).color)),
        [themeInk, themeInk]);
    }
    if (kind === 'deferred') {
      assert(initial.samples.some(sample => sample.state === 'interactive' && sample.visibility === 'visible' && sample.shell), JSON.stringify(initial));
      assert(!initial.samples.some(sample => sample.visibility === 'visible' && !sample.shell), 'Kein Standardlayout nach Ablauf der Ladesperre bei verzögertem defer-Script.');
    }
    await page.evaluate(() => { window.__forumPerformance.reads = 0; document.body.click(); });
    await page.waitForTimeout(250);
    const clickReads = await page.evaluate(() => window.__forumPerformance.reads);
    assert(clickReads < 10, 'Ein gewöhnlicher Klick startet keine erneute Beitragsprüfung.');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__forumPerformance.reads), clickReads, 'Keine selbst ausgelöste Dauerschleife im Leerlauf.');
    measurements.push({ kind, cpuRate: 4, readyMs: initial.ready, initialStyleReads: initial.reads, clickStyleReads: clickReads, samples: initial.samples });
    releaseDeferred();
    await page.waitForLoadState('load');
    } finally { releaseDeferred(); await current.context.close(); }
  }
  writeFileSync(join(output, 'forum-performance.json'), JSON.stringify(measurements, null, 2) + '\n');
  passed.push('Forum-Leistung: 100 Themen, 20 Beiträge mit je 40 Absätzen und vierfach verlangsamte CPU; keine Kontrastprüfung der Themenliste oder bei gewöhnlichen Klicks, kein Leerlaufzyklus. Verzögertes defer-Script hält die fertige Darstellung nicht bis DOMContentLoaded zurück.');

  const authoredCSS = `<style>
    .synthetic-handbook{width:700px;max-width:100%;font:14px/1.4 Arial;background:white;color:black}
    .synthetic-handbook .banner{height:180px;position:relative;background:#bd321c}
    .synthetic-handbook .banner img{width:100%;height:180px;object-fit:cover}
    .synthetic-handbook .banner-title{position:absolute;inset:10px 12px}
    .synthetic-handbook h1{display:inline;font:100px/1 Arial;margin:0;color:white}
    .synthetic-handbook h2{display:inline;font:40px/1 Arial;margin:0;color:white}
    .synthetic-handbook .navigation{padding:8px;background:#bd321c;color:white;font-size:14px}
    .synthetic-handbook .navigation a{color:white}
    .synthetic-handbook .copy{padding:16px;background:white;color:black;transition:background-color 180ms}
    .copy > .t_inner{width:auto;table-layout:auto}
    .copy .form-button{display:block;padding:2px;font:inherit}
    .compare-heading{background:#f4f2ef;padding:8px}
    .compare-heading h2{font-size:20px}
    .compare-cell{background:#eeeae4}
    .css-banner{background:#bd321c url('/images/banner.png') center / 100% 100% no-repeat;height:42px;color:white}
    #chapter:target .hash-surface{background:white}
  </style>`;
  const card = '<article class="synthetic-handbook"><div class="banner"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY9hrJPMfAATGAgvaWJI6AAAAAElFTkSuQmCC" alt="Künstliches Banner"><div class="banner-title"><h1>TEAM</h1> <h2>Handbuch</h2></div></div><nav class="navigation"><a href="#chapter">Startseite</a> · <a href="#chapter">Übersicht</a></nav><div class="copy" id="chapter"><h3>Künstlicher Beispieltext</h3><p>Eigene Beitragsköpfe behalten ihren Aufbau.</p><table class="t_inner"><tr><td class="forumtitle"><a href="#chapter">Eigene Navigationstabelle</a></td></tr></table><pre>Ein kurzer Codeblock.</pre><div class="form-button" onclick="this.dataset.clicked=1">Eigene Aktion</div><div class="signature">Eigene Fußnote</div></div></article><p id="synthetic-plain">Text mit nativer Schrift.</p>';
  const themedTemplates = `<div class="compare-heading"><span style="background:rgba(255,255,255,.2);display:inline-block">Hinweis</span><h2 style="margin:0 0 8px">Hinweise für das Team</h2></div>
    <table><tr><td class="compare-cell">Eine Vergleichsspalte</td><td bgcolor="#ffffff">Zweite Vergleichsspalte</td></tr></table>
    <div class="css-banner">Bildkopf aus CSS</div><div class="hash-surface">Abschnitt mit Ankerfarbe</div>`;
  const html = forumShell(post(4000, card.replace('<h3>Künstlicher Beispieltext', themedTemplates + '<h3>Künstlicher Beispieltext')), 'Beitragsgestaltung', authoredCSS);
  const native = await fixture(file, base + '?ubb=showflat&Number=4000', html, { nativeOnly: true });
  const enhanced = await fixture(file, base + '?ubb=showflat&Number=4000', html, { documentStart: true });
  // Dieselbe Inhaltsbreite verwenden; die native Autorenspalte gehört nicht zum Beitragslayout.
  for (const view of [native, enhanced]) await view.page.locator('.post-content').evaluate(node => { node.style.minWidth = '740px'; node.style.maxWidth = 'none'; });
  const inspect = page => page.locator('.synthetic-handbook').evaluate(root => {
    const title = root.querySelector('.banner-title'), nav = root.querySelector('.navigation'), image = root.querySelector('img');
    const rect = root.getBoundingClientRect(), titleRect = title.getBoundingClientRect(), navRect = nav.getBoundingClientRect();
    const copy = root.querySelector('.copy'), table = copy.querySelector('.t_inner'), code = copy.querySelector('pre'), control = copy.querySelector('.form-button');
    return { titleDisplay: getComputedStyle(root.querySelector('h1')).display, subtitleDisplay: getComputedStyle(root.querySelector('h2')).display,
      lineHeight: getComputedStyle(root.querySelector('h1')).lineHeight, boxSizing: getComputedStyle(root).boxSizing,
      imageHeight: image.getBoundingClientRect().height, navPadding: getComputedStyle(nav).padding,
      titleBottom: titleRect.top - rect.top + root.querySelector('h1').getBoundingClientRect().height,
      navTop: navRect.top - rect.top, navHeight: navRect.height, width: rect.width,
      tableWidth: table.getBoundingClientRect().width, tableLayout: getComputedStyle(table).tableLayout,
      tableParent: table.parentElement === copy, codeParent: code.parentElement === copy,
      controlPadding: getComputedStyle(control).padding, controlDisplay: getComputedStyle(control).display, controlRole: control.getAttribute('role'),
      footnoteParent: copy.querySelector('.signature').parentElement === copy,
      bodyFont: getComputedStyle(root.nextElementSibling).font };
  });
  const original = await inspect(native.page);
  for (const theme of ['light', 'dark']) {
    await enhanced.page.locator('.pf-theme').selectOption(theme);
    assert.deepEqual(await inspect(enhanced.page), original, 'Überschriften, Bildhöhe, Menü, native Schrift und eingebettete Elemente behalten ihre Darstellung.');
    const themed = await enhanced.page.locator('.synthetic-handbook').evaluate(root => {
      const card = getComputedStyle(root), menu = getComputedStyle(root.querySelector('nav'));
      const heading = root.querySelector('.compare-heading h2'), badge = heading.previousElementSibling;
      const cells = [...root.querySelectorAll('.compare-cell, [bgcolor]')];
      const banner = getComputedStyle(root.querySelector('.css-banner'));
      const blockBelowBadge = getComputedStyle(heading).display === 'block' && heading.getBoundingClientRect().top >= badge.getBoundingClientRect().bottom;
      return { card: card.backgroundColor, menu: menu.backgroundColor, blockBelowBadge,
        cells: cells.map(cell => [getComputedStyle(cell).backgroundColor, getComputedStyle(cell).display]),
        banner: [banner.backgroundImage.startsWith('url('), banner.backgroundSize, banner.backgroundBlendMode] };
    });
    const [surface, soft] = theme === 'light' ? ['rgb(255, 255, 255)', 'rgb(245, 242, 250)'] : ['rgb(36, 33, 44)', 'rgb(48, 44, 56)'];
    assert.deepEqual(themed, { card: surface, menu: soft, blockBelowBadge: true,
      cells: [[soft, 'table-cell'], [surface, 'table-cell']], banner: [true, '100% 100%', 'luminosity'] });
    await enhanced.page.waitForFunction(paper => getComputedStyle(document.querySelector('.synthetic-handbook .copy')).backgroundColor === paper, soft);
    assert.equal(await enhanced.page.locator('.synthetic-handbook .copy p').evaluate(node => getComputedStyle(node).color),
      theme === 'light' ? 'rgb(0, 0, 0)' : 'rgb(242, 242, 242)', 'Farbübergänge dürfen die Lesefarbe im Abschnitt nicht verfälschen.');
    await enhanced.page.screenshot({ path: join(output, 'forum-beitragskopf-' + theme + '.png'), fullPage: true });
  }
  assert(original.titleBottom <= original.navTop, 'Großer Titel und Menü überlagern sich nicht.');
  await enhanced.page.locator('.synthetic-handbook .navigation a').first().click();
  await enhanced.page.waitForFunction(() => location.hash === '#chapter' &&
    getComputedStyle(document.querySelector('.hash-surface')).backgroundColor === 'rgb(48, 44, 56)');
  await enhanced.page.locator('.post-content').evaluate(node => node.style.removeProperty('min-width'));
  await enhanced.page.setViewportSize({ width: 320, height: 800 });
  await enhanced.page.locator('.copy').evaluate(node => {
    node.insertAdjacentHTML('beforeend', '<table style="width: 1200px"><tr><td>Breite dynamische Tabelle</td></tr></table>');
  });
  await enhanced.inject();
  const overflow = await enhanced.page.locator('.pf-content-body').evaluate(body => {
    body.scrollLeft = body.scrollWidth;
    const table = body.querySelector('.copy > table:last-child');
    return { pageWidth: document.documentElement.scrollWidth, scrollLeft: body.scrollLeft, tableWidth: table.getBoundingClientRect().width };
  });
  assert(overflow.pageWidth <= 321 && overflow.scrollLeft > 0 && overflow.tableWidth >= 1200, JSON.stringify(overflow));
  await native.context.close(); await enhanced.context.close();
  passed.push('Forum-Beitragsgestaltung: Farbflächen aus CSS, Tabellenzellen und Bildkopf folgen der Palette. Ein Titel bleibt unter dem Abzeichen, Bannergeometrie und Abschnittsnavigation bleiben intakt. Eine dynamisch ergänzte, überbreite Tabelle bleibt im Beitrag scrollbar.');
}
