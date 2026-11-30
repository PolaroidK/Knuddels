App._loadPolaroidPage = function(user, data) {
  if (!this._isHumanUser(user)) return { errorScope: 'moment', message: 'Die Momente sind nur für anwesende Gäste da.' };
  return { eventType: 'polaroidView', payload: this._projectPolaroidAlbum({ records: this._loadPolaroidMoments(), catalog: this.polaroidMomentCatalog, page: data && data.page }) };
};
