App._buildUpdateFileReport = function(options) {
  options = options || {};
  var files = Object.prototype.toString.call(options.files) === '[object Array]' ? options.files : [];
  var maxCharacters = Math.max(100, Number(options.maxCharacters) || 1000), names = [], usedCharacters = 0;
  for (var i = 0; i < files.length; i++) {
    var separatorLength = names.length ? 2 : 0, nextLength = String(files[i]).length + separatorLength;
    if (usedCharacters + nextLength > maxCharacters) break;
    names.push(String(files[i])); usedCharacters += nextLength;
  }
  var omitted = Math.max(0, files.length - names.length), label = files.length === 1 ? '1 geänderte Datei' : files.length + ' geänderte Dateien';
  return { count: files.length, label: label, names: names, details: names.join(', ') + (omitted ? ' (+' + omitted + ' weitere)' : '') };
};
