const { test, expect } = require('../../hilfen/browser.cjs');
const { editorFixture, login, openEditing } = require('../../hilfen/editor.fixture.cjs');

function shift(day, offset) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
function monday(day) {
  const date = new Date(day + 'T00:00:00Z');
  return shift(day, -((date.getUTCDay() + 6) % 7));
}
const reads = f => f.requests.filter(item => item.name === 'getPublicSchedule');
async function setup(page, context, time = '2026-11-13T12:00:00Z') {
  const f = await editorFixture(context);
  await page.clock.install({ time: new Date(time) });
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(time));
  const current = monday(today);
  for (const offset of [-7, 0, 7, 14]) {
    const week = shift(current, offset);
    f.week(week).entries = Array.from({ length: 7 }, (_, index) => ({
      id: 'show-' + index, date: shift(week, index), kind: 'live', timing: 'fixed', start: '12:00', end: '14:00',
      moderator: 'MaraDJ', topic: 'Programm ' + shift(week, index),
    }));
  }
  return { f, current, today };
}
async function open(page, f) {
  await page.goto('/preview/?firebase=live#sendeplan');
  await expect.poll(() => reads(f).length).toBe(3);
  await expect(page.locator('#schedule-days')).toHaveAttribute('aria-busy', 'false');
}

test('Drei Wochen laden sequenziell mit der gewählten Woche zuerst; Tageswechsel teilen den Cache', async ({ page, context }) => {
  const { f, current } = await setup(page, context);
  const release = f.holdNext('getPublicSchedule');
  await page.goto('/preview/?firebase=live#sendeplan');
  await expect.poll(() => reads(f).length).toBe(1);
  await expect(page.locator('#schedule-days')).toHaveAttribute('aria-busy', 'true');
  expect(reads(f)[0].payload.week).toBe(current);
  await page.evaluate(() => {
    const week = radioScheduleEditorContext().week;
    for (let index = 0; index < 3; index++) window.dispatchEvent(new CustomEvent('radio:schedule-request', { detail: { week } }));
  });
  expect(reads(f)).toHaveLength(1);
  release();
  await expect.poll(() => reads(f).length).toBe(3);
  expect(reads(f).map(item => item.payload.week)).toEqual([current, shift(current, -7), shift(current, 7)]);
  await page.evaluate(day => window.dispatchEvent(new CustomEvent('radio:schedule-select', { detail: { day } })), shift(current, -7));
  for (let index = 0; index < 20; index++) await page.locator('#day-next').click();
  await expect(page.locator('#day-next')).toBeDisabled();
  for (let index = 0; index < 20; index++) await page.locator('#day-previous').click();
  await expect(page.locator('#day-previous')).toBeDisabled();
  expect(reads(f)).toHaveLength(3);
  f.verify();
});

