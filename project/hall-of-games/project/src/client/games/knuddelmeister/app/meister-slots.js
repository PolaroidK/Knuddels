// Gemessene Geometrie der 1254×1254-Brett-PNG; dieselbe Abbildung für Figuren und Ziele.
(function () {
  var imageSize=1254, start=60, pitch=227, width=227;
  function display(field,seat) { return seat ? 24-field : field; }
  function rect(field,seat) { var visible=display(field,seat); return {left:(start+visible%5*pitch)/imageSize*100,top:(start+Math.floor(visible/5)*pitch)/imageSize*100,size:width/imageSize*100}; }
  function label(field,seat) { var visible=display(field,seat); return String.fromCharCode(65+visible%5)+(5-Math.floor(visible/5)); }
  window.HogMeisterSlots={rect:rect,label:label,display:display};
}());
