App._dateKey = function(date) {
  var source = date || new Date(), year = source.getFullYear(), month = source.getMonth() + 1, day = source.getDate();
  return year + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
};

App._dayNumber = function(date) {
  var source = date || new Date();
  return Math.floor(new Date(source.getFullYear(), source.getMonth(), source.getDate()).getTime() / 86400000);
};
