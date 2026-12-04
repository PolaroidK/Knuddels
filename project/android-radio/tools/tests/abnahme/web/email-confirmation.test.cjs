const { test, expect } = require('../../hilfen/browser.cjs');
const path = require('node:path');

async function openConfirmation(page, state = {}) {
  const errors = [];
  const blocked = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(values => {
    window.__confirmationTest = { verified: false, sent: 0, logins: 0, ...values };
  }, state);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'www.gstatic.com' && url.pathname.endsWith('/firebase-app.js')) {
      return route.fulfill({ contentType: 'text/javascript', body: `
        export const initializeApp = (config, name) => {
          if (config.projectId !== 'radio-mischwerk' || name !== 'email-confirmation') throw new Error('Wrong app');
          return {name};
        };` });
    }
    if (url.hostname === 'www.gstatic.com' && url.pathname.endsWith('/firebase-auth.js')) {
      return route.fulfill({ contentType: 'text/javascript', body: `
        const state = window.__confirmationTest;
        export const inMemoryPersistence = {type: 'NONE'};
        export function initializeAuth(app, options) {
          if (options.persistence !== inMemoryPersistence) throw new Error('Persistent session');
          return {currentUser: null};
        }
        export async function signInWithEmailAndPassword(auth, email, password) {
          state.logins++;
          if (state.loginError) throw {code: state.loginError};
          if (password !== 'Beispielpasswort123!') throw {code: 'auth/invalid-credential'};
          auth.currentUser = {email, emailVerified: state.verified};
          return {user: auth.currentUser};
        }
        export async function sendEmailVerification(user) {
          if (state.mailError) throw {code: state.mailError};
          if (!user) throw new Error('Missing user');
          state.sent++;
        }
        export async function reload(user) {
          if (state.reloadError) throw {code: state.reloadError};
          user.emailVerified = state.verified;
        }
        export async function signOut(auth) { auth.currentUser = null; }
      ` });
    }
    blocked.push(url.origin + url.pathname);
    return route.abort('blockedbyclient');
  });
  await page.goto('/preview/email-bestaetigung.html');
  await expect(page.getByRole('button', { name: 'Anmelden & Mail senden' })).toBeEnabled();
  return () => {
    expect(errors).toEqual([]);
    expect(blocked, 'Keine echten Auth- oder Mailaufrufe im Test').toEqual([]);
  };
}

async function login(page) {
  await page.getByLabel('E-Mail-Adresse', { exact: true }).fill('beispiel@example.invalid');
  await page.getByLabel('Passwort', { exact: true }).fill('Beispielpasswort123!');
  await page.getByRole('button', { name: 'Anmelden & Mail senden' }).click();
}

test('Mail erst nach Login senden; tatsächliche Bestätigung separat prüfen', async ({ page }, testInfo) => {
  const verify = await openConfirmation(page);
  await expect(page.getByRole('heading', {name:'E-Mail bestätigen'})).toBeVisible();
  await page.screenshot({ path: path.resolve(__dirname, '../../../../../../build/android-radio/email-confirmation-screenshots', `${testInfo.project.name}.png`), fullPage: true });
  await login(page);
  await expect(page.getByRole('status')).toContainText('Mail gesendet.');
  await expect(page.locator('#password')).toHaveValue('');
  await expect(page.locator('#signout')).toBeFocused();
  await expect(page.locator('#resend')).toBeDisabled();
  await page.getByRole('button', {name:'Bestätigung prüfen'}).click();
  await expect(page.getByRole('status')).toContainText('Noch nicht bestätigt.');
  await page.evaluate(() => { window.__confirmationTest.verified = true; });
  await page.getByRole('button', {name:'Bestätigung prüfen'}).click();
  await expect(page.getByRole('status')).toHaveText('Deine E-Mail-Adresse ist bestätigt. Fertig!');
  await expect(page.locator('#check')).toBeHidden();
  await expect(page.locator('#resend')).toBeHidden();
  expect(await page.evaluate(() => window.__confirmationTest.sent)).toBe(1);
  await page.getByRole('button', {name:'Anderes Konto'}).click();
  await expect(page.locator('#email')).toBeFocused();
  await expect(page.locator('#email')).toHaveValue('');
  verify();
});

test('Falsches Passwort verschickt nichts und wird aus dem Formular gelöscht', async ({page}) => {
  const verify = await openConfirmation(page, {loginError: 'auth/invalid-credential'});
  await login(page);
  await expect(page.getByRole('status')).toHaveText('E-Mail-Adresse oder Passwort stimmen nicht.');
  await expect(page.locator('#password')).toHaveValue('');
  await expect(page.locator('#confirmation-login')).toBeVisible();
  expect(await page.evaluate(() => window.__confirmationTest.sent)).toBe(0);
  verify();
});

test('Versandfehler zeigt keinen Erfolg; erneuter Versand bleibt möglich', async ({page}) => {
  const verify = await openConfirmation(page, {mailError: 'auth/network-request-failed'});
  await login(page);
  await expect(page.getByRole('status')).toHaveText('Keine Verbindung zu Firebase. Bitte versuche es erneut.');
  await expect(page.locator('#resend')).toBeEnabled();
  expect(await page.evaluate(() => window.__confirmationTest.sent)).toBe(0);
  await page.evaluate(() => { window.__confirmationTest.mailError = null; });
  await page.locator('#resend').click();
  await expect(page.getByRole('status')).toContainText('Mail gesendet.');
  expect(await page.evaluate(() => window.__confirmationTest.sent)).toBe(1);
  verify();
});

test('Bereits bestätigtes Konto erhält keine weitere Mail; Reload beendet die Sitzung', async ({page}) => {
  const verify = await openConfirmation(page, {verified: true});
  await login(page);
  await expect(page.getByRole('status')).toHaveText('Deine E-Mail-Adresse ist bereits bestätigt.');
  await expect(page.locator('#resend')).toBeHidden();
  expect(await page.evaluate(() => window.__confirmationTest.sent)).toBe(0);
  await page.reload();
  await expect(page.locator('#confirmation-login')).toBeVisible();
  await expect(page.locator('#login')).toBeEnabled();
  expect(await page.evaluate(() => ({local: localStorage.length, session: sessionStorage.length}))).toEqual({local:0, session:0});
  verify();
});

test('Fehler bei Statusprüfung wird nicht als Bestätigung angezeigt', async ({page}) => {
  const verify = await openConfirmation(page, {reloadError: 'auth/user-token-expired'});
  await login(page);
  await page.locator('#check').click();
  await expect(page.getByRole('status')).toHaveText('Bitte melde dich über „Anderes Konto“ erneut an.');
  await expect(page.locator('#check')).toBeVisible();
  verify();
});

test('Schmale und flache Fenster bleiben bedienbar; Tastaturreihenfolge stimmt', async ({page}) => {
  const verify = await openConfirmation(page);
  await page.locator('#email').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#password')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#login')).toBeFocused();
  for (const size of [{width:320,height:568}, {width:844,height:390}, {width:1920,height:1080}]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('#login')).toBeInViewport();
  }
  verify();
});
