'use strict';
// Vorhandene CLI-Anmeldung nur im Speicher verwenden; keine Tokens/SDK-Rohfehler protokollieren.
const path = require('node:path');
const { createRequire } = require('node:module');
const C = require('../firebase/functions/studio-contract');
const admin = createRequire(path.resolve(__dirname, '../firebase/functions-publish/package.json'));
const fail = code => { throw Object.assign(new Error(code), { code }); };
async function verifyCentralOwner(db, auth, email) {
  const owner = (await db.doc('permissionManagement/config').get()).data();
  let user;
  try { user = await auth.getUserByEmail(email); } catch { fail('operator_owner_unverified'); }
  if (owner?.version !== 1 || owner.ownerUid !== user.uid || user.disabled || !user.emailVerified) fail('operator_owner_unverified');
}
async function connectProduction(expectedEmail) {
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
      || process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_TOKEN) fail('ambiguous_credentials');
  const logger = require('firebase-tools/lib/logger').logger; logger.silent = true;
  const cliAuth = require('firebase-tools/lib/auth');
  const api = require('firebase-tools/lib/api');
  api.setScopes(['https://www.googleapis.com/auth/cloud-platform']);
  const account = expectedEmail ? cliAuth.getAllAccounts().find(x => x.user.email === expectedEmail)
    : cliAuth.getProjectDefaultAccount(path.resolve(__dirname, '../firebase'));
  if (!account?.tokens?.refresh_token || !account.user?.email) fail('operator_login_required');
  async function token() {
    const value = await cliAuth.getAccessToken(account.tokens.refresh_token, api.getScopes());
    if (!value?.access_token || value.access_token === account.tokens.refresh_token) fail('operator_login_required');
    return value;
  }
  const getToken = async () => (await token()).access_token;
  async function request(url, { method = 'GET', body } = {}) {
    // Ausschließlich fest vorgegebene Google-Verwaltungs-APIs. Keine Cloud-Function-/Hosting-Aufrufe.
    const allowed = ['openidconnect.googleapis.com', 'cloudresourcemanager.googleapis.com', 'firestore.googleapis.com',
      'cloudfunctions.googleapis.com', 'firebaserules.googleapis.com', 'firebasehosting.googleapis.com', 'logging.googleapis.com'];
    const target = new URL(url);
    if (target.protocol !== 'https:' || !allowed.includes(target.hostname)) fail('management_origin_rejected');
    const response = await fetch(target, { method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { authorization: 'Bearer ' + await getToken(), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    if (response.status === 404) return null;
    if (!response.ok) throw Object.assign(new Error('management_http_' + response.status), { code: 'management_http_' + response.status });
    return response.json();
  }
  const identity = await request('https://openidconnect.googleapis.com/v1/userinfo');
  if (!identity?.sub || identity.email_verified !== true || identity.email !== account.user.email
      || expectedEmail && identity.email !== expectedEmail) fail('operator_identity_mismatch');
  const projectId = 'radio-mischwerk';
  const project = await request('https://cloudresourcemanager.googleapis.com/v1/projects/' + projectId);
  if (project?.projectId !== projectId || project.lifecycleState !== 'ACTIVE' || String(project.projectNumber) !== '164723186428') fail('project_identity_mismatch');
  const { initializeApp, deleteApp } = admin('firebase-admin/app');
  const { Firestore, Timestamp } = admin('@google-cloud/firestore');
  const { GoogleAuth, UserRefreshClient } = admin('google-auth-library');
  const { getAuth } = admin('firebase-admin/auth');
  const app = initializeApp({ projectId, credential: { getAccessToken: async () => ({ access_token: await getToken(), expires_in: 300 }) } },
    'studio-production-operator-' + require('node:crypto').randomUUID());
  const googleAuth = new GoogleAuth({ projectId, authClient: new UserRefreshClient({
    clientId: api.clientId(), clientSecret: api.clientSecret(), refreshToken: account.tokens.refresh_token }) });
  const db = new Firestore({ projectId, databaseId: '(default)', auth: googleAuth });
  const auth = getAuth(app);
  const actor = { projectId, projectNumber: String(project.projectNumber), databaseId: '(default)', environment: 'production',
    principalHash: C.hash('google:' + identity.sub), email: identity.email };
  async function readSourceArchive(functionId) {
    if (!require('./studio-operator-inventory.cjs').REQUIRED_FUNCTIONS.includes(functionId)) fail('source_function_rejected');
    const metadata = await request(`https://cloudfunctions.googleapis.com/v2/projects/${projectId}/locations/europe-west3/functions/${functionId}`);
    const source = metadata?.buildConfig?.sourceProvenance?.resolvedStorageSource ?? metadata?.buildConfig?.source?.storageSource;
    if (!source?.bucket?.startsWith('gcf-v2-sources-' + actor.projectNumber + '-') || !source.object || !source.generation) fail('source_archive_unverified');
    const url = new URL(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(source.bucket)}/o/${encodeURIComponent(source.object)}`);
    url.searchParams.set('alt', 'media'); url.searchParams.set('generation', source.generation);
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer ' + await getToken() } });
    if (!response.ok) fail('source_archive_unavailable');
    const parts = []; let bytes = 0;
    for await (const part of response.body) { bytes += part.length; if (bytes > 16 * 1024 * 1024) fail('source_archive_too_large'); parts.push(part); }
    return { metadata, bytes: Buffer.concat(parts) };
  }
  async function assertWriter({ intent, delegation, sourceDigest } = {}) {
    // testIamPermissions ist eine rein lesende Berechtigungsabfrage, keine Datenänderung.
    const required = ['datastore.entities.get', 'datastore.entities.list', 'datastore.entities.create',
      'datastore.entities.update', 'datastore.entities.delete'];
    const permissions = await request('https://cloudresourcemanager.googleapis.com/v1/projects/' + projectId + ':testIamPermissions',
      { method: 'POST', body: { permissions: required } });
    if (!required.every(x => permissions?.permissions?.includes(x))) fail('operator_iam_denied');
    if (delegation) return require('./studio-operator-approval.cjs').verifyDelegation(delegation, actor, intent, sourceDigest);
    await verifyCentralOwner(db, auth, identity.email);
    return { authorization: 'central_owner' };
  }
  return { db, Timestamp, actor, request, assertWriter, readSourceArchive,
    close: async () => { await db.terminate(); await deleteApp(app); } };
}
module.exports = { connectProduction, verifyCentralOwner };
