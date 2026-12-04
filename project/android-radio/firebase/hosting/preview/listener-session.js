// Nur ausdrückliche Höreraktionen benötigen eine Kennung. Firebase verwaltet ihre Speicherung.
export function createListenerSession({ auth, signInAnonymously, signOut, runExclusive = action => action() }) {
  let pending;
  async function authenticate() {
    await auth.authStateReady();
    let user = auth.currentUser;
    if (user?.isAnonymous) {
      try { await user.getIdToken(true); }
      catch (error) {
        if (!['auth/user-not-found', 'auth/user-token-expired', 'auth/invalid-user-token'].includes(error.code)) throw error;
        // Eine bereinigte Gastsitzung darf neu beginnen; E-Mail-Konten niemals ersetzen.
        if (auth.currentUser === user) await signOut(auth);
      }
      user = auth.currentUser;
    }
    return user || (await signInAnonymously(auth)).user;
  }
  return () => {
    if (!pending) pending = Promise.resolve().then(() => runExclusive(authenticate)).finally(() => { pending = undefined; });
    return pending;
  };
}
