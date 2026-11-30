// Liefert kleine Meldungsseiten und bearbeitet Meldungen ausschließlich für die Verwaltung.
OM.service.createReportAdministration = function(reports) {
    var transfer = OM.core.createListTransfer('administrationReportsUpdated', 'reports');
    return {
        refresh: function(user, data, session) {
            var entries, matching, status, query, page, pages;
            if (!OM.util.mayManageApp(user)) { return; }
            entries = reports.current(); status = data.status === 'Alle' || data.status === 'Erledigt' ? data.status : 'Neu';
            query = OM.util.clean(data.query, 80).toLowerCase();
            matching = entries.filter(function(entry) {
                return (status === 'Alle' || (entry.status || 'Neu') === status) &&
                    (!query || (entry.subject + ' ' + entry.reason).toLowerCase().indexOf(query) !== -1);
            }).sort(function(left, right) { return right.createdAt - left.createdAt; });
            pages = Math.max(1, Math.ceil(matching.length / 5));
            page = Number(data.page); page = isFinite(page) ? Math.max(1, Math.min(pages, Math.floor(page))) : 1;
            session.sendEvent('administrationReportsMeta', {
                page: page, pages: pages, total: entries.length, matching: matching.length,
                open: entries.filter(function(entry) { return entry.status !== 'Erledigt'; }).length
            });
            transfer.send(session, matching.slice((page - 1) * 5, page * 5).map(function(entry) {
                return { id: entry.id, subject: entry.subject, reason: entry.reason, status: entry.status || 'Neu',
                    createdAt: entry.createdAt, handledAt: entry.handledAt || 0, handledBy: entry.handledBy || '' };
            }), '');
        },
        complete: function(user, data, session) {
            var result = reports.complete(user, data.id);
            session.sendEvent('administrationReportHandled', result);
        }
    };
};
