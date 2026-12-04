App.panelPageSize = 3;

App._countPanelPages = function(itemCount) {
  return Math.max(1, Math.ceil(Math.max(0, Number(itemCount) || 0) / this.panelPageSize));
};
