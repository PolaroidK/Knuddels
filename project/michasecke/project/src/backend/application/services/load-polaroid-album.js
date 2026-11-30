App._loadPolaroidAlbumView = function() {
  return { eventType: 'polaroidView', payload: this._projectPolaroidAlbum({ records: this._loadPolaroidMoments(), catalog: this.polaroidMomentCatalog, page: 0 }) };
};
