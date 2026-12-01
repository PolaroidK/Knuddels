// Zustand der öffentlichen Songliste und Prüfung der Serverantwort; keine Darstellung, kein Netzwerk.
export function checkedRecent(data) {
  if (!data || !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month || '') || !Array.isArray(data.songs) || data.songs.length > 10 ||
      data.songs.some(song => !song || !/^[a-f0-9]{64}$/.test(song.id || '') || typeof song.title !== 'string' || !song.title.trim() ||
        typeof song.artist !== 'string' || !Number.isInteger(song.stars) || song.stars < 0 || song.stars > 5) ||
      new Set(data.songs.map(song => song.id)).size !== data.songs.length) {
    throw new Error('Die Songliste konnte nicht geladen werden. Bitte versuche es erneut.');
  }
  return data;
}

export function createChartsState() {
  return {
    currentMonth: '', songs: [], available: false, loading: false,
    recentVersion: 0, recentRequest: 0, recentStarted: false, accountVersion: 0,
    // Laufende Speicherungen, deren Aufträge, Rückmeldungen je Song und Zeigervorschau.
    busy: new Set(), pending: new Map(), notices: new Map(), hovered: new Map(),
  };
}

// Ein Kontowechsel verwirft alle Stände des vorherigen Kontos.
export function resetForAccount(state) {
  state.accountVersion++; state.recentVersion++; state.recentRequest++;
  state.loading = false; state.recentStarted = false; state.available = false; state.currentMonth = ''; state.songs = [];
  state.busy.clear(); state.pending.clear(); state.notices.clear(); state.hovered.clear();
}
