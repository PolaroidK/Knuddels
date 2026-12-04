"use strict";

(function exposePlaylistRules(root, factory) {
  const rules = factory();
  if (typeof module === "object" && module.exports) module.exports = rules;
  else root.MischwerkPlaylistRules = rules;
})(globalThis, () => {
  const maxGenreLength = 4096;
  const decades = Object.freeze(Array.from({ length: 15 }, (_, index) => 1950 + index * 10));
  // Bindestrich, Leerraum und Großschreibung unterscheiden kein Genre: „Hip Hop“ ist „Hip-Hop“.
  const key = (value) => String(value || "").trim().toLocaleLowerCase("de-DE").replace(/[\s\-‐‑]+/gu, "");
  // Jedes genaue Genre gehört zu höchstens einer Hauptgruppe. Gemeinsame Beispiele mit der
  // Musikredaktion: project/contracts/genre-groups.examples.json.
  const groupRules = Object.freeze([
    ["Schlager", /schlager|volksmusik|discofox|oberkrainer/u],
    ["Metal", /metal|neuedeutscheh(?:ä|ae)rte/u],
    ["Punk", /punk/u],
    ["Reggae", /reggae(?!ton)|dancehall|^ska|^dub$|rocksteady/u],
    ["Latin", /reggaeton|latin|salsa|bachata|merengue|mambo|sertanejo|cumbia|flamenco|bossanova|samba/u],
    ["Hip-Hop", /hiphop|rap$|^rap|rap(?:rock|core)|^trap|boombap|^grime$|crunk/u],
    ["R&B & Soul", /r&b|rnb|soul|motown|newjackswing|quietstorm|gospel|doowop/u],
    ["Disco & Funk", /disco|funk(?!rock)|boogie|minneapolissound/u],
    ["Jazz & Blues", /jazz|blues(?!rock)|^swing$|bebop|bigband/u],
    ["Klassik", /klassik|classical|barock|^opera?$/u],
    ["Country & Folk", /country(?!rock)|folk(?!rock)|bluegrass|americana|singersongwriter/u],
    ["Dance & Electronic", /house|techno|trance|dance(?!pop)|edm|electro(?!pop|nicrock)|hinrg|ambient|downtempo|triphop|breakbeat|bigbeat|dubstep|drumandbass|ukgarage|hardstyle|idm|ebm|rave$|eurobeat|handsup|moombahton|futurebass|happyhardcore|^industrial$/u],
    ["Rock", /rock|grunge|newwave|britpop|indie(?!pop)|alternative(?!pop)|shoegaze|neuedeutschewelle|^emo$/u],
    ["Pop", /pop|chanson|adultcontemporary|easylistening/u],
  ]);
  const mainGroups = Object.freeze(groupRules.map(([name]) => name));
  function mainGroup(genre) {
    const value = key(genre);
    return groupRules.find(([, pattern]) => pattern.test(value))?.[0] || "";
  }

  function normalizeDecadeValue(value) {
    if (!(typeof value === "number" || typeof value === "string")) return null;
    const text = String(value).trim();
    if (/^\d{2}$/.test(text)) {
      const short = Number(text);
      const decade = short <= 40 ? 2000 + short : short <= 90 ? 1900 + short : NaN;
      return decades.includes(decade) ? decade : null;
    }
    if (!/^\d{4}$/.test(text)) return null;
    const decade = Math.floor(Number(text) / 10) * 10;
    return decades.includes(decade) ? decade : null;
  }

  function normalizeGenre(value) {
    if (typeof value !== "string") return "";
    const text = value.trim();
    return text && text.length <= maxGenreLength && !/[\u0000-\u001f\u007f]/.test(text) ? text : "";
  }

  function genreValues(track) {
    const values = Array.isArray(track?.genres) ? track.genres
      : typeof track?.genre === "string" && track.genre !== "—" ? [track.genre] : [];
    return values.filter(value => typeof value === "string").map(value => value.trim()).filter(Boolean);
  }

  function matchesTrack(track, playlist) {
    if (!track || !playlist) return false;
    if (playlist.type === "year" || playlist.type === "decade") {
      const decade = normalizeDecadeValue(playlist.value);
      return decades.includes(decade) && Number.isInteger(track.year)
        && track.year > decade && track.year < decade + 10;
    }
    if (playlist.type !== "genre") return false;
    // Freie Bezeichnungen und vorhandene Mehrfach-Tags bleiben erhalten.
    return matchesGenre(track, playlist.value);
  }

  // Der Name einer Hauptgruppe umfasst alle ihre Untergenres; jedes andere Genre gilt genau.
  function matchesGenre(track, value) {
    const expected = key(value);
    if (!expected) return false;
    const group = mainGroups.find(name => key(name) === expected);
    if (group && genreValues(track).some(genre => mainGroup(genre) === group)) return true;
    return (key(track?.genre) === expected || genreValues(track).some(genre => key(genre) === expected));
  }

  return Object.freeze({ maxGenreLength, decades, mainGroups, mainGroup, normalizeGenre, genreValues, normalizeDecadeValue, matchesGenre, matchesTrack });
});
