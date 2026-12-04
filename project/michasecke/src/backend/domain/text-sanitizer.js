App._cleanText = function(value, maxLength) {
  var text = value === null || value === undefined ? '' : String(value);
  text = text.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[°|]/g, '').replace(/\s+/g, ' ').trim();
  return maxLength && text.length > maxLength ? text.substring(0, maxLength).trim() : text;
};

App._plainActivityText = function(value) {
  var text = value === null || value === undefined ? '' : String(value);
  return this._cleanText(text.replace(/°>_h([^|°]+)\|[^°]*°/g, '$1'), 300);
};
