// Ablauf: Suche starten, abbrechen und Ergebnisse den Zeilen zuordnen.
import { caseAnalysis } from './analysis.mjs';
import { readQuery } from './query.mjs';
import { renderParticipant, renderState } from './row-view.mjs';
import { createStyleKeeper } from './style.mjs';
import { ensureSummary, renderProgress, renderSummary } from './summary.mjs';
import { prepareTable } from './table.mjs';

export class ExtendedEMS {
    constructor() {
        this.controller = null;
        this.timer = null;
        this.revision = 0;
        this.disposed = false;
        this.style = createStyleKeeper();
        this.onPageExit = () => this.cancel('Auswertung abgebrochen – bitte die Suche erneut öffnen.');
        this.onHide = () => {
            this.cancel('Auswertung abgebrochen – bitte die Suche erneut öffnen.');
            this.observer.disconnect(); this.style.stop();
        };
        this.onShow = event => {
            if (!event.persisted || this.disposed) return;
            this.style.start();
            this.initialize();
        };
        this.onQueryChange = event => {
            if (event.target.matches('#involvednick, #involvedemail, #involvementtype, select[name="involvementtype"]')) this.cancel('Suche geändert – bitte die Suche ausführen.');
        };
        window.addEventListener('pagehide', this.onHide);
        window.addEventListener('pageshow', this.onShow);
        window.addEventListener('popstate', this.onPageExit);
        document.addEventListener('input', this.onQueryChange);
        document.addEventListener('change', this.onQueryChange);
        this.observer = new MutationObserver(records => {
            if (!records.some(record => record.type === 'attributes' ? record.target.closest('table.ems-table')
                : [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1
                    && (node.matches('table, tr') || node.querySelector('table, tr'))))) return;
            clearTimeout(this.timer);
            this.timer = setTimeout(() => this.initialize(), 0);
        });
        this.root = document.querySelector('#content');
        this.initialize();
    }

    cancel(message) {
        this.controller?.abort();
        this.revision++;
        clearTimeout(this.timer);
        if (this.summary?.isConnected) {
            this.summary.dataset.state = 'partial'; this.summary.textContent = message;
        }
        for (const targets of this.rows?.values() || []) for (const target of targets)
            if (target.cells.nick.dataset.state === 'loading') renderState(this.table, target, 'Auswertung abgebrochen', 'cancelled');
    }

    dispose() {
        this.cancel('Auswertung wird neu gestartet …');
        this.disposed = true;
        this.observer.disconnect();
        this.style.stop();
        window.removeEventListener('pagehide', this.onHide);
        window.removeEventListener('pageshow', this.onShow);
        window.removeEventListener('popstate', this.onPageExit);
        document.removeEventListener('input', this.onQueryChange);
        document.removeEventListener('change', this.onQueryChange);
    }

    initialize() {
        if (this.disposed || !this.root?.isConnected) return;
        this.observer.disconnect();
        this.cancel('Auswertung wird neu gestartet …');
        const heading = Array.from(this.root.querySelectorAll('h3, h4')).find(node => /Suchergebnis/i.test(node.textContent));
        let table = heading?.nextElementSibling;
        while (table && !table.matches('table, .ems-table-scroll, h3, h4')) table = table.nextElementSibling;
        if (table?.matches('.ems-table-scroll')) table = table.querySelector('table');
        if (!table?.matches('table')) table = this.root.querySelector('table.ems-table, table.reportTable');
        this.table = table;
        this.summary = ensureSummary(this.root, heading);
        const prepared = table ? prepareTable(table) : { rows: new Map(), unlinkedRows: 0 };
        this.rows = prepared.rows; this.unlinkedRows = prepared.unlinkedRows;
        for (const target of [...this.rows.values()].flat()) renderState(table, target, 'Wird geladen …', 'loading');
        this.observer.observe(this.root, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
        this.process();
    }

    current(run) {
        const query = readQuery();
        return !this.disposed && !run.controller.signal.aborted && this.revision === run.revision && location.href === run.url
            && query.nick === run.query.nick && query.email === run.query.email && query.nickRole === run.query.nickRole
            && query.reportedNickOnly === run.query.reportedNickOnly && (!run.table || run.table.isConnected);
    }

    showSummary(run, final = false) {
        if (this.current(run)) renderSummary(this.summary, run, this.unlinkedRows, final);
    }

    async process() {
        const controller = new AbortController(); this.controller = controller;
        const run = { controller, revision: this.revision, url: location.href, query: readQuery(), table: this.table,
            reportIds: new Set(), participants: new Map(), nicks: new Set(), pages: 0, expectedPages: 0, searchComplete: false };
        this.showSummary(run);
        try {
            const search = await caseAnalysis.collectSearch(run.url, { signal: controller.signal, initialDocument: document,
                onProgress: progress => {
                    if (!this.current(run)) return;
                    run.pages = progress.pages; run.expectedPages = progress.expectedPages;
                    renderProgress(this.summary, run, progress);
                } });
            if (!this.current(run)) return;
            if (!search.pages) throw new Error('Keine lesbare Suchergebnisseite.');
            run.pages = search.pages; run.expectedPages = search.expectedPages;
            run.searchComplete = search.complete;
            search.reports.forEach(url => run.reportIds.add(caseAnalysis.reportId(new URL(url).searchParams.get('id'))));
            this.showSummary(run);
            await caseAnalysis.collectDetails(search.reports, { signal: controller.signal, onProgress: progress => {
                if (!this.current(run)) return;
                if (progress.records && run.reportIds.has(progress.id)) {
                    // „Beteiligt“ kann auch Melder oder Bearbeiter bedeuten.
                    // Die Tabelle zeigt immer den eindeutig Gemeldeten.
                    const participant = caseAnalysis.selectReported(progress.records.flatMap(record => record.participants), {
                        nick: run.query.reportedNickOnly ? run.query.nick : '', email: run.query.email
                    });
                    if (participant) { run.participants.set(progress.id, participant); run.nicks.add(caseAnalysis.normalize(participant.nick)); }
                    for (const target of this.rows.get(progress.id) || []) {
                        if (participant) renderParticipant(this.table, target, participant);
                        else renderState(this.table, target, 'Nicht zuordenbar', 'unassigned');
                    }
                }
                if (progress.failedId) for (const target of this.rows.get(progress.failedId) || [])
                    renderState(this.table, target, progress.failure === 'unassigned' ? 'Nicht zuordenbar' : 'Abruf fehlgeschlagen', progress.failure);
                this.showSummary(run);
            } });
            if (!this.current(run)) return;
            for (const [id, targets] of this.rows) if (!run.reportIds.has(id)) for (const target of targets) renderState(this.table, target, 'Nicht zuordenbar', 'unassigned');
            this.showSummary(run, true);
        } catch (error) {
            if (error.name === 'AbortError' || !this.current(run)) return;
            for (const targets of this.rows.values()) for (const target of targets) renderState(this.table, target, 'Abruf fehlgeschlagen', 'fetch');
            this.summary.dataset.state = 'error'; this.summary.textContent = 'Abruf fehlgeschlagen – die Suche konnte nicht vollständig geprüft werden.';
        }
    }
}
