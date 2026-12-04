// Lokaler Speicher der Scriptverwaltung mit Schutz anderer offener Tabs.

// Einstellungen liegen im lokalen Speicher der Scriptverwaltung. Vorhandene
// Website-Einstellungen werden beim ersten Lesen übernommen und dort entfernt.
export const settingStorage = {
  seen: new Map(),
  // Zuletzt in diesem Tab gelesener oder geschriebener Wert.
  lastSeen(key) { return this.seen.get(key) ?? null; },
  // Unveränderte Werte nicht über Änderungen anderer offener Tabs schreiben.
  setChanged(key, value) {
    if(this.lastSeen(key) !== String(value)) this.setItem(key, value);
  },
  getItem(key) {
    var value = this.read(key);
    this.seen.set(key, value);
    return value;
  },
  read(key) {
    var value = GM_getValue('admincall.settings.' + key, null);
    // Frühere unvollständige Importe konnten fehlende Werte als Text speichern.
    if(value === 'undefined' || value === 'NaN') value = null;
    if(value === null) {
      value = localStorage.getItem(key);
      if(value !== null) this.setItem(key, value);
    } else localStorage.removeItem(key);
    return value;
  },
  setItem(key, value) {
    GM_setValue('admincall.settings.' + key, String(value));
    this.seen.set(key, String(value));
    localStorage.removeItem(key);
  },
  removeItem(key) {
    GM_setValue('admincall.settings.' + key, null);
    this.seen.delete(key);
    localStorage.removeItem(key);
  }
};
