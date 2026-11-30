// Erkennt private HOG-Anliegen unabhängig von Satzbau, Großschreibung und üblichen Schreibweisen.
HOG.core.createPrivateAssistantIntent = function () {
  var topics = [
    { id: 'newsletter', phrases: ['newsletter', 'abonnieren', 'abbestellen', 'neuigkeiten erhalten'], stems: ['newsletter', 'abonn', 'neuigkeit'] },
    { id: 'bug', phrases: ['bug melden', 'fehler melden', 'problem melden', 'etwas ist kaputt'], stems: ['bug', 'fehler', 'defekt', 'problem'] },
    { id: 'season', phrases: ['an der saison', 'zur saison', 'neue saison', 'turnier teilnehmen'], stems: ['saison', 'turnier', 'liga', 'wettbewerb'] },
    { id: 'leaderboard', phrases: ['wer ist erster', 'wer fuehrt', 'meine platzierung', 'meinen rang'], stems: ['ranglist', 'bestenlist', 'ranking', 'platzier', 'rang'] },
    { id: 'open-lobbies', phrases: ['offene lobby', 'offenen lobby', 'freie runde', 'freies spiel', 'wartende partie', 'mitspieler finden', 'mitspieler suchen'], stems: ['lobby', 'mitspieler', 'spielpartner', 'gegner'] },
    { id: 'join', phrases: ['einer partie beitreten', 'bei jemandem mitspielen', 'gegen andere spielen', 'eine runde starten'], stems: ['beitret', 'mitspiel', 'teilnehm', 'join', 'tret'] },
    { id: 'management', phrases: ['was macht hog', 'hog verwaltung', 'spiel sperren', 'spiel freigeben', 'testmodus'], stems: ['verwaltung', 'testmodus', 'sperr', 'freig'] },
    { id: 'games', phrases: ['spiele erklaeren', 'regeln erklaeren', 'wie spielt man', 'welche spiele'], stems: ['spiele', 'spiel', 'game', 'regel', 'anleitung'] }
  ];
  function normalize(value) { return String(value || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, ' '); }
  function words(text) { return text ? text.split(' ') : []; }
  function hasPhrase(text, phrase) { return (' ' + text + ' ').indexOf(' ' + phrase + ' ') >= 0; }
  function oneEdit(value, target) {
    var left = 0, right = 0, errors = 0;
    while (left < value.length && right < target.length) { if (value.charAt(left) === target.charAt(right)) { left += 1; right += 1; } else if (++errors > 1) { return false; } else if (value.length > target.length) { left += 1; } else if (value.length < target.length) { right += 1; } else { left += 1; right += 1; } }
    return errors + (value.length - left) + (target.length - right) <= 1;
  }
  function oneSwap(value, target) { var index; if (value.length !== target.length) { return false; } for (index = 0; index < value.length && value.charAt(index) === target.charAt(index); index += 1) {} return index + 1 < value.length && value.charAt(index) === target.charAt(index + 1) && value.charAt(index + 1) === target.charAt(index) && value.slice(index + 2) === target.slice(index + 2); }
  function hasStem(tokens, stem) { return tokens.some(function (word) { var prefix = word.slice(0, stem.length + 1); return word.indexOf(stem) === 0 || (stem.length >= 6 && (oneEdit(prefix, stem) || oneSwap(prefix, stem))); }); }
  function isRequest(value) { var raw = String(value || ''); return raw.indexOf('?') >= 0 || /\b(wie|wo|was|welch|wer|wann|warum|wieso|kann|gibt|hilfe|brauche|suche|erklaer|zeig|moechte|will)\b/.test(normalize(raw)); }
  function score(topic, text, tokens) { var phraseScore = topic.phrases.some(function (phrase) { return hasPhrase(text, phrase); }) ? 3 : 0, stemScore = topic.stems.reduce(function (total, stem) { return total + (hasStem(tokens, stem) ? 1 : 0); }, 0); return phraseScore + stemScore; }
  function detect(rawText) {
    var text = normalize(rawText), tokens = words(text), best = null;
    if (!isRequest(rawText)) { return null; }
    topics.forEach(function (topic) { var points = score(topic, text, tokens); if (points && (!best || points > best.points)) { best = { id: topic.id, points: points }; } });
    if (!best && hasPhrase(text, 'hog')) { return 'management'; }
    if (!best && (hasPhrase(text, 'hall of games') || hasPhrase(text, 'spielewelt'))) { return 'overview'; }
    return best ? best.id : null;
  }
  return { detect: detect, normalize: normalize };
};
