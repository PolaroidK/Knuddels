// Stellt nur die gemeinsamen, serverautoritativen Wuerfelprimitive bereit.
HOG.core.dice = (function () {
  function random(source) { return typeof source === 'function' ? source : ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }); }
  function one(source) { return Math.floor(random(source)() * 6) + 1; }
  function many(count, source) {
    var values = [], index;
    for (index = 0; index < count; index += 1) { values.push(one(source)); }
    return values;
  }
  function valid(values, count) {
    var list = Array.isArray(values) ? values : [values];
    return (!count || list.length === count) && list.every(function (value) { return Math.floor(value) === value && value >= 1 && value <= 6; });
  }
  return { one: one, many: many, valid: valid };
}());
