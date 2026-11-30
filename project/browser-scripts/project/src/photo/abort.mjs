// Einheitlicher Abbruch laufender Vorgänge.
export const abortError = () => Object.assign(new Error('Prüfung abgebrochen.'), { name: 'AbortError' });