test('Ausgeblendete Seite fragt nicht weiter ab; Rückkehr prüft nur die fällige sichtbare Woche', async ({ page, context }) => {
  const { f, current } = await setup(page, context);
  await open(page, f);
  await page.evaluate(() => {
    window.scheduleHidden = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.scheduleHidden });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(120_001);
  expect(reads(f)).toHaveLength(3);
  await page.evaluate(() => { window.scheduleHidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => reads(f).length).toBe(4);
  expect(reads(f).at(-1).payload.week).toBe(current);
  f.verify();
});

test('Seitenende verwirft späte Antworten und Vorladearbeit; Wiederöffnung bestätigt das Fenster neu', async ({ page, context }) => {
  const { f } = await setup(page, context);
  await open(page, f);
  const release = f.holdNext('getPublicSchedule');
  await page.evaluate(() => radioRefreshSchedule());
  await expect.poll(() => reads(f).length).toBe(4);
  await page.evaluate(() => {
    window.scheduleDeliveries = 0;
    window.addEventListener('radio:schedule-data', () => window.scheduleDeliveries++);
    window.dispatchEvent(new Event('pagehide'));
  });
  release();
  await page.clock.fastForward(60_001);
  await expect(page.locator('#schedule-status')).toBeEmpty();
  expect(await page.evaluate(() => window.scheduleDeliveries)).toBe(0);
  expect(reads(f)).toHaveLength(4);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect.poll(() => reads(f).length).toBe(7);
  f.verify();
});

test('Sichtbare Woche wird erst nach 60 Sekunden geprüft; unveränderte Zeilen, Fokus und Scrollposition bleiben erhalten', async ({ page, context }) => {
  const { f, current } = await setup(page, context);
  await open(page, f);
  await page.evaluate(() => {
    window.scheduleRowBefore = document.querySelector('.schedule-entry');
    document.querySelector('#day-next').focus();
    window.scrollTo(0, 120);
    window.scheduleScrollBefore = window.scrollY;
  });
  await page.clock.fastForward(59_000);
  expect(reads(f)).toHaveLength(3);
  await page.clock.fastForward(1001);
  await expect.poll(() => reads(f).length).toBe(4);
  expect(reads(f).at(-1).payload.week).toBe(current);
  await expect(page.locator('#schedule-status')).toBeEmpty();
  expect(await page.evaluate(() => ({ row: scheduleRowBefore === document.querySelector('.schedule-entry'),
    focus: document.activeElement.id, scroll: window.scrollY === scheduleScrollBefore }))).toEqual({ row: true, focus: 'day-next', scroll: true });
  await page.clock.fastForward(59_000);
  expect(reads(f)).toHaveLength(4);
  f.verify();
});

test('Hintergrundfehler behalten den Plan; Wiederholen bestätigt sofort statt bis zum nächsten Takt zu warten', async ({ page, context }) => {
  const { f, today } = await setup(page, context);
  await open(page, f);
  f.fail('getPublicSchedule', true);
  await page.clock.fastForward(60_001);
  await expect(page.locator('#schedule-status')).toContainText('nicht erreichbar');
  await expect(page.locator('.schedule-topic')).toContainText(['Programm ' + today]);
  expect(reads(f)).toHaveLength(4);
  f.fail('getPublicSchedule', false);
  await page.locator('#schedule-retry').click();
  await expect(page.locator('#schedule-status')).toBeEmpty();
  expect(reads(f)).toHaveLength(5);
  f.verify();
});

test('Wochenwechsel übernimmt zwei Cachewochen, ergänzt den neuen Rand und korrigiert die Navigation', async ({ page, context }) => {
  const { f } = await setup(page, context, '2026-11-15T22:59:50Z');
  await open(page, f);
  await page.clock.fastForward(20_001);
  await expect(page.locator('#week-title')).toHaveText('Vergangene Woche');
  await expect.poll(() => reads(f).length).toBe(4);
  expect(reads(f).at(-1).payload.week).toBe('2026-11-23');
  expect(await page.evaluate(() => radioScheduleEditorContext().weeks)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23']);
  await page.locator('#week-next').click();
  await expect(page.locator('#week-title')).toHaveText('Aktuelle Woche');
  await expect(page.locator('#week-next')).toBeEnabled();
  await page.locator('#week-next').click();
  await expect(page.locator('#week-title')).toHaveText('Künftige Woche');
  await expect(page.locator('#week-next')).toBeDisabled();
  expect(reads(f)).toHaveLength(4);
  f.verify();
});

for (const [name, time] of [['Sommerzeit', '2026-03-29T00:59:50Z'], ['Winterzeit', '2026-10-25T00:59:50Z']]) {
  test(name + ' ändert weder Berliner Tagesauswahl noch Wochenfenster und löst keine Zusatzabfrage aus', async ({ page, context }) => {
    const { f, today, current } = await setup(page, context, time);
    await open(page, f);
    await page.clock.fastForward(20_001);
    expect(await page.evaluate(() => radioScheduleEditorContext().day)).toBe(today);
    expect(await page.evaluate(() => radioScheduleEditorContext().weeks)).toEqual([shift(current, -7), current, shift(current, 7)]);
    expect(reads(f)).toHaveLength(3);
    f.verify();
  });
}

test('Eigene Speicherung lädt sofort nach; ein bereits laufender Abruf wird geteilt und danach einmal erneuert', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'Redaktionelle Änderungen erfolgen ausschließlich am PC.');
  const { f } = await setup(page, context);
  await open(page, f);
  await login(page);
  expect(reads(f)).toHaveLength(3);
  const release = f.holdNext('getPublicSchedule');
  await page.evaluate(() => radioRefreshSchedule());
  await expect.poll(() => reads(f).length).toBe(4);
  await openEditing(page);
  await page.locator('.schedule-entry-edit:not([hidden])').click();
  await page.locator('#schedule-edit-topic').fill('Eigene Änderung sofort');
  await page.getByRole('button', { name: 'Sendung speichern', exact: true }).click();
  await expect(page.locator('#schedule-edit-form [role=status]')).toHaveText('Sendeplan gespeichert.');
  expect(reads(f)).toHaveLength(4);
  expect(f.writes.filter(item => item.name === 'submitScheduleChange')).toHaveLength(1);
  release();
  await expect.poll(() => reads(f).length).toBe(5);
  await expect(page.locator('.schedule-topic')).toContainText(['Eigene Änderung sofort']);
  f.verify();
});

test('Verschieben einer eigenen Sendung bestätigt Quell- und Zielwoche sofort im bestehenden Vertrag', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'Redaktionelle Änderungen erfolgen ausschließlich am PC.');
  const { f, current, today } = await setup(page, context);
  await open(page, f);
  await login(page);
  await openEditing(page);
  await page.locator('.schedule-entry-edit:not([hidden])').click();
  const target = shift(current, 7), targetDay = shift(today, 7);
  await page.locator('#schedule-edit-date').fill(targetDay);
  await page.locator('#schedule-edit-topic').fill('Verschobene Sendung');
  const moved = f.week(current).entries.find(entry => entry.date === today);
  f.week(current).entries = f.week(current).entries.filter(entry => entry !== moved);
  f.week(current).revision++;
  f.week(target).entries = [{ ...moved, id: 'moved-show', date: targetDay, topic: 'Verschobene Sendung' }];
  f.week(target).revision++;
  f.respondOnce('submitScheduleChange', { state: 'applied', saved: true, movedToWeek: target });
  await page.getByRole('button', { name: 'Sendung speichern', exact: true }).click();
  await expect.poll(() => reads(f).length).toBe(5);
  expect(reads(f).slice(-2).map(item => item.payload.week)).toEqual([current, target]);
  await page.evaluate(day => window.dispatchEvent(new CustomEvent('radio:schedule-select', { detail: { day } })), targetDay);
  await expect(page.locator('.schedule-topic')).toContainText(['Verschobene Sendung']);
  expect(reads(f)).toHaveLength(5);
  f.verify();
});
