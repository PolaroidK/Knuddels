App._projectPolaroidAlbum = function(options) {
  options = options || {};
  var records = Object.prototype.toString.call(options.records) === '[object Array]' ? options.records : [];
  var pageSize = this.panelPageSize, pages = this._countPanelPages(records.length);
  var page = Math.max(0, Math.min(pages - 1, parseInt(options.page, 10) || 0)), start = page * pageSize, entries = [];
  for (var i = start; i < records.length && i < start + pageSize; i++) entries.push(this._projectPolaroidMoment(records[i], options.catalog));
  return { entries: entries, total: records.length, page: page, pages: pages };
};
