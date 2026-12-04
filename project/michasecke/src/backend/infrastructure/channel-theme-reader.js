App._getChannelTheme = function() {
  var channel, design, background = '#171718', foreground = '#f0ece6';
  try {
    channel = KnuddelsServer.getChannel();
    design = channel && channel.getChannelDesign ? channel.getChannelDesign() : null;
    if (design) {
      background = this._readChannelColor(design.getBackgroundColor(), background);
      foreground = this._readChannelColor(design.getDefaultFontColor(), foreground);
    }
  } catch (error) {}
  return { background: background, foreground: foreground };
};
App._readChannelColor = function(color, fallback) {
  var red, green, blue;
  if (!color || !color.getRed || !color.getGreen || !color.getBlue) return fallback;
  red = Number(color.getRed()); green = Number(color.getGreen()); blue = Number(color.getBlue());
  if (red < 0 || red > 255 || green < 0 || green > 255 || blue < 0 || blue > 255) return fallback;
  return '#' + channelThemeHex(red) + channelThemeHex(green) + channelThemeHex(blue);
};
function channelThemeHex(value) { var hex = Math.round(value).toString(16); return hex.length === 1 ? '0' + hex : hex; }
