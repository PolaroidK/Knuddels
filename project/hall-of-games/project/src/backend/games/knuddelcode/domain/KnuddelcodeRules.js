// Enthält ausschließlich die unveränderlichen Regeln des Codeknackens.
HOG.game.createKnuddelcodeRules = function () {
  var colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'], codeLength = 4, maxAttempts = 10, roll = ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function randomCode() { var code = [], index; for (index = 0; index < codeLength; index += 1) { code.push(colors[Math.floor(roll() * colors.length)]); } return code; }
  function feedback(secret, code) { var exact = 0, matches = 0, secretRest = [], codeRest = []; code.forEach(function (color, index) { if (secret[index] === color) { exact += 1; } else { secretRest.push(secret[index]); codeRest.push(color); } }); codeRest.forEach(function (color) { var index = secretRest.indexOf(color); if (index !== -1) { matches += 1; secretRest.splice(index, 1); } }); return { exact: exact, colors: matches }; }
  function validCode(code) { return Array.isArray(code) && code.length === codeLength && code.every(function (color) { return colors.indexOf(color) !== -1; }); }
  function complete(round) { return !!round && (round.solvedAt || round.exhausted === true); }
  return { colors: function () { return colors.slice(); }, codeLength: codeLength, maxAttempts: maxAttempts, randomCode: randomCode, feedback: feedback, validCode: validCode, complete: complete };
};
