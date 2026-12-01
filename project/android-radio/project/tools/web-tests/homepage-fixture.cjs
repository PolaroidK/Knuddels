// Gemeinsame isolierte Homepage-Umgebung der Seitenprüfungen.
const { test, expect } = require('@playwright/test');

async function isolatedPage(page, { open = false, unavailable = false, ticker = null, historyTitles = ['Abendlicht'] } = {}) {
  const errors = [];
  const unexpected = [];
  const initialTitle = historyTitles[0] || 'Abendlicht';
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/firebase-client.js')) {
      return route.fulfill({ contentType: 'text/javascript',
        body: 'export async function getRadioFirebaseClient() { return null; }' });
    }
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.href === 'https://mischwerk.sp.radio.fm/statistics?json=1') return route.fulfill({ json: { totalstreams: 1, activestreams: 1,
      streams: [{ id: 1, streampath: '/stream', serverurl: 'https://mischwerk.spcast.eu', streamstatus: 1, backupstatus: 0, songtitle: `Beispielband - ${initialTitle}` }] } });
    if (url.hostname === 'www.gstatic.com' && url.pathname.endsWith('/firebase-firestore.js')) {
      return route.fulfill({ contentType: 'text/javascript', body:
        'export const doc = () => ({}); export const getFirestore = () => ({}); export const onSnapshot = () => () => {};' });
    }
    if (url.pathname.endsWith('/getPublicStationState')) {
      if (unavailable) return route.fulfill({ status: 503, body: '{}' });
      return route.fulfill({ json: { updatedAt: Date.now(), wishboxOpen: open, onAir: true,
        moderatorNick: 'Beispielmoderation', topic: 'MischWerk Radio Show', ticker } });
    }
    if (url.pathname.endsWith('/history.json')) {
      const now = Math.floor(Date.now() / 1000) - 10;
      const title = historyTitles.shift() || 'Abendlicht';
      return route.fulfill({ json: Array.from({ length: 12 }, (_, i) => ({ timestamp: now - i * 240,
        metadata: { song: `Beispielband - ${i ? 'Beispieltitel ' + i : title}` } })) });
    }
    if (url.pathname.endsWith('/whoIsLive.php')) return route.fulfill({ body: 'autodj' });
    unexpected.push(url.origin + url.pathname);
    return route.abort('blockedbyclient');
  });
  return async () => {
    expect(errors, 'JavaScript-Laufzeitfehler').toEqual([]);
    expect(unexpected, 'Unerwartete externe Aufrufe wurden gesperrt').toEqual([]);
  };
}

async function showExampleSchedule(page) {
  await page.evaluate(() => {
    const { week, day } = window.radioScheduleEditorContext();
    window.dispatchEvent(new CustomEvent('radio:schedule-data', { detail: { week, data: {
      ready: true, week, entries: [
        { id: 1, date: day, start: '16:00', end: '18:00', timing: 'fixed', kind: 'live', topic: 'Feierabend im MischWerk', moderator: 'Beispielmoderation' },
        { id: 2, date: day, start: '18:00', end: '20:00', timing: 'fixed', kind: 'live', topic: 'Lieblingssongs am Abend', moderator: 'Zweite Moderation' },
      ],
    } } }));
  });
}

async function visitorText(page) {
  return (await page.locator('.topbar, main, #team-profile-dialog[open]').allInnerTexts()).join('\n');
}

async function openTeamEditor(page) {
  test.skip(test.info().project.name==='mobile','Die Profilpflege erfolgt im PC-Browser.');
  await expect(page.locator('html')).toHaveAttribute('data-navigation-ready', 'true');
  await page.keyboard.press('Control+Backquote');
  await expect(page.locator('#editor-drawer')).toHaveAttribute('aria-hidden', 'false');
  await page.locator('[data-preview-role="admin"]').click();
  await page.locator('#editor-edit').click();
  await page.locator('.team-card').first().click();
  await expect(page.locator('#local-team-editor')).toBeVisible();
}

module.exports = { isolatedPage, showExampleSchedule, visitorText, openTeamEditor };
