// Gemeinsame Sichtbarkeit des Chartstürmer-Reiters: Abruf, Firestore-Listener, Browsercache und Schalter.
import { allowsBrowserEditing } from './firebase-environment.js';

export function createChartsVisibility({ elements, request, firebaseMode, mayView, mayManage, onConfirmed }) {
  const { page, navigationLink, visibilityControls, visibilityInput, visibilityStatus, visibilityRetry } = elements;
  // Früher synchroner Navigationscache aus navigation-bootstrap.js.
  const visibilityCache = window.radioNavigationBootstrap;
  let chartsVisible = visibilityCache?.visible === true, settingsLoaded = false, settingsLoading = false, visibilitySaving = false, settingsVersion = 0;
  let visibilityListener = null, visibilityConnecting = false;

  function apply() {
    const isAdmin = mayView() || mayManage();
    navigationLink.hidden = !(isAdmin || chartsVisible);
    document.documentElement.dataset.chartsVisible = String(isAdmin || chartsVisible);
    visibilityControls.hidden = !mayManage() || !allowsBrowserEditing;
    visibilityInput.checked = chartsVisible;
    visibilityInput.disabled = !allowsBrowserEditing || !settingsLoaded || visibilitySaving;
    if (settingsLoaded && !chartsVisible && !isAdmin && !page.hidden) location.hash = 'start';
  }
  function remember() { try { const value = JSON.stringify({ version: 1, visible: chartsVisible }); if (localStorage.getItem(visibilityCache.key) !== value) localStorage.setItem(visibilityCache.key, value); } catch { /* Der bestätigte Stand bleibt auch ohne Browserspeicher wirksam. */ } }
  function receive(visible) {
    chartsVisible = visible; settingsLoaded = true; remember(); apply(); document.documentElement.dataset.navigationReady = 'true'; document.body.inert = false;
    visibilityRetry.hidden = true; if (visibilityStatus.dataset.error) { visibilityStatus.textContent = ''; delete visibilityStatus.dataset.error; }
    onConfirmed();
  }
  async function connect() {
    if (!firebaseMode || visibilityListener || visibilityConnecting || document.hidden) return; visibilityConnecting = true;
    try {
      const { getRadioFirebaseClient } = await import('./firebase-client.js'); const client = await getRadioFirebaseClient(); if (!client) return; const { doc, onSnapshot } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js');
      visibilityListener = onSnapshot(doc(client.db, 'listenerChartSettings', 'homepage'), snapshot => { if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) return; const visible = snapshot.exists() ? snapshot.data().visible : true; if (typeof visible !== 'boolean') return; settingsVersion++; receive(visible); }, () => { visibilityListener?.(); visibilityListener = null; });
    } catch { /* Der bestehende Callable-Abgleich bleibt aktiv. */ } finally { visibilityConnecting = false; }
  }
  function disconnect() { visibilityListener?.(); visibilityListener = null; }
  async function load() {
    if (settingsLoading || visibilitySaving) return;
    settingsLoading = true;
    const version = ++settingsVersion;
    try {
      const data = await request('settings');
      if (version !== settingsVersion) return;
      if (typeof data.visible !== 'boolean') throw new Error('Die Sichtbarkeit konnte nicht gelesen werden.');
      receive(data.visible);
      visibilityRetry.hidden = true;
      if (visibilityStatus.dataset.error) { visibilityStatus.textContent = ''; delete visibilityStatus.dataset.error; }
      apply();
      onConfirmed();
    } catch (error) {
      if (version !== settingsVersion) return;
      visibilityStatus.textContent = error.message;
      visibilityStatus.dataset.error = 'true';
      visibilityRetry.hidden = false;
      if (!settingsLoaded) { chartsVisible = false; apply(); }
      document.documentElement.dataset.navigationReady = 'true';
      document.body.inert = false;
    } finally { settingsLoading = false; }
  }
  function bind() {
    visibilityInput.addEventListener('change', async () => {
      if (!allowsBrowserEditing || !mayManage() || !settingsLoaded || visibilitySaving) { apply(); return; }
      const target = visibilityInput.checked;
      settingsVersion++;
      visibilitySaving = true; visibilityInput.disabled = true; visibilityStatus.textContent = 'Wird gespeichert …';
      try {
        const result = await request('visibility', { visible: target });
        if (!result.saved || result.visible !== target) throw new Error('Die Änderung wurde nicht bestätigt.');
        receive(result.visible);
        delete visibilityStatus.dataset.error;
        visibilityStatus.textContent = target ? 'Reiter für Besucher sichtbar.' : 'Reiter für Besucher ausgeblendet.';
        visibilityRetry.hidden = true;
      } catch (error) { visibilityStatus.textContent = error.message; }
      finally { visibilitySaving = false; apply(); }
    });
    visibilityRetry.addEventListener('click', load);
    window.addEventListener('storage', event => { if (event.key !== visibilityCache?.key) return; try { const data = JSON.parse(event.newValue); if (data.version === 1 && typeof data.visible === 'boolean') { settingsVersion++; receive(data.visible); } } catch { /* Ein fremder Cache ist kein bestätigter Stand. */ } });
  }
  return { apply, load, connect, disconnect, bind, isVisible: () => chartsVisible, isLoaded: () => settingsLoaded };
}
