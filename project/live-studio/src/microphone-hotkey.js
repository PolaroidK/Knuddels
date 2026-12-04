(function exposeMicrophoneHotkey(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkMicrophoneHotkey = api;
})(globalThis, () => {
  const modifiers = { ControlLeft: 0xA2, ControlRight: 0xA3, ShiftLeft: 0xA0,
    ShiftRight: 0xA1, AltLeft: 0xA4, AltRight: 0xA5, MetaLeft: 0x5B, MetaRight: 0x5C };
  const names = { 8: "Rücktaste", 9: "Tab", 12: "Löschen", 13: "Enter", 16: "Umschalt",
    17: "Strg", 18: "Alt", 19: "Pause", 20: "Feststelltaste", 27: "Escape", 32: "Leertaste",
    33: "Bild ↑", 34: "Bild ↓", 35: "Ende", 36: "Pos1", 37: "←", 38: "↑", 39: "→", 40: "↓",
    44: "Druck", 45: "Einfügen", 46: "Entfernen", 91: "Windows links", 92: "Windows rechts",
    93: "Menü", 106: "Num *", 107: "Num +", 108: "Num Trennzeichen", 109: "Num −",
    110: "Num ,", 111: "Num /", 144: "Num", 145: "Rollen", 160: "Umschalt links",
    161: "Umschalt rechts", 162: "Strg links", 163: "Strg rechts", 164: "Alt links", 165: "AltGr",
    173: "Stumm", 174: "Leiser", 175: "Lauter", 176: "Nächster Titel", 177: "Voriger Titel",
    178: "Medien stoppen", 179: "Medien abspielen / pausieren",
    186: "Ü", 187: "+", 188: ",", 189: "−", 190: ".", 191: "#", 192: "Ö",
    219: "ß", 220: "^", 221: "´", 222: "Ä", 226: "<" };

  function isValidHotkey(value) {
    if (typeof value !== "string" || value.length > 64) return false;
    const parts = value.split("+");
    const key = parts.pop();
    if (parts.some(part => !["Ctrl", "Alt", "Shift", "Win"].includes(part))) return false;
    if (new Set(parts).size !== parts.length) return false;
    return /^[A-Z0-9]$/.test(key) || /^F(?:[1-9]|1[0-9]|2[0-4])$/.test(key)
      || /^VK_(?:0[8-9A-F]|[1-9A-E][0-9A-F]|F[0-9A-E])$/.test(key);
  }

  function hotkeyFromEvent(event) {
    // Electron unter Windows liefert hier den Windows-Virtual-Key, auch für
    // layoutabhängige OEM-Tasten und tote Akzenttasten. event.code trennt die Seiten.
    const vk = modifiers[event.code] || event.keyCode;
    if (!Number.isInteger(vk) || vk < 8 || vk > 254) return "";
    const key = vk >= 65 && vk <= 90 || vk >= 48 && vk <= 57 ? String.fromCharCode(vk)
      : vk >= 112 && vk <= 135 ? `F${vk - 111}` : `VK_${vk.toString(16).toUpperCase().padStart(2, "0")}`;
    const control = vk === 17 || vk === 162 || vk === 163;
    const alt = vk === 18 || vk === 164 || vk === 165;
    const shift = vk === 16 || vk === 160 || vk === 161;
    const win = vk === 91 || vk === 92;
    return [event.ctrlKey && !control && vk !== 165 ? "Ctrl" : "", event.altKey && !alt ? "Alt" : "",
      event.shiftKey && !shift ? "Shift" : "", event.metaKey && !win ? "Win" : "", key].filter(Boolean).join("+");
  }

  function formatHotkey(value) {
    if (!value) return "Nicht festgelegt";
    return value.split("+").map(part => {
      if (part === "Ctrl") return "Strg";
      if (part === "Shift") return "Umschalt";
      if (part === "Win") return "Windows";
      if (!part.startsWith("VK_")) return part;
      const vk = Number.parseInt(part.slice(3), 16);
      if (vk >= 96 && vk <= 105) return `Num ${vk - 96}`;
      return names[vk] || `Taste 0x${part.slice(3)}`;
    }).join(" + ");
  }
  return { isValidHotkey, hotkeyFromEvent, formatHotkey, isModifierEvent: event => Boolean(modifiers[event.code]) };
});
