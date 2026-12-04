// Transport der Hörercharts: Firebase-Callables oder lokale Vorschau-Endpunkte, einheitliche Fehlertexte.
import { usesFirebaseEmulator, usesProductionPreview } from './firebase-environment.js';

const CALLABLES = { '/recent': 'getRecentSongRatings', '/vote': 'submitSongRating', '/months': 'getSongRatingMonths',
  '/report': 'getMonthlySongRatings', '/settings': 'getSongRatingSettings', '/visibility': 'setSongRatingVisibility' };
const UNAVAILABLE = 'Die Chartstürmer sind gerade nicht erreichbar. Bitte versuche es erneut.';

export function chartsEnvironment() {
  const local = location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname) && location.port === '18765';
  return { local, layoutPreview: local && !usesFirebaseEmulator && !usesProductionPreview,
    firebaseMode: usesFirebaseEmulator || usesProductionPreview || !local };
}

// onClient erhält den verbundenen Firebase-Client, damit die Anmeldebeobachtung beim Aufrufer bleibt.
export function createChartsTransport({ local, firebaseMode, onClient }) {
  async function request(resource, data) {
    if (firebaseMode) {
      try {
        const { getRadioFirebaseClient } = await import('./firebase-client.js');
        const client = await getRadioFirebaseClient();
        if (!client) throw new Error('unavailable');
        onClient(client);
        const url = new URL(resource, 'https://preview.invalid/');
        const callable = CALLABLES[url.pathname];
        if (!callable) throw new Error('unavailable');
        if (url.pathname === '/vote') await client.ensureAnonymousUser();
        return (await client.callable(callable, url.pathname === '/settings' ? { timeout: 10000 } : undefined)(data || (url.pathname === '/report' ? { month: url.searchParams.get('month') } : {}))).data;
      }
      catch (error) {
        if (error.code?.includes('permission-denied')) throw new Error('Nicht berechtigt.');
        if (['functions/invalid-argument', 'functions/failed-precondition', 'functions/resource-exhausted', 'functions/already-exists'].includes(error.code)) throw new Error(error.message);
        throw new Error(UNAVAILABLE);
      }
    }
    if (!local) throw new Error(UNAVAILABLE);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`/preview/listener-charts/${resource}`, { cache: 'no-store', credentials: 'same-origin',
        signal: controller.signal, ...(data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
      const value = await response.json();
      if (!response.ok) throw new Error(response.status >= 500
        ? (data ? 'Die Änderung konnte nicht gespeichert werden.' : UNAVAILABLE)
        : value.error || 'Die Bewertung konnte nicht gespeichert werden.');
      return value;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('Die Antwort dauert zu lange. Bitte erneut versuchen.');
      if (error instanceof TypeError || error instanceof SyntaxError) throw new Error('Die Chartstürmer sind gerade nicht erreichbar. Bitte erneut versuchen.');
      throw error;
    } finally { clearTimeout(timeout); }
  }
  return { request };
}
