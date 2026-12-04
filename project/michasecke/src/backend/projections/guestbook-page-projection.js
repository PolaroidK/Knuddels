App._projectGuestbookPage = function(entries, page) {
  entries = entries || [];
  var pageSize = 1;
  var totalPages = Math.max(1, entries.length);
  var pageIndex = Math.min(Math.max(0, parseInt(page, 10) || 0), totalPages - 1);
  return { page: pageIndex, totalPages: totalPages, totalEntries: entries.length, entries: entries.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize) };
};
