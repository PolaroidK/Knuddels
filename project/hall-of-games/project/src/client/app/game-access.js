// Navigation, Entwurferhalt und eindeutig zugeordnete Serverbestätigungen.
(function () {
  var state = window.Client && Client.pageData || {}, selected = 'games', bugReports = null, currentForm = null, pending = null, sequence = 0, notice = '', error = false, positions = {}, viewKey = '';
  function byId(id) { return document.getElementById(id); }
  function transport(type, data) { try { return !!(window.HogClientTransport && HogClientTransport.send(type, data || {})); } catch (error) { return false; } }
  function footer() { byId('access-draft-status').textContent = pending ? 'Anfrage wird verarbeitet …' : HogAccessDrafts.dirty() ? 'Ungespeicherte Änderungen' : 'Keine offenen Änderungen'; var root = byId('access-content'); byId('access-scroll-hint').hidden = root.scrollHeight <= root.clientHeight + root.scrollTop + 8; }
  function send(type, data) {
    var payload = {}, form = currentForm, key = /newsletter-send|send-reminder|send-partner-ad/.test(type) ? null : form && form.dataset.draft;
    if (/^hog:access:(connect|load|bugs|close)$/.test(type)) { return transport(type, data); }
    if (pending) { return false; }
    HogAccessDrafts.capture(byId('access-content'));
    Object.keys(data || {}).forEach(function (name) { payload[name] = data[name]; }); payload.requestId = 'access-' + (++sequence);
    pending = { id: payload.requestId, key: key }; if (key) { HogAccessDrafts.begin(key); }
    pending.timer = window.setTimeout(function () { if (pending && pending.id === payload.requestId) { notice = 'Noch keine Serverbestätigung. Dein Entwurf bleibt erhalten. Warte auf die Antwort oder schließe die Verwaltung bewusst; die Anfrage kann noch verarbeitet werden.'; error = true; render(); } }, 20000);
    notice = 'Anfrage wird verarbeitet …'; error = false;
    if (!transport(type, payload)) { window.clearTimeout(pending.timer); if (key) { HogAccessDrafts.finish(key, false, 'Anfrage konnte nicht gesendet werden.'); } pending = null; notice = 'Anfrage konnte nicht gesendet werden. Verbindung und Textumfang prüfen; dein Entwurf bleibt erhalten.'; error = true; }
    render(); return !error;
  }
  function node(tag, text, name) { var value = document.createElement(tag); if (text !== undefined) { value.textContent = text; } if (name) { value.className = name; } return value; }
  function button(label, callback, name, disabled) { var value = node('button', label, name || ''); value.type = 'button'; value.disabled = !!disabled; value.addEventListener('click', function (event) { var before = currentForm; currentForm = value.closest('form'); callback.call(value, event); currentForm = before; }); return value; }
  function confirm(title, detail, label, callback) { var form = currentForm; HogAccessConfirm(title, detail, label, function () { currentForm = form; callback(); currentForm = null; }); }
  function tabs() { var mcm = 'MCM-Bereich', manager = 'AppManager-Bereich', reserve = 'Polaroid · geschützt', result = state.moderator ? [{ id: 'games', label: 'Spiele', role: mcm }, { id: 'manage', label: 'Betrieb', role: state.manager ? 'MCM · AppManager' : mcm }, { id: 'content', label: 'Inhalte', role: state.manager ? 'MCM · AppManager' : mcm }] : []; if (state.manager && state.moderator) { result.push({ id: 'partners', label: 'Partnerchannel', role: manager }); result.push({ id: 'season', label: 'Saison', role: manager }); } if (state.reserveManager) { result.push({ id: 'reserve', label: 'Reserven', role: reserve }); } return result; }
  function load(tab) { if (tab === 'manage' && state.manager && bugReports === null) { send('hog:access:bugs'); } if (tab === 'content') { ['results', 'greetings'].concat(state.manager ? ['updates', 'reminders', 'newsletter'] : []).forEach(function (section) { send('hog:access:load', { section: section }); }); } else if (['partners', 'season', 'reserve'].indexOf(tab) >= 0) { if (tab === 'season') { state.seasonHistory = []; } send('hog:access:load', { section: tab }); } }
  function select(tab) { selected = tab; notice = ''; render(); load(selected); }
  function renderTabs() { var root = byId('access-tabs'), entries = tabs(); root.textContent = ''; if (!entries.some(function (tab) { return tab.id === selected; })) { selected = entries.length ? entries[0].id : 'games'; } entries.forEach(function (tab) { var control = button(tab.label, function () { select(tab.id); }, 'tab' + (selected === tab.id ? ' active' : '')); control.setAttribute('aria-current', selected === tab.id ? 'page' : 'false'); root.appendChild(control); }); }
  function render() {
    var root = byId('access-content'), message = byId('access-message'), active = document.activeElement, focus = null, controls, nextKey, role;
    HogAccessDrafts.capture(root); if (viewKey) { positions[viewKey] = root.scrollTop; }
    if (root.contains(active)) { controls = Array.prototype.slice.call(root.querySelectorAll('input,textarea,select,button')); focus = { index: controls.indexOf(active), start: active.selectionStart, end: active.selectionEnd }; }
    renderTabs(); role = tabs().filter(function (tab) { return tab.id === selected; })[0]; byId('access-role').textContent = role ? role.role : 'Kein Zugriff';
    message.textContent = notice; message.hidden = !notice; message.className = 'message' + (error ? ' error' : '');
    nextKey = selected + ':' + (state.contentArea || '') + ':' + (state.greetingPeriod || 'day') + ':' + (state.newsletterTopic || '');
    window.HogAccessViews.render(root, selected, state, bugReports, { node: node, button: button, send: send, render: render, confirm: confirm, changed: footer, busy: function () { return !!pending; } });
    HogAccessDrafts.mount(root, footer);
    if (pending) { Array.prototype.forEach.call(root.querySelectorAll('button'), function (control) { if (!control.classList.contains('period-tab')) { control.disabled = true; } }); root.setAttribute('aria-busy', 'true'); } else { root.setAttribute('aria-busy', 'false'); }
    if (focus && viewKey === nextKey) { controls = root.querySelectorAll('input,textarea,select,button'); active = controls[focus.index]; if (active) { active.focus({ preventScroll: true }); if (typeof focus.start === 'number' && active.setSelectionRange && !/^(number|datetime-local)$/.test(active.type)) { active.setSelectionRange(focus.start, focus.end); } } }
    viewKey = nextKey; root.scrollTop = positions[viewKey] || 0; footer();
  }
  function close() { if (pending || HogAccessDrafts.dirty()) { confirm('Verwaltung schließen?', pending ? 'Eine Anfrage wartet noch auf Bestätigung. Beim Schließen gehen offene Entwürfe verloren; eine bereits gesendete Anfrage läuft weiter.' : 'Es gibt ungespeicherte Änderungen. „Fertig“ speichert keine Texte. Du kannst weiter bearbeiten oder die Entwürfe verwerfen und schließen.', 'Verwerfen und schließen', function () { transport('hog:access:close'); }); } else { transport('hog:access:close'); } }
  function merge(update) { Object.keys(update || {}).forEach(function (key) { state[key] = update[key]; }); }
  if (window.HogClientTransport) {
    HogClientTransport.listen('hog:access:state', function (data) { var result = data.actionResult; HogAccessDrafts.capture(byId('access-content')); if (result && pending && result.requestId === pending.id) { window.clearTimeout(pending.timer); HogAccessDrafts.finish(pending.key, result.ok, data.message); pending = null; notice = data.message; error = !result.ok; } merge(data); render(); });
    HogClientTransport.listen('hog:access:section', function (data) { merge(data); render(); });
    HogClientTransport.listen('hog:access:greetings', function (data) { state.greetingTemplates = state.greetingTemplates || {}; state.greetingTemplates[data.period] = data.templates || []; render(); });
    HogClientTransport.listen('hog:access:season-history', function (data) { var item = data && data.season; state.seasonHistory = state.seasonHistory || []; if (item && !state.seasonHistory.some(function (entry) { return entry.number === item.number; })) { state.seasonHistory.push(item); } render(); });
    HogClientTransport.listen('hog:access:bugs', function (data) { bugReports = data && data.reports || []; render(); });
  }
  function enablePopupResize() { var frame, mode; if (!window.Client || !Client.getHostFrame) { return; } frame = Client.getHostFrame(); mode = frame && frame.getAppViewMode ? String(frame.getAppViewMode()).toUpperCase() : ''; if (frame && mode === 'POPUP' && frame.setResizable) { frame.setResizable(true); } }
  byId('access-done').addEventListener('click', close); byId('access-content').addEventListener('scroll', footer); window.addEventListener('resize', footer);
  window.addEventListener('beforeunload', function (event) { if (HogAccessDrafts.dirty()) { event.preventDefault(); event.returnValue = ''; } });
  enablePopupResize(); render(); send('hog:access:connect'); if (selected === 'reserve') { load(selected); }
}());
