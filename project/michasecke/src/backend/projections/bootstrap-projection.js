App._projectPanelBootstrap = function(initialView, greeting, options) {
  options = options || {};
  return {
    brandName: 'Michasecke',
    channelName: 'michasecke',
    developerName: 'Polaroid',
    greeting: greeting || '',
    channelTheme: options.channelTheme || {},
    initialView: this._cleanText(initialView, 20) || 'living',
    presentation: options.presentation === 'overlay' || options.presentation === 'popup' ? options.presentation : 'headerbar'
  };
};
