import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { marked, Renderer } from 'marked';
import { root, distributionEntries } from '../build.mjs';

export function renderMarkdown(source) {
  const counts = new Map();
  const renderer = new Renderer();
  renderer.heading = function({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      const base = html.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&').toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
      const count = counts.get(base) || 0; counts.set(base, count + 1);
      return '<h' + depth + ' id="' + base + (count ? '-' + count : '') + '">' + html + '</h' + depth + '>\n';
  };
  return marked.parse(source, { gfm: true, renderer });
}

export async function checkDocumentation({ browser, passed, output }) {
  // Der Bereichsüberblick UEBERBLICK.md übernimmt die Rolle der früheren README des Einzel-Repos.
  const overview = readFileSync(join(root, 'UEBERBLICK.md'), 'utf8');
  const html = renderMarkdown(overview);
  assert(overview.startsWith('<p align="center">'));
  assert.match(overview, /^# BrowserScripts$/m);
  assert(!overview.includes('browser-scripts.png') && !overview.includes('browser-scripts-header.svg'));
  const docs = ['UEBERBLICK.md', ...readdirSync(join(root, 'project/docs')).filter(name => name.endsWith('.md')).map(name => 'project/docs/' + name)];
  for (const file of docs) {
    const rendered = renderMarkdown(readFileSync(join(root, file), 'utf8'));
    for (const match of rendered.matchAll(/(?:href|src)="([^"\s]+)"/g)) {
      const href = match[1].replaceAll('&amp;', '&');
      if (/^(?:https?:|mailto:|data:)/.test(href)) continue;
      const [path, anchor] = href.split('#');
      const target = resolve(dirname(join(root, file)), decodeURIComponent(path || file.split('/').at(-1)));
      const isRootReadme = file === 'UEBERBLICK.md' && target === resolve(root, '../../README.md');
      assert((isRootReadme || !relative(root, target).startsWith('..')) && existsSync(target), file + ': ungültiges lokales Ziel ' + href);
      if (anchor && target.endsWith('.md')) assert(renderMarkdown(readFileSync(target, 'utf8')).includes('id="' + decodeURIComponent(anchor) + '"'), file + ': fehlender Abschnitt ' + href);
    }
  }
  const style = 'body{margin:0;background:#fff;color:#1f2328;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.markdown-body{max-width:960px;margin:auto;padding:32px;overflow-wrap:anywhere}h1,h2{border-bottom:1px solid #d1d9e0;padding-bottom:.3em}h1{font-size:2em}h2{margin-top:1.7em}h3{margin-top:1.4em}a{color:#0969da;text-decoration:none}img{max-width:100%;height:auto}p[align=center]{margin:0}table{border-collapse:collapse;display:block;max-width:100%;overflow:auto}td,th{border:1px solid #d1d9e0;padding:6px 12px}pre{padding:16px;background:#f6f8fa;overflow:auto}code{font:85% ui-monospace,Consolas,monospace}li{margin:.25em 0}@media(max-width:500px){.markdown-body{padding:16px}}';
  const context = await browser.newContext();
  const errors = [];
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'documentation.invalid') {
        const file = resolve(root, '.' + decodeURIComponent(url.pathname));
        assert(!relative(root, file).startsWith('..') && existsSync(file));
        return route.fulfill({ contentType: 'image/png', body: readFileSync(file) });
      }
      // Externe Statusbilder sind neutrale lokale Testbeschriftungen, keine CI-Erfolgsbehauptung.
      const label = url.href.includes('JavaScript') ? 'JavaScript' : url.hostname === 'github.com' ? 'CI' : 'Userscripts';
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="20"><rect width="90" height="20" rx="3" fill="#57606a"/><text x="45" y="14" text-anchor="middle" fill="white" font-size="11">' + label + '</text></svg>' });
    });
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 950 });
      await page.setContent('<!doctype html><html lang="de"><meta charset="utf-8"><base href="https://documentation.invalid/"><style>' + style + '</style><article class="markdown-body">' + html + '</article></html>');
      await page.locator('img').first().evaluate(image => image.decode());
      assert.equal(await page.locator('h1').innerText(), 'BrowserScripts');
      assert(await page.locator('img').first().evaluate(image => image.naturalWidth >= 1500 && image.naturalWidth / image.naturalHeight >= 2.5));
      assert.deepEqual((await page.locator('a[href^="dist/"]').evaluateAll(links => links.map(link => link.getAttribute('href')))).sort(),
        distributionEntries.map(entry => 'dist/' + entry.path).sort(), 'UEBERBLICK.md verlinkt genau die registrierten installierbaren Scripts.');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: join(output, width === 390 ? 'ueberblick-schmal.png' : 'ueberblick-breit.png') });
    }
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
  passed.push('Paket 7 / Q-43: echte PNG-Headergrafik, allgemeiner UEBERBLICK-Einstieg mit allen registrierten Script-Downloads, gültige lokale Links und Abschnittsanker; GFM-Darstellung bei 390 und 1280 Pixeln ohne Seitenüberlauf.');

}
