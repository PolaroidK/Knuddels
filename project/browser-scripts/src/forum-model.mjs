// Kleine, gemeinsam geprüfte Verträge ohne Zugriff auf das Forum oder Nutzerdaten.
export function createForumModel() {
  const idPattern = /^[1-9][0-9]{0,14}$/;
  const fold = text => String(text ?? '').normalize('NFC').toLocaleLowerCase('de');
  function topicId(value, base) {
    try {
      const url = new URL(value, base);
      if (url.origin !== new URL(base).origin || url.pathname !== '/ubbthreads.php' || url.searchParams.get('ubb') !== 'showflat') return null;
      const number = url.searchParams.get('Number');
      return idPattern.test(number ?? '') ? number : null;
    } catch { return null; }
  }
  function flags(images, classes = '') {
    let unread = null;
    let announcement = /(?:^|\s)announce_css(?:\s|$)/.test(classes);
    let pinned = /(?:^|\s)sticky_css(?:\s|$)/.test(classes);
    let locked = false;
    for (const image of images) {
      const label = fold((image.title || '') + ' ' + (image.alt || '')).trim();
      const name = String(image.src || '').split(/[/?#]/).filter(Boolean).at(-1) || '';
      if (/ankündigung/.test(label) || name === 'announce.gif') announcement = true;
      if (/angepinntes thema/.test(label) || /^(?:super)?sticky\.gif$/.test(name)) pinned = true;
      if (/gesperrt|geschlossen/.test(label) || /^lock(?:new)?\.gif$/.test(name)) locked = true;
      if (/keine neuen beiträge/.test(label) || /^(?:nonewfolder|nonewposts)\.gif$/.test(name)) unread = unread ?? false;
      else if (/\bneue(?:r|n)? beitr[aä]g(?:e)?\b/.test(label) || /^(?:newfolder|newposts|locknew)\.gif$/.test(name)) unread = true;
    }
    return { unread, announcement, pinned, locked };
  }
  function date(text) {
    const match = String(text).match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
    if (!match) return null;
    const [, d, m, y, h, min, s = '0'] = match;
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    const value = new Date(year, Number(m) - 1, Number(d), Number(h), Number(min), Number(s));
    return value.getFullYear() === year && value.getMonth() === Number(m) - 1 && value.getDate() === Number(d)
      && value.getHours() === Number(h) && value.getMinutes() === Number(min) && value.getSeconds() === Number(s) ? value.getTime() : null;
  }
  function settings(input) {
    const fallback = { version: 1, theme: 'system', bookmarks: [], important: [], importantPosts: [], titles: {}, roots: {} };
    try {
      const value = typeof input === 'string' ? JSON.parse(input) : input;
      if (!value || value.version !== 1 || !['system', 'light', 'dark'].includes(value.theme)
          || !Array.isArray(value.bookmarks) || value.bookmarks.length > 500
          || value.bookmarks.some(id => typeof id !== 'string' || !idPattern.test(id))) return fallback;
      for (const key of ['important', 'importantPosts']) if (value[key] !== undefined && (!Array.isArray(value[key]) || value[key].length > 500 || value[key].some(id => typeof id !== 'string' || !idPattern.test(id)))) return fallback;
      const marked = new Set([...value.bookmarks, ...(value.important || []), ...(value.importantPosts || [])]);
      const titles = Object.fromEntries(Object.entries(value.titles && typeof value.titles === 'object' && !Array.isArray(value.titles) ? value.titles : {})
        .filter(([id, title]) => marked.has(id) && typeof title === 'string' && title.trim() && title.length <= 240).slice(0, 1500));
      const roots = Object.fromEntries(Object.entries(value.roots && typeof value.roots === 'object' && !Array.isArray(value.roots) ? value.roots : {}).filter(([key,id])=>idPattern.test(key)&&typeof id==='string'&&idPattern.test(id)).slice(-500));
      return { version: 1, theme: value.theme, bookmarks: [...new Set(value.bookmarks)], important: [...new Set(value.important || [])], importantPosts: [...new Set(value.importantPosts || [])], titles, roots };
    } catch { return fallback; }
  }
  // Nur eigene Änderungen seit dem letzten Abgleich auf den gespeicherten
  // Stand anwenden, damit andere offene Tabs ihre Markierungen behalten.
  function merge(base, mine, stored) {
    const result = { ...stored, theme: mine.theme === base.theme ? stored.theme : mine.theme,
      titles: { ...stored.titles, ...mine.titles }, roots: { ...stored.roots, ...mine.roots } };
    for (const key of ['bookmarks', 'important', 'importantPosts']) {
      const kept = stored[key].filter(id => mine[key].includes(id) || !base[key].includes(id));
      const added = mine[key].filter(id => !base[key].includes(id) && !kept.includes(id));
      result[key] = [...kept, ...added].slice(0, 500);
    }
    return settings(result);
  }
  function color(value) {
    const match = String(value).match(/^(rgba?\(|color\(srgb\s+)([^)]+)\)$/i);
    if (!match) return null;
    const srgb = match[1].toLowerCase().startsWith('color');
    const parts = match[2].trim().split(/[\s,\/]+/);
    if (parts.length < 3 || parts.length > 4) return null;
    if (parts.some(part => !/^\d*\.?\d+%?$/.test(part))) return null;
    const result = parts.map((part, index) => Number.parseFloat(part) * (index === 3
      ? (part.endsWith('%') ? .01 : 1)
      : (part.endsWith('%') ? 2.55 : srgb ? 255 : 1)));
    if (result.some((part, index) => !Number.isFinite(part) || part < 0 || part > (index === 3 ? 1 : 255))) return null;
    return [result[0], result[1], result[2], result[3] ?? 1];
  }
  function over(ink, paper) {
    return ink.slice(0, 3).map((channel, index) => channel * ink[3] + paper[index] * (1 - ink[3])).concat(1);
  }
  function contrast(ink, paper) {
    const luminance = rgb => rgb.slice(0, 3).map(channel => channel / 255).map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
      .reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
    const a = luminance(over(ink, paper)), b = luminance(paper);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }
  const priorityRank = (flags, ownImportant) => (ownImportant ? 100 : 0) + (flags.unread === true ? 30 : 0) + (flags.announcement ? 20 : flags.pinned ? 10 : 0);
  return { fold, topicId, flags, date, settings, merge, color, over, contrast, priorityRank };
}
