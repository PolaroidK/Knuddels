// Seitenübergreifende Übersicht über der Trefferliste.
export function ensureSummary(root, heading) {
    let summary = root.querySelector('.ems-summary');
    if (!summary) {
        summary = document.createElement('div');
        summary.className = 'ems-summary';
        summary.setAttribute('role', 'status');
        summary.setAttribute('aria-live', 'polite');
        if (heading) heading.after(summary); else root.prepend(summary);
    }
    return summary;
}

export function renderProgress(summary, run, progress) {
    // IDs und Seitenfolge stammen ausschließlich aus dem gemeinsamen Baustein.
    summary.dataset.state = 'loading';
    summary.textContent = 'Bisher ' + run.nicks.size + ' Nicks erfasst – Auswertung läuft · Meldungen: ' + progress.reports
        + ' · Seiten: ' + progress.pages + ' von ' + (progress.expectedPages || '?') + ' geprüft';
}

export function renderSummary(summary, run, unlinkedRows, final = false) {
    const pages = 'Seiten: ' + run.pages + ' von ' + (run.expectedPages || '?') + ' geprüft';
    const reports = 'Meldungen: ' + run.reportIds.size;
    const unresolved = [...run.reportIds].filter(id => !run.participants.has(id)).length + unlinkedRows;
    const complete = final && run.searchComplete && !unresolved;
    summary.dataset.state = complete ? 'complete' : final ? 'partial' : 'loading';
    const label = complete ? 'Nicks: ' + run.nicks.size + ' · ' + reports + ' · ' + pages
        : 'Bisher ' + run.nicks.size + (run.nicks.size === 1 ? ' Nick' : ' Nicks') + ' erfasst – ' + (final ? 'Auswertung unvollständig' : 'Auswertung läuft') + ' · ' + reports + ' · ' + pages
            + (final && unresolved ? ' · ' + unresolved + ' Meldung' + (unresolved === 1 ? '' : 'en') + ' nicht vollständig zugeordnet' : '');
    if (summary.textContent !== label) summary.textContent = label;
}
