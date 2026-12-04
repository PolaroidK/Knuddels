// Chartstürmer: verbindet Transport, Zustand, Darstellung, Auswertung und Sichtbarkeit.
// Ohne Aufruf von initListenerCharts() entstehen weder Abrufe noch Ereignis-Handler.
import { editorMay } from './editor-permissions.js';
import { chartsEnvironment, createChartsTransport } from './listener-charts-transport.js';
import { checkedRecent, createChartsState, resetForAccount } from './listener-charts-state.js';
import { createSongListView } from './listener-charts-view.js';
import { createChartsReport, monthLabel } from './listener-charts-report.js';
import { createChartsVisibility } from './listener-charts-visibility.js';

export function initListenerCharts() {
  const byId = id => document.getElementById(id);
  const page = byId('page-hoerercharts');
  const list = byId('charts-songs');
  const feedback = byId('charts-feedback');
  const admin = byId('charts-admin');
  const reportPage = byId('page-auswertung'), reportLink = byId('charts-admin-link');
  const { local, layoutPreview, firebaseMode } = chartsEnvironment();
  const state = createChartsState();
  const { busy, pending, notices, hovered } = state;
  let ratingUser, observedClient, stopUserWatch;

  const mayViewReport = () => editorMay('chartsView') || (layoutPreview && document.body.dataset.previewRole === 'admin');
  const mayManageCharts = () => editorMay('chartsManage') || (layoutPreview && document.body.dataset.previewRole === 'admin');

  function observeRatingUser(client) {
    if (observedClient === client) return;
    observedClient = client;
    if (ratingUser === undefined) ratingUser = client.auth?.currentUser?.uid || null;
    stopUserWatch = client.onUserChanged?.(user => {
      const next = user?.uid || null;
      if (next === ratingUser) return;
      // Die erste Gastkennung entsteht erst beim Wählen; die laufende Wahl dabei erhalten.
      if (ratingUser === null && user?.isAnonymous) { ratingUser = next; return; }
      ratingUser = next; resetForAccount(state); view.render();
      byId('charts-month').textContent = '';
      feedback.textContent = 'Songs werden geladen …';
      if (next && !document.hidden && (!page.hidden || (visibility.isLoaded() && (visibility.isVisible() || mayViewReport())))) loadRecent(true);
    });
  }
  const { request } = createChartsTransport({ local, firebaseMode, onClient: observeRatingUser });
  const view = createSongListView({ list, state, onVote: saveVote });
  const report = createChartsReport({ request, mayView: mayViewReport, currentMonth: () => state.currentMonth,
    elements: { reportPage, months: byId('charts-report-month'), reportBody: byId('charts-report-rows'), reportStatus: byId('charts-report-status'), exportButton: byId('charts-export') } });
  const visibility = createChartsVisibility({ request, firebaseMode, mayView: mayViewReport, mayManage: mayManageCharts,
    onConfirmed: () => { if (!state.recentStarted && !document.hidden && (visibility.isVisible() || mayViewReport())) loadRecent(true); },
    elements: { page, navigationLink: document.querySelector('.nav [data-page-link="hoerercharts"]'), visibilityControls: byId('charts-visibility'),
      visibilityInput: byId('charts-visible'), visibilityStatus: byId('charts-visibility-status'), visibilityRetry: byId('charts-visibility-retry') } });
  report.seedReportMonth();

  async function saveVote(songId, stars) {
    if (!state.available || busy.has(songId)) return;
    const song = state.songs.find(song => song.id === songId), card = view.cardOf(songId);
    if (!song || !card) return;
    const account = state.accountVersion;
    const restoreFocus = card.contains(document.activeElement);
    let payload = pending.get(songId);
    if (!payload || payload.stars !== stars || payload.month !== state.currentMonth) {
      payload = { commandId: crypto.randomUUID(), month: state.currentMonth, songId, stars };
      pending.set(songId, payload);
    }
    state.recentVersion++;
    hovered.delete(songId); busy.add(songId);
    notices.set(songId, { text: stars ? 'Wird gespeichert …' : 'Wird entfernt …' });
    view.updateCard(card, song);
    try {
      const result = await request('vote', payload);
      if (account !== state.accountVersion) return;
      if (result.saved !== true || result.month !== payload.month || result.songId !== songId || result.stars !== stars) throw new Error('Die Änderung wurde nicht bestätigt.');
      state.recentVersion++;
      if (result.month !== state.currentMonth) { pending.delete(songId); notices.delete(songId); await loadRecent(); return; }
      let confirmed = result.stars;
      if (result.replayed) {
        // Eine frühere Quittung darf eine inzwischen erneut gesetzte Wertung nicht zurücksetzen.
        const latest = checkedRecent(await request('recent'));
        if (account !== state.accountVersion) return;
        if (latest.month !== state.currentMonth) { pending.delete(songId); notices.delete(songId); await loadRecent(); return; }
        const own = latest.songs.find(value => value.id === songId);
        if (!own) { pending.delete(songId); notices.delete(songId); state.songs = state.songs.filter(value => value.id !== songId); return; }
        confirmed = own.stars;
      }
      song.stars = confirmed;
      const current = state.songs.find(value => value.id === songId);
      if (current) current.stars = confirmed;
      pending.delete(songId);
      if (confirmed) notices.delete(songId);
      else notices.set(songId, { text: 'Bewertung entfernt' });
      if (mayViewReport()) report.load(true);
    } catch (error) { if (account === state.accountVersion && payload.month === state.currentMonth) notices.set(songId, { text: error.message, error: true }); }
    finally {
      if (account === state.accountVersion) {
        state.recentVersion++;
        busy.delete(songId); view.render();
        const currentCard = view.cardOf(songId);
        if (restoreFocus && currentCard && (document.activeElement === document.body || document.activeElement?.hidden)) {
          (currentCard.querySelector('input:checked') || currentCard.querySelector('input'))?.focus({ preventScroll: true });
        }
      }
    }
  }
  async function loadRecent(preload = false) {
    if ((page.hidden && !preload) || state.loading) return;
    state.loading = true; state.recentStarted = true;
    const requestId = ++state.recentRequest;
    const version = state.recentVersion;
    try {
      const data = checkedRecent(await request('recent'));
      if (requestId !== state.recentRequest || version !== state.recentVersion) return;
      if (state.currentMonth && state.currentMonth !== data.month) { pending.clear(); hovered.clear(); notices.clear(); }
      state.currentMonth = data.month; state.songs = data.songs; state.available = true;
      for (const song of state.songs) if (!pending.has(song.id) && !busy.has(song.id)) notices.delete(song.id);
      byId('charts-month').textContent = monthLabel(state.currentMonth);
      feedback.textContent = state.songs.length ? '' : 'Sobald Songs in der Historie stehen, kannst du sie hier bewerten.';
      byId('charts-retry').hidden = true;
      view.render();
      if (mayViewReport()) report.load();
    } catch (error) {
      if (requestId !== state.recentRequest || version !== state.recentVersion) return;
      state.available = false; feedback.textContent = error.message; byId('charts-retry').hidden = false;
      view.render();
    } finally { if (requestId === state.recentRequest) state.loading = false; }
  }
  function updateAccess() {
    visibility.apply();
    const mayOpen = mayViewReport() || mayManageCharts();
    const changed = reportLink.hidden === mayOpen;
    reportLink.hidden = !mayOpen;
    admin.hidden = !mayOpen;
    reportLink.lastElementChild.textContent = mayViewReport() ? 'Auswertung' : 'Chartstürmer';
    byId('charts-admin-title').textContent = mayViewReport() ? 'Monatsauswertung' : 'Chartstürmer freigeben';
    byId('charts-report-content').hidden = !mayViewReport();
    report.updateAccess();
    // Auch bei ausgeblendeten Charts nachträglich bestätigte Freigaben berücksichtigen.
    if (!state.recentStarted && mayViewReport() && !document.hidden) loadRecent(true);
    if (changed) window.dispatchEvent(new Event('radio:admin-navigation'));
  }
  const refreshAll = () => { visibility.connect(); visibility.load(); loadRecent(); };

  window.addEventListener('radio:appearancechange', view.render);
  visibility.bind();
  report.bind();
  byId('charts-retry').addEventListener('click', () => loadRecent());
  new MutationObserver(updateAccess).observe(document.body, { attributes: true, attributeFilter: ['data-preview-role', 'data-editor-role'] });
  window.addEventListener('radio:editor-access', updateAccess);
  window.addEventListener('radio:pagechange', () => { updateAccess(); loadRecent(); });
  window.addEventListener('pagehide', () => { stopUserWatch?.(); stopUserWatch = null; observedClient = null; });
  window.addEventListener('pageshow', () => { if (firebaseMode && !observedClient) visibility.load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); else visibility.disconnect(); });
  setInterval(() => { if (!document.hidden) refreshAll(); }, 5000);
  updateAccess(); visibility.load(); loadRecent(); visibility.connect();
}
