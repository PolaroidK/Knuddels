const assert = require('node:assert/strict');
const { listenerCleanupStore, createListenerAccountCleanup } = require('../firebase/functions/listener-account-cleanup');

exports.check = async ({ auth, db, Timestamp }) => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST ||
      !process.env.GCLOUD_PROJECT?.startsWith('demo-')) throw new Error('Diese Prüfung benötigt ausschließlich Demo-Emulatoren.');
  const clock = Date.now(), expired = Timestamp.fromMillis(clock - 1000);
  const before = (await db.collection('listenerChartMonths').get()).docs;
  const aggregates = new Map();
  for (const month of before) aggregates.set(month.id, (await month.ref.collection('songs').get()).docs.map(doc => ({id:doc.id,...doc.data()})));
  for (const uid of ['unused-guest','old-wish','active-wish','unknown-profile']) await auth.createUser({uid});
  await db.doc('users/unknown-profile/private/keep').set({private:true});
  await db.doc('users/old-wish/wishStatuses/expired').set({state:'done',expiresAt:expired});
  await db.doc('wishOwners/expired').set({uid:'old-wish',state:'done',expiresAt:expired});
  // Selbst ein falscher Ablaufstempel darf keinen noch aktiven Wunsch entfernen.
  await db.doc('users/active-wish/wishStatuses/active').set({state:'queued',expiresAt:expired});
  await db.doc('wishOwners/active').set({uid:'active-wish',state:'queued',expiresAt:expired});
  const cleanup = createListenerAccountCleanup({auth,store:listenerCleanupStore(db,Timestamp),now:()=>clock+40*86400000});
  const planned = await cleanup();
  assert.equal(planned.eligible,1); // Der abgelaufene Wunsch schützt im reinen Probelauf noch seine Kennung.
  assert.equal((await auth.getUser('unused-guest')).uid,'unused-guest');
  assert.equal((await db.doc('wishOwners/expired').get()).exists,true);
  const result = await cleanup({apply:true});
  assert.equal(result.deleted,2);assert.equal(result.expiredWishes,1);
  for (const uid of ['unused-guest','old-wish']) await assert.rejects(auth.getUser(uid),error=>error.code==='auth/user-not-found');
  for (const uid of ['active-wish','unknown-profile','test-admin','test-scheduleEditor']) assert.equal((await auth.getUser(uid)).uid,uid);
  assert.equal((await db.doc('wishOwners/expired').get()).exists,false);
  assert.equal((await db.doc('users/old-wish/wishStatuses/expired').get()).exists,false);
  assert.equal((await db.doc('users/active-wish/wishStatuses/active').get()).exists,true);
  for (const month of before) assert.deepEqual((await month.ref.collection('songs').get()).docs.map(doc=>({id:doc.id,...doc.data()})),aggregates.get(month.id));
  assert.equal((await cleanup({apply:true})).deleted,0);
  console.log('Echte Auth-/Firestore-Bereinigung bestanden: Vorschau, Frist, Profile, aktive Wünsche, Stimmen und Wiederholung.');
};
