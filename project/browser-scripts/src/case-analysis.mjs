// Ein gemeinsamer Vertrag für Admincall und EMS. Keine Speicherung von Falldaten.
export function createCaseAnalysis() {
  const normalize = value => String(value ?? '').replace(/\u00a0/g, ' ').normalize('NFC').trim().toLocaleLowerCase('de-DE');
  const normalizeEmail = value => {
    const raw = String(value ?? '').normalize('NFC').trim();
    // Verschleierte Suchkennungen sind keine frei normalisierbaren E-Mail-Adressen.
    return /^e\s*:/i.test(raw) || /^[^@]*\//.test(raw) ? raw.replace(/^e\s*:\s*/i, 'e:') : normalize(raw);
  };
  const compact = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const reportId = value => /^\*?\d+(?:\.\d{3})*$/.test(String(value ?? '').trim()) ? String(value).replace(/\D/g, '') : '';
  const isAe = text => /\[AntiExtreme\]|\[AET\]|\b(?:AE|AET)[-\s]relevant(?:e[rmns]?)?\b|Extremistische\s+Aussage\s+melden/i.test(text || '');
  const abortError = () => Object.assign(new Error('Auswertung abgebrochen.'), { name: 'AbortError' });
  const checkAbort = signal => { if (signal?.aborted) throw abortError(); };
  const pagingKeys = new Set(['page', 'start', 'offset']);
  const text = element => compact(element?.textContent);
  const nickText = element => String(element?.textContent ?? '').trim();
  const nodes = (element, selector) => Array.from(element?.querySelectorAll(selector) || []);
  // Native Suchlinks verwenden teils Windows-1252 statt UTF-8. Nur an der
  // URL-Grenze dekodieren; für weitere Abrufe die ursprünglichen Bytes erhalten.
  function searchComponent(value) {
    const raw = value.replaceAll('+', ' ');
    try { return decodeURIComponent(raw); }
    catch {
      return raw.replace(/(?:%[a-f0-9]{2})+/gi, encoded => {
        const bytes = Uint8Array.from(encoded.match(/%([a-f0-9]{2})/gi), byte => parseInt(byte.slice(1), 16));
        try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
        catch { return new TextDecoder('windows-1252').decode(bytes); }
      });
    }
  }
  function searchEntries(url) {
    return new URL(url).search.slice(1).split('&').filter(Boolean).map(raw => {
      const index = raw.indexOf('='), key = index < 0 ? raw : raw.slice(0, index);
      return { raw, key: searchComponent(key), value: searchComponent(index < 0 ? '' : raw.slice(index + 1)) };
    });
  }
  const searchValue = (url, key) => searchEntries(url).find(entry => entry.key === key)?.value ?? '';
  function setSearchEntries(url, entries) {
    url.search = entries.slice().sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0).map(entry => entry.raw).join('&');
    return url;
  }
  const excluded = element => {
    if (element.closest?.('.log, .commentOutput, .admincomments, textarea, .modal, script, style')) return true;
    for (let parent = element.parentElement; parent && parent.id !== 'content'; parent = parent.parentElement) {
      const label = Array.from(parent.children).find(child => child.matches('b, strong') && /^Admincomments\s*:/i.test(text(child)));
      if (label && (label.contains(element) || (label.compareDocumentPosition(element) & 4))) return true;
    }
    return false;
  };

  function dateValue(value) {
    const raw = String(value ?? '');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(raw)) {
      if (!dateValue(raw.slice(0, 10))) return null;
      const instant = new Date(raw);
      if (!Number.isFinite(instant.getTime())) return null;
      return dateValue(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant));
    }
    const dates = raw.match(/\b\d{4}-\d{2}-\d{2}|\b\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})\b/g) || [];
    if (new Set(dates).size > 1) return null;
    const iso = raw.match(/\b(\d{4})-(\d{2})-(\d{2})(?:\b|T)/);
    const de = String(value ?? '').match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\b/);
    if (!iso && !de) return null;
    const [year, month, day] = iso ? [+iso[1], +iso[2], +iso[3]] : [de[3].length === 2 ? +de[3] + (+de[3] >= 70 ? 1900 : 2000) : +de[3], +de[2], +de[1]];
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (year < 1970 || (year === 1970 && month === 1 && day === 1) || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return null;
    return { year, iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
  }

  function field(scope, expression, preserve = false, profileValue = false) {
    const value = element => {
      if (!profileValue) return preserve ? nickText(element) : text(element);
      // Native Info-Werte enthalten darunter aufklappbare E-Mail-/Zusatzfelder.
      const copy = element.cloneNode(true);
      nodes(copy, 'div, p, table, a, button').forEach(node => node.remove());
      return text(copy);
    };
    for (const element of nodes(scope, 'h3, h4, b, strong, dt, th, td, div, p, label')) {
      if (excluded(element)) continue;
      const raw = Array.from(element.childNodes).filter(node => node.nodeType === 3).map(node => node.textContent).join(' ');
      const direct = preserve ? raw.trim() : compact(raw);
      const match = direct.match(expression);
      if (!match) continue;
      if (match[1]) return preserve ? match[1].trim() : compact(match[1]);
      const fullMatch = value(element).match(expression);
      if (fullMatch?.[1]) return preserve ? fullMatch[1].trim() : compact(fullMatch[1]);
      // Native Beschriftungen stehen auch direkt vor Text und Inline-Elementen.
      let inline = '';
      for (let next = element.nextSibling; next; next = next.nextSibling) {
        if (next.nodeType === 1 && /^(?:BR|B|STRONG|DT|DD|TH|TD|DIV|P|LABEL|SCRIPT|STYLE)$/.test(next.tagName)) break;
        inline += next.textContent;
      }
      if (compact(inline)) return preserve ? inline.trim() : compact(inline);
      const next = element.nextElementSibling || element.parentElement?.nextElementSibling;
      if (next) return value(next);
    }
    return '';
  }

  function safeUrl(value, base, page) {
    try {
      const url = new URL(value, base), origin = new URL(base);
      if (url.origin !== origin.origin || url.username || url.password || !/^https:$/.test(url.protocol)) return null;
      if (!new RegExp('/ac/' + (page === 'search' ? 'ac_search' : 'ac_(?:view|edit)case') + '\\.pl$').test(url.pathname)) return null;
      url.hash = '';
      return url;
    } catch { return null; }
  }

  function profileBlocks(scope) {
    // Die nativen Profilabschnitte liegen zwischen hr-Elementen. Die eigene
    // Kopie wird gruppiert, ohne die echte Seite oder fremde Nutzerdaten zu ändern.
    for (const hr of nodes(scope, 'hr')) {
      if (hr.closest('.memberWrapper, .memberDiv, [data-profile]')) continue;
      const siblings = [];
      for (let item = hr.nextSibling; item && !(item.nodeType === 1 && item.tagName === 'HR'); item = item.nextSibling) siblings.push(item);
      if (!siblings.length) continue;
      const wrapper = hr.ownerDocument.createElement('div');
      wrapper.setAttribute('data-profile', '');
      hr.after(wrapper);
      siblings.forEach(item => wrapper.append(item));
    }
    return nodes(scope, '.memberWrapper, .memberDiv, [data-profile]').filter(element => !element.parentElement?.closest('.memberWrapper, .memberDiv, [data-profile]'));
  }

  function readProfiles(document, base) {
    const copy = document.cloneNode(true);
    const content = copy.querySelector('#content') || copy;
    const result = [];
    let blocks = profileBlocks(content);
    if (!blocks.length) blocks = [content];
    for (const block of blocks) {
      if (excluded(block)) continue;
      const explicit = field(block, /^(?:Gemeldete\(r\)|Gemeldeter(?: Nick)?|Gemeldete|Beschuldigte\(r\))\s*:\s*(.*)$/i, true);
      if (!explicit && field(block, /^(?:Melder(?:\(in\))?|Meldende\(r\)|Beschwerdeführer(?:\(in\))?)\s*:\s*(.*)$/i)) continue;
      const red = nodes(block, '.userReported, [data-role="reported"], span[style]').filter(element => !excluded(element) && (element.matches('.userReported, [data-role="reported"]') || /color\s*:\s*(?:#900\b|#990000\b|rgb\(153,\s*0,\s*0\))/i.test(element.getAttribute('style'))));
      const colored = Array.from(new Set(red.map(nickText).filter(Boolean)));
      const nick = explicit ? (colored.length === 1 && normalize(compact(explicit)).startsWith(normalize(compact(colored[0]))) ? colored[0] : explicit) : colored.length === 1 ? colored[0] : '';
      // Ein roter Nick ohne eigene Profilangaben reicht nicht als Rollenbeleg.
      const hasProfile = /E\s*-?\s*Mail\s*:|Info\s*:/i.test(text(block));
      // Kopfzusammenfassungen und Bewertungsprotokolle wiederholen die Rolle,
      // enthalten aber kein eigenständiges Profil für den Suchabgleich.
      if (!nick || !hasProfile || colored.length > 1) continue;
      const emailLabel = nodes(block, 'b, strong, dt, div, td').find(element => /^E\s*-?\s*Mail\s*:\s*$/i.test(text(element)));
      let emailScope = emailLabel?.matches('b, strong') ? emailLabel.parentElement : emailLabel?.nextElementSibling;
      if (emailLabel?.nextElementSibling?.matches('a[href*="involvedemail"]')) emailScope = emailLabel.nextElementSibling;
      if (emailLabel && !text(emailScope).match(/@|keine vorhanden/i)) emailScope = emailLabel.nextElementSibling || emailScope;
      const emailLinks = (emailScope?.matches('a[href]') ? [emailScope] : nodes(emailScope || block, 'a[href]')).filter(link => /involvedemail=/.test(link.getAttribute('href')));
      const emails = new Map();
      for (const link of emailLinks) {
        const url = safeUrl(link.getAttribute('href'), base, 'search');
        if (!url || !searchValue(url, 'involvedemail')) continue;
        const value = searchValue(url, 'involvedemail');
        emails.set(normalizeEmail(value), { email: value, emailSearchUrl: url.href });
      }
      let email = '', emailSearchUrl = '';
      if (emails.size === 1) ({ email, emailSearchUrl } = Array.from(emails.values())[0]);
      else if (!emails.size) email = field(block, /^E\s*-?\s*Mail\s*:\s*(.*)$/i).match(/(?:e\s*:\s*)?[^\s|]+@[^\s|]+/i)?.[0] || '';
      const nickLinks = nodes(block, 'a[href]').map(link => safeUrl(link.getAttribute('href'), base, 'search'))
        .filter(url => url && normalize(searchValue(url, 'involvednick')) === normalize(nick));
      result.push({ role: 'reported', nick, email, emailSearchUrl, nickSearchUrl: nickLinks[0]?.href || '',
        info: field(block, /^Info\s*:\s*(.*)$/i, false, true), element: block });
    }
    // Kompakte native Kopfzeile ohne Profilkarte: Nick ist bekannt, E-Mail bleibt unbekannt.
    if (!result.length) {
      const nick = field(content, /^Gemeldet\s*:\s*(.*)$/i);
      if (nick) result.push({ role: 'reported', nick, email: '', emailSearchUrl: '', nickSearchUrl: '', info: '', element: content });
    }
    return result;
  }

  function selectReported(profiles, query = {}) {
    const matches = profiles.filter(profile => profile.role === 'reported'
      && (!query.nick || normalize(profile.nick) === normalize(query.nick))
      && (!query.email || normalizeEmail(profile.email) === normalizeEmail(query.email)));
    const unique = new Map(matches.map(profile => [normalize(profile.nick) + '\0' + normalizeEmail(profile.email), profile]));
    return unique.size === 1 ? Array.from(unique.values())[0] : null;
  }

  // Sichtbare Maßnahmen gehören zur Vorgeschichte, auch wenn ihre Detailseite
  // nicht mehr abrufbar ist. Sie sind kein Beleg für eine vollständige Zählung.
  function readAdminHistory(document, base, nick) {
    const profile = selectReported(readProfiles(document, base), { nick });
    if (!profile) return [];
    const notes = new Map();
    for (const label of nodes(profile.element, 'b, strong')) {
      if (!/^Admincomments\s*:/i.test(text(label))) continue;
      for (const entry of Array.from(label.parentElement.children).filter(element => element.matches('div, p, li'))) {
        const copy = entry.cloneNode(true);
        nodes(copy, 'br').forEach(br => br.replaceWith('\n'));
        const value = copy.textContent.split(/\r?\n/).map(compact).filter(Boolean).join('\n');
        // Die native Datums-Kopfzeile unterscheidet Einträge von Filter-/UI-Blöcken.
        if (!/\(\d{1,2}\.\d{1,2}\.\d{4},\s*\d{1,2}:\d{2}/.test(value) || !isAe(value)) continue;
        const ids = Array.from(value.matchAll(/\*(\d+(?:\.\d{3})*)/g), match => reportId(match[1]));
        const formatted = value.replace(/^(.*?:)\s*\((\d{1,2}\.\d{1,2}\.\d{4}),\s*\d{1,2}:\d{2}(?::\d{2})?\)\s*(?:\[[^\]\r\n]+\]\s*)+/, '$1 ($2) ')
          .replace(/(gesperrt!)\s*\(bis\s+[^)]+\)/gi, '$1');
        notes.set(value, { text: compact(formatted), ids });
      }
    }
    return Array.from(notes.values());
  }

  function judgement(scope, nick, soleReported) {
    const states = new Set();
    const pattern = new RegExp('^' + normalize(nick).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*(Schuldig|Unschuldig|Berechtigt|Unberechtigt|Offen)\\b', 'i');
    const state = value => /^(?:1|schuldig|berechtigt|justified)$/i.test(compact(value)) ? 'justified'
      : /^(?:2|unschuldig|unberechtigt|unjustified)$/i.test(compact(value)) ? 'unjustified' : 'unknown';
    for (const element of nodes(scope, '[data-judgement], div, p, td, li, h3, h4')) {
      if (excluded(element) || element.querySelector('.log, .admincomments, .commentOutput')) continue;
      const value = normalize(element.textContent);
      const match = value.match(pattern);
      if (match && value.length < nick.length + 90) states.add(state(match[1]));
      if (element.hasAttribute('data-judgement') && normalize(element.getAttribute('data-nick')) === normalize(nick)) states.add(state(element.getAttribute('data-judgement')));
    }
    const culpritInputs = nodes(scope, 'select[name^="judgeculprit"], input[name^="judgeculprit"]:checked');
    for (const input of culpritInputs) {
      const assigned = normalize(input.getAttribute('data-nick')) === normalize(nick);
      if (assigned || (soleReported && culpritInputs.length === 1)) states.add(state(input.value));
    }
    if (!states.size && soleReported) {
      const value = field(scope, /^(?:Bewertung|Beurteilung)\s*:\s*(.*)$/i);
      if (value) states.add(state(value));
    }
    return states.size ? (states.size === 1 ? Array.from(states)[0] : 'unknown') : null;
  }

  function parseCase(document, base) {
    if (!document.querySelector('#content') || document.querySelector('input[type="password"]')) throw new Error('Keine lesbare Meldungsdetailseite.');
    const sourceId = reportId(new URL(base).searchParams.get('id'));
    const main = document.querySelector('#content');
    let parts = nodes(main, '[data-case-id]');
    if (!parts.length) {
      const headings = nodes(main, 'h3, h4').filter(element => /Meldung\s+\d+\s*\/\s*\d+\s*:\s*\(?\d+/i.test(text(element)));
      parts = headings.map(heading => {
        const section = document.createElement('div');
        section.setAttribute('data-case-id', text(heading).match(/:\s*\(?(\d+)/)[1]);
        section.append(heading.cloneNode(true));
        for (let next = heading.nextElementSibling; next && !headings.includes(next); next = next.nextElementSibling) section.append(next.cloneNode(true));
        return section;
      });
    }
    if (!parts.length) parts = [main];
    const partIds = parts.map(part => reportId(part.getAttribute('data-case-id'))).filter(Boolean);
    const globalInputs = nodes(main, 'select[name^="judgeculprit"], input[name^="judgeculprit"]:checked');
    const indexedInputs = parts.length > 1 && globalInputs.length === parts.length
      && parts.every((part, index) => globalInputs.filter(input => input.name === 'judgeculpritnick' + index).length === 1);
    return parts.map((part, index) => {
      const id = reportId(part.getAttribute('data-case-id')) || sourceId;
      const profiles = readProfiles(part, base);
      const type = field(part, /^Typ\s*:\s*(.*)$/i);
      const status = part.getAttribute('data-case-status') || field(part, /^Meldungsstatus\s*:\s*(.*)$/i);
      const date = dateValue(part.getAttribute('data-start-date') || field(part, /^(?:Wann(?:\s*\/\s*Wo)?|Gestartet|Begonnen|Vorfall)\s*:\s*(.*)$/i));
      const relations = new Map();
      for (const target of [sourceId, ...partIds]) if (target && target !== id) relations.set(target, new URL('ac_viewcase.pl?id=' + target, base).href);
      for (const link of nodes(part, 'a[href]')) {
        const url = safeUrl(link.getAttribute('href'), base, 'case');
        if (!url) continue;
        const ownLabel = text(link) + ' ' + compact(link.getAttribute('title'));
        const surrounding = link.closest('p, li, tr') || link.parentElement;
        const relation = /(?:zusammengefasst|zusammengeführt|vereinigt)\s+(?:mit|in|zu|unter)\b/i;
        const label = ownLabel + ' ' + text(surrounding);
        // „(zsgf.)“ in einer älteren Trefferliste ist kein Beleg dafür,
        // dass diese Meldung mit dem gerade betrachteten Fall zusammengehört.
        if ((!relation.test(ownLabel) && (nodes(surrounding, 'a[href]').length !== 1 || !relation.test(label))) || label.length > 1000) continue;
        const target = reportId(url.searchParams.get('id'));
        if (target && target !== id) relations.set(target, url.href);
      }
      const participants = profiles.map(profile => {
        const linkedNotes = nodes(profile.element, 'div, p, li').filter(element => {
          const value = text(element);
          return value.length < 2000 && isAe(value) && new RegExp('(?:\\*|id=)' + id + '(?!\\d)').test(value.replace(/\.(?=\d)/g, ''));
        }).map(text);
        const disputed = linkedNotes.some(value => /aufgehoben|zurückgenommen|irrtümlich|unberechtigt|kein(?:e[rn]?)?\s+(?:AE[- ]relevante[rn]?\s+)?Versto[ßs]/i.test(value));
        let assessment = judgement(part, profile.nick, profiles.length === 1);
        if (assessment === null && parts.length > 1) assessment = judgement(main, profile.nick, false);
        if (assessment === null && indexedInputs && profiles.length === 1) {
          const value = globalInputs.find(input => input.name === 'judgeculpritnick' + index).value;
          assessment = value === '1' ? 'justified' : value === '2' ? 'unjustified' : 'unknown';
        }
        return { role: profile.role, nick: profile.nick, email: profile.email, info: profile.info,
          judgement: disputed || /offen|unbearbeitet|in Bearbeitung|nicht bewertet/i.test(status) ? 'unknown' : assessment || 'unknown',
          ae: isAe(type) || linkedNotes.some(isAe), knownType: !!type || linkedNotes.length > 0 };
      });
      return { id, type, date, status, participants, mergedIds: Array.from(relations.keys()), related: Array.from(relations.values()),
        sanction: field(part, /^(?:Sanktionen?|Maßnahmen)\s*:\s*(.*)$/i)
          || nodes(part, 'input[type="checkbox"]:checked').filter(input => /^sanction_/.test(input.name || input.id))
            .map(input => text(nodes(part, 'label').find(label => label.htmlFor === input.id))).filter(Boolean).join(', ') };
    });
  }

  function paginationUrl(value, base) {
    const url = safeUrl(value, base, 'search'), origin = new URL(base);
    if (!url) return null;
    const next = searchEntries(url), original = searchEntries(origin);
    if (!next.some(entry => pagingKeys.has(entry.key))) return null;
    if (next.some(entry => pagingKeys.has(entry.key) && !/^\d+$/.test(entry.value))) return null;
    const values = (entries, key) => entries.filter(entry => entry.key === key).map(entry => entry.value).join('\0');
    for (const entry of next) if (!pagingKeys.has(entry.key) &&
      (!original.some(item => item.key === entry.key) || values(original, entry.key) !== values(next, entry.key))) return null;
    setSearchEntries(url, [...original.filter(entry => !pagingKeys.has(entry.key)), ...next.filter(entry => pagingKeys.has(entry.key))]);
    return url.href;
  }

  function parseSearch(document, base) {
    const content = document.querySelector('#content');
    if (!content || document.querySelector('input[type="password"]') || !/Suchergebnis|keine (?:Meldungen|Treffer)|keine.*gefunden/i.test(text(content))) throw new Error('Keine lesbare Suchergebnisseite.');
    const reports = new Map(), pages = new Set(), issues = [], resultTables = new Set(nodes(content, '.reportTable'));
    for (const heading of nodes(content, 'h3, h4')) {
      if (!/Suchergebnis/i.test(text(heading))) continue;
      for (let next = heading.nextElementSibling; next && !/H[34]/.test(next.tagName); next = next.nextElementSibling) {
        if (next.tagName === 'TABLE') { resultTables.add(next); break; }
      }
    }
    for (const link of nodes(content, 'a[href]')) {
      const href = link.getAttribute('href');
      const url = safeUrl(href, base, 'case');
      // Profil-/Navigationslinks außerhalb der Ergebnistabelle sind keine Treffer.
      if (url && resultTables.has(link.closest('table'))) {
        const id = reportId(url.searchParams.get('id'));
        if (id) reports.set(id, url.href);
      }
      if (/ac_search\.pl|^\?/.test(href) && /[?&](?:page|start|offset)=/.test(href)
          && (/^(?:\d+|weiter|zurück|nächste|vorherige|next|prev|[<>»«])/i.test(text(link)) || link.matches('[rel="next"], [rel="prev"]') || link.closest('.pagination, .pager, .pages'))) {
        const next = paginationUrl(href, base);
        if (next) pages.add(next); else if (/weiter|nächste|next|\d/i.test(text(link))) issues.push('Ungültiger Seitenverweis.');
      }
    }
    if (!reports.size && !resultTables.size && !/keine (?:Meldungen|Treffer)|keine.*gefunden/i.test(text(content))) throw new Error('Ergebnistabelle fehlt.');
    const total = text(content).match(/Seite\s+\d+\s+von\s+(\d+)/i);
    return { reports: Array.from(reports.values()), pages: Array.from(pages), issues, totalPages: total ? +total[1] : null };
  }

  function gmRequest(url, { signal, timeout = 15000 } = {}) {
    return new Promise((resolve, reject) => {
      checkAbort(signal);
      let handle, settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true; clearTimeout(timer); signal?.removeEventListener('abort', cancel);
        if (error) reject(error); else resolve(value);
      };
      const cancel = () => { if (settled) return; finish(abortError()); handle?.abort?.(); };
      const timer = setTimeout(() => { finish(new Error('Zeitüberschreitung beim Meldungsabruf.')); handle?.abort?.(); }, timeout);
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        handle = GM_xmlhttpRequest({ method: 'GET', url, timeout,
          onload: response => {
            if (response.status !== 200 || typeof response.responseText !== 'string' || /\/login\b/i.test(response.finalUrl || '')) return finish(new Error('Meldungsabruf fehlgeschlagen.'));
            try {
              if (response.finalUrl) {
                const requested = new URL(url), received = new URL(response.finalUrl, url);
                if (received.origin !== requested.origin || (requested.searchParams.has('id') && received.searchParams.get('id') !== requested.searchParams.get('id'))) throw new Error('Antwort gehört zu einer anderen Meldung.');
              }
              finish(null, new DOMParser().parseFromString(response.responseText, 'text/html'));
            } catch (error) { finish(error); }
          }, onerror: () => finish(new Error('Meldungsabruf fehlgeschlagen.')), ontimeout: () => finish(new Error('Zeitüberschreitung beim Meldungsabruf.')), onabort: cancel });
      } catch (error) { finish(error); }
    });
  }

  async function collectSearch(url, { request = gmRequest, signal, parse = parseSearch, initialDocument, onProgress = () => {} } = {}) {
    const first = safeUrl(url, url, 'search');
    if (!first) return { complete: false, reports: [], issues: ['Suchadresse fehlt oder ist ungültig.'], pages: 0 };
    setSearchEntries(first, searchEntries(first));
    const queue = [first.href], seen = new Set(), reports = new Map(), issues = [];
    let checked = 0, expected = 0;
    while (queue.length) {
      checkAbort(signal);
      const page = queue.shift();
      if (seen.has(page)) continue;
      seen.add(page);
      try {
        const data = parse(initialDocument && checked === 0 ? initialDocument : await request(page, { signal }), page);
        checked++;
        expected = Math.max(expected, data.totalPages || 0);
        issues.push(...(data.issues || []));
        for (const link of data.reports) {
          const target = safeUrl(link, page, 'case');
          if (target) reports.set(reportId(target.searchParams.get('id')), target.href);
        }
        for (const link of data.pages) {
          const next = paginationUrl(link, first.href);
          if (next && !seen.has(next)) queue.push(next);
        }
        onProgress({ pages: checked, expectedPages: Math.max(expected, seen.size), reports: reports.size, complete: false });
      } catch (error) { if (error.name === 'AbortError') throw error; issues.push('Suchseite nicht vollständig geprüft.'); }
    }
    if (checked < expected) issues.push('Nicht alle ausgewiesenen Suchseiten gefunden.');
    return { complete: issues.length === 0, reports: Array.from(reports.values()), issues, pages: checked, expectedPages: Math.max(expected, seen.size) };
  }

  async function collectDetails(urls, { request = gmRequest, signal, parse = parseCase, concurrency = 4, onProgress = () => {} } = {}) {
    const queue = [...urls], seen = new Set(), records = [], issues = [], failedIds = new Set();
    let checked = 0;
    async function worker() {
      while (queue.length) {
        checkAbort(signal);
        const url = queue.shift(), target = safeUrl(url, url, 'case');
        if (!target) { issues.push('Ungültiger Detailverweis.'); continue; }
        const id = reportId(target.searchParams.get('id'));
        if (!id || seen.has(id)) continue;
        seen.add(id);
        try {
          const cases = parse(await request(target.href, { signal }), target.href);
          checkAbort(signal);
          if (!cases.length || cases.some(entry => !entry.id || !entry.participants.length)) throw Object.assign(new Error('Meldung nicht zuordenbar.'), { kind: 'unassigned' });
          records.push(...cases);
          for (const entry of cases) queue.push(...(entry.related || []));
          checked++;
          onProgress({ checked, requested: seen.size, complete: false, id, records: cases });
        } catch (error) {
          if (error.name === 'AbortError') throw error;
          failedIds.add(id); issues.push('Detailseite nicht vollständig geprüft.');
          onProgress({ checked, requested: seen.size, complete: false, failedId: id, failure: error.kind === 'unassigned' ? 'unassigned' : 'fetch' });
        }
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, Math.min(4, concurrency)) }, worker));
    return { records, complete: !issues.length, issues, checked, failedIds: Array.from(failedIds) };
  }

  function summarize(records, { nick, email = '', currentId = '', adminNotes = [], year = +new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(new Date()), asOf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), ownComplete = false, emailComplete = false, issues = [] } = {}) {
    const cutoff = dateValue(asOf);
    const parent = new Map();
    function find(id) { if (!parent.has(id)) parent.set(id, id); if (parent.get(id) !== id) parent.set(id, find(parent.get(id))); return parent.get(id); }
    function union(a, b) { parent.set(find(a), find(b)); }
    for (const record of records) {
      if (!recordIdValid(record)) continue;
      find(record.id);
      for (const other of record.mergedIds || []) if (reportId(other)) union(record.id, reportId(other));
    }
    const currentRoot = reportId(currentId) ? find(reportId(currentId)) : '';
    const groups = new Map(), known = new Map(), uncertain = new Set();
    for (const record of records) {
      if (!recordIdValid(record)) continue;
      const root = find(record.id);
      if (root === currentRoot) continue;
      const identities = new Set((record.participants || []).filter(p => p.role === 'reported').map(p => normalize(p.nick)));
      for (const rawParticipant of record.participants || []) {
        const participant = /offen|unbearbeitet|in Bearbeitung|nicht bewertet/i.test(record.status || '')
          ? { ...rawParticipant, judgement: 'unknown' } : rawParticipant;
        if (participant.role !== 'reported' || !normalize(participant.nick)) continue;
        const key = normalize(participant.nick), own = key === normalize(nick);
        if (!own && (!email || normalizeEmail(participant.email) !== normalizeEmail(email))) continue;
        if (own || normalizeEmail(participant.email) === normalizeEmail(email)) known.set(key, String(participant.nick).trim());
        const groupKey = root + '\0' + key;
        if (!groups.has(groupKey)) groups.set(groupKey, { nick: key, records: new Map(), ambiguous: false });
        const group = groups.get(groupKey);
        const signature = JSON.stringify([participant.judgement, participant.ae, record.date?.iso]);
        const previous = group.records.get(record.id);
        if (previous && previous.signature !== signature) group.ambiguous = true;
        group.records.set(record.id, { record, participant, signature });
        if (identities.size > 1 && participant.judgement === 'unknown') group.ambiguous = true;
      }
    }
    const incidents = [];
    for (const group of groups.values()) {
      const entries = Array.from(group.records.values());
      const candidates = entries.filter(entry => entry.participant.ae && entry.participant.judgement === 'justified');
      if (group.ambiguous) { uncertain.add(group.nick); continue; }
      if (!candidates.length) {
        if (entries.some(entry => !entry.participant.knownType || (entry.participant.ae && entry.participant.judgement === 'unknown') || /offen|unbearbeitet|in Bearbeitung|nicht bewertet/i.test(entry.record.status || ''))) uncertain.add(group.nick);
        continue;
      }
      const dates = entries.map(entry => entry.record.date).filter(Boolean).sort((a, b) => a.iso.localeCompare(b.iso));
      if (!dates.length || dates[0].year > year || (cutoff?.year === year && dates[0].iso > cutoff.iso) || entries.some(entry => entry.participant.ae && entry.participant.judgement === 'unjustified')) { uncertain.add(group.nick); continue; }
      incidents.push({ nick: group.nick, date: dates[0], ids: Array.from(group.records.keys()).sort(),
        type: candidates[0].record.type, sanction: candidates[0].record.sanction || '' });
    }
    incidents.sort((a, b) => a.date.iso.localeCompare(b.date.iso) || a.ids[0].localeCompare(b.ids[0]));
    const own = incidents.filter(entry => entry.nick === normalize(nick));
    const ownKnown = !!normalize(nick) && ownComplete && !uncertain.has(normalize(nick));
    const nextNumber = ownKnown ? String(own.filter(entry => entry.date.year === year).length + 1) : '[ZAHL]';
    const previousCount = ownKnown ? own.filter(entry => entry.date.year < year).length : null;
    const numberLine = `${nextNumber === '[ZAHL]' ? '[JAHRESNUMMER]' : nextNumber}. in ${year}`
      + (ownKnown ? `\n\n${previousCount} Vorverstöße des Nicks vor aktuellem Jahr` : '');
    const positives = [];
    let negativeNicks = 0;
    for (const [key, label] of known) {
      if (key === normalize(nick)) continue;
      const count = incidents.filter(entry => entry.nick === key).length;
      if (count) positives.push({ nick: label, count });
      else if (emailComplete && !uncertain.has(key)) negativeNicks++;
    }
    const emsText = !email ? 'Nicht möglich - keine E-Mail' : (positives.length ? 'Positiv' : 'Negativ') + ' - E-Mail vorhanden'
      + (positives.length ? '\n\nWeitere berechtigte AE-Verstöße bei:\n' + positives.map(entry => `${entry.nick} (${entry.count} ${entry.count === 1 ? 'Verstoß' : 'Verstöße'})`).join('\n') : '')
      + (negativeNicks ? `\n\n${negativeNicks} ${negativeNicks === 1 ? 'Nick ohne AE-Verstöße.' : 'Nicks ohne AE-Verstöße.'}` : '');
    const visibleNotes = adminNotes.filter(note => !note.ids.some(id => currentRoot && find(id) === currentRoot));
    const notedIds = new Set(visibleNotes.flatMap(note => note.ids));
    const remaining = own.filter(entry => !entry.ids.some(id => notedIds.has(id)));
    const verifiedHistory = remaining.map(entry => '- ' + entry.date.iso + ' - ' + entry.type + (entry.sanction ? ' - ' + entry.sanction : '') + ' - MS: ' + entry.ids.map(id => '*' + id).join(', ')).join('\n\n');
    const history = visibleNotes.length ? 'Aus den angezeigten Admin Comments:\n\n' + visibleNotes.map(note => '- ' + note.text).join('\n\n')
      + (verifiedHistory ? '\n\nWeitere ermittelte Vorverstöße:\n\n' + verifiedHistory : '')
      : own.length ? verifiedHistory
      : ownKnown ? 'Keine Vorverstöße im AE-Bereich' : 'Vorgeschichte nicht vollständig ermittelt.';
    return { year, nextNumber, previousCount, numberLine, history, emsText, positives, negativeNicks, incidents,
      ownComplete: ownKnown, emailComplete: emailComplete && !uncertain.size, complete: ownKnown && (!email || emailComplete) && !uncertain.size,
      issues: [...issues, ...Array.from(uncertain, key => 'Ein Vorfall ist nicht eindeutig zuordenbar.')], uncertainNicks: Array.from(uncertain) };
  }
  const recordIdValid = record => !!reportId(record.id) && reportId(record.id) === record.id;

  async function analyze({ document, url, nick, currentId, signal, request = gmRequest, year, onProgress }) {
    if (!normalize(nick)) return summarize([], { nick: '', currentId, year, issues: ['Gemeldeter Nick nicht ermittelt.'] });
    const profile = selectReported(readProfiles(document, url), { nick });
    const queries = { own: profile?.nickSearchUrl || '', email: profile?.emailSearchUrl || '' };
    const cached = new Map();
    const cachedRequest = (target, options) => {
      if (!cached.has(target)) cached.set(target, request(target, options));
      return cached.get(target);
    };
    const searches = {};
    for (const kind of ['own', 'email']) searches[kind] = queries[kind] ? await collectSearch(queries[kind], { request: cachedRequest, signal, onProgress })
      : { reports: [], pages: 0, complete: false, issues: [kind === 'own' ? 'Vollständige Nicksuche nicht verfügbar.' : 'Systemeigene E-Mail-Suche nicht verfügbar.'] };
    // Sichtbare Altfallverweise sind zusätzliche Belege, keine vollständige Suche.
    const localLinks = profile ? nodes(profile.element, 'a[href]').map(link => safeUrl(link.getAttribute('href'), url, 'case')).filter(Boolean).map(link => link.href) : [];
    const currentRecords = parseCase(document, url);
    const details = await collectDetails([...new Set([...searches.own.reports, ...searches.email.reports, ...localLinks, ...currentRecords.flatMap(entry => entry.related)])], { request: cachedRequest, signal, onProgress });
    checkAbort(signal);
    const ownIds = new Set(searches.own.reports.map(link => reportId(new URL(link).searchParams.get('id'))));
    let changed = true;
    while (changed) {
      changed = false;
      for (const record of details.records) if (ownIds.has(record.id) || record.participants.some(person => normalize(person.nick) === normalize(nick))) {
        for (const id of [record.id, ...(record.mergedIds || [])]) if (!ownIds.has(id)) { ownIds.add(id); changed = true; }
      }
    }
    const result = summarize([...currentRecords, ...details.records], { nick, email: profile?.email || '', currentId, year,
      adminNotes: readAdminHistory(document, url, nick),
      ownComplete: searches.own.complete && !details.failedIds.some(id => ownIds.has(id)), emailComplete: searches.email.complete && details.complete,
      issues: [...searches.own.issues, ...(profile?.email ? searches.email.issues : []), ...details.issues] });
    return { ...result, searches, reports: details.checked };
  }

  return { normalize, normalizeEmail, searchValue, reportId, isAe, dateValue, readProfiles, selectReported, readAdminHistory, parseCase, parseSearch, paginationUrl, gmRequest, collectSearch, collectDetails, summarize, analyze };
}
