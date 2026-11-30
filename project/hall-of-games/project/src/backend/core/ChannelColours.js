// Liest die zwei verbindlichen Farben des aktuellen Knuddels-ChannelDesigns.
HOG.core.getChannelColours = function () {
  var channel = KnuddelsServer.getChannel();
  var design = channel ? channel.getChannelDesign() : null;
  if (!design) { return null; }
  return {
    ground: HOG.core.colourHex(design.getBackgroundColor()),
    ink: HOG.core.colourHex(design.getDefaultFontColor())
  };
};

HOG.core.colourHex = function (colour) {
  return colour ? String(colour.asHexString()) : '';
};
