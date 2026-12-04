// Textvorlagen der Makrobuttons und ihre Speicherung.
import { settingStorage } from './settings-storage.mjs';

export const DEFAULT_TEMPLATES = {
  botCommand: {
    title: 'Bot',
    text: 'Botnick. Permanent gesperrt.'
  },
  scammerCommand: {
    title: 'Scammer',
    text: 'Inhalte weisen deutlich auf einen Scammer hin. Entsprechend permanent gesperrt.'
  },
  nagbCommand: {
    title: 'NAGB',
    text: 'Nickname ist _{reason}_ und damit AGB widrig. Permanent gesperrt.'
  },
  vknCommand: {
    title: 'VKN',
    text: 'Permanent gesperrt.\r\n\r\n[Begründung]'
  },
  paarCommand: {
    title: 'Paar',
    text: 'Da es sich hier augenscheinlich um einen Paarnick handelt. Entsprechend permanent gesperrt.'
  },
  provoCommand: {
    title: 'Provo',
    text: 'Permanent gesperrt. Handelt sich hier um den bekannten Provo-User _{provouser}_ der auf der Provoliste steht.'
  },
  srelCommand: {
    title: 'SREL',
    text: 'Permanent gesperrt.\r\n\r\n[Begründung]'
  },
  ftCommand: {
    title: 'FT',
    text: 'Als pornographisch / freizügig entfernt, 7 Tage ULS und permanent gesperrt.\r\n\r\n[Bildbeschreibung]'
  },
  scamCommand: {
    title: 'Scam',
    text: 'Scamfunde: [Scamlink]\r\n\r\nPermanent gesperrt und als Fakeversuch ausgeblendet.'
  },
  tyCommand: {
    title: 'TY',
    text: 'Gemeldete Person ist nach eigener Angabe jünger als 18. Entsprechend als zu jung gesperrt.'
  },
  vslCommand: {
    title: 'VSL',
    text: 'Berechtigte Zweifel an den Angaben. VSL.\r\n\r\n[Begründung]'
  },
  fakeAgeCommand: {
    title: 'FAKE-Alter',
    text: 'Als Fake gesperrt. BS gibt ein abweichendes Alter zu.',
    macroText: 'Gibt abweichendes Alter zu'
  },
  fakeGenderCommand: {
    title: 'FAKE-Geschlecht',
    text: 'Als Fake gesperrt. BS gibt ein abweichendes Geschlecht zu.',
    macroText: 'Gibt abweichendes Geschlecht zu'
  },
  agbCommand: {
    title: 'AGB Verstoß',
    text: 'Foto als AGB Verstoß entfernt.\r\nx. Verstoß => [uls] ULS\r\n\r\n[Beschreibung]'
  },
  kiFakeCommand: {
    title: 'KI (Fakeversuch)',
    text: 'Als Fakeversuch ausgeblendet.\r\n\r\nBild ist laut Hive zu [Wert]% KI generiert.\r\nUntertitel KI [nicht] vorhanden.'
  },
  kiAGBCommand: {
    title: 'KI (AGB Verstoß)',
    text: 'Als AGB Verstoß entfernt. [x]. Verstoß => [uls] ULS\r\n\r\nBild ist laut Hive zu [Wert]% KI generiert.\r\nUntertitel KI [nicht] vorhanden.'
  },
  recognizableCommand: {
    title: 'Foto: nicht erkennbar',
    text: '{count}. Verstoß nicht erkennbar\r\nFoto ins Album verschoben. {uls}\r\n\r\n[Beschreibung]'
  },
  selfCommand: {
    title: 'Foto: nicht selbst',
    text: '{count}. Verstoß nicht selbst\r\nFoto ins Album verschoben. {uls}\r\n\r\n[Beschreibung]'
  }
};

// legt die gespeicherten Änderungen über die Standardtexte
export function loadTextTemplates()
{
  var stored = {};

  try { stored = JSON.parse(settingStorage.getItem('commentTemplates')) ?? {}; }
  catch { stored = {}; }

  var templates = {};

  // nur bekannte Keys übernehmen – Altlasten fallen damit automatisch raus
  Object.keys(DEFAULT_TEMPLATES).forEach(function(key) {
    templates[key] = Object.assign({}, DEFAULT_TEMPLATES[key], stored[key] ?? {});
  });

  return templates;
}

// speichert ausschließlich die Abweichungen vom Standard
export function saveTextTemplates(templates)
{
  var changed = {};

  Object.keys(templates ?? {}).forEach(function(key) {
    var standard = DEFAULT_TEMPLATES[key];

    if(!standard)
      return;

    var diff = {};

    Object.keys(templates[key]).forEach(function(field) {
      if(templates[key][field] !== standard[field])
        diff[field] = templates[key][field];
    });

    if(Object.keys(diff).length)
      changed[key] = diff;
  });

  settingStorage.setChanged('commentTemplates', JSON.stringify(changed));
}
