import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { bundleModules } from '../../../tools/bundle-modules.mjs';
import { runInNewContext } from 'node:vm';
test('Maßnahmenzuordnung im AET-Kommentar deckt alle Kombinationen und Sonderfälle ab', async () => {
  const source = bundleModules(fileURLToPath(new URL('../../../src/admincall/main.mjs', import.meta.url)));
  const functions = ['getSelectedSanctionInputs', 'isPreservationOfEvidenceSanction',
      'getSelectedSanctionLabels', 'isOtherReportSanctionSelected'].map(name => {
      const fn = source.match(new RegExp(`function ${name}\\([^\\n]*\\)\\s*\\{[\\s\\S]*?\\n\\}`))?.[0];
      assert.ok(fn, `Maßnahmenfunktion ${name} vorhanden`);
      return fn;
  }).join('\n');

  // Kleine Formularattrappe für die von den Originalfunktionen verwendeten
  // jQuery-Zugriffe. Die Fälle enthalten ausschließlich erfundene Daten.
  function formFixture(inputs) {
      const query = items => ({
          length: items.length,
          attr: name => items[0]?.[name],
          text: () => items.map(item => item.text ?? '').join(''),
          filter: callback => query(items.filter((item, index) => callback.call(item, index, item))),
          map: callback => ({ get: () => items.map((item, index) => callback.call(item, index, item)) })
      });
      const $ = value => {
          if (typeof value !== 'string') return query([value]);
          const id = value.match(/^label\[for="([^"]*)"\]$/)?.[1];
          return query(inputs.filter(input => input.id === id).map(input => ({ text: input.label })));
      };
      const form = {
          find: selector => query(inputs.filter(input => input.checked !== false
              && input.type === 'checkbox'
              && (!selector.includes('[name^="sanction_"]') || input.name.startsWith('sanction_'))))
      };
      return { $, form };
  }

  const sanction = (id, label, extra = {}) => ({ type: 'checkbox', id, name: id, label, ...extra });
  const bws = sanction('sanction_preservationofevidence', 'Meldung zur Beweissicherung');
  const warning = sanction('sanction_reprimand', 'Verwarnung');
  const mute = sanction('sanction_mute', 'Mute (Channel: /mute, /mute +)');
  const cmute = sanction('sanction_cmute', 'CM-Mute');
  const other = sanction('sanction_alreadydone', 'Maßnahmen durch andere Meldung bereits getroffen');
  function verify(inputs, expected, description) {
      const { $, form } = formFixture(inputs);
      const api = runInNewContext(functions + '\n({ getSelectedSanctionLabels, isOtherReportSanctionSelected, getSelectedSanctionInputs })', { $ });
      const labels = Array.from(api.getSelectedSanctionLabels(form));
      assert.equal(api.isOtherReportSanctionSelected(form), expected === null && inputs.some(input => input.checked !== false && /alreadydone|andere Meldung/.test(input.id + input.label)), description);
      if (expected !== null) assert.equal(labels.join(', '), expected, description);
      assert(!labels.some(label => /BWS|Beweissicherung/.test(label)), description + ': BWS bleibt aus dem Kurzcomment');
  }

  // Alle 256 Kombinationen prüfen: Jede Maßnahme ermöglicht den Comment,
  // BWS bleibt aus dem Text heraus, „bereits getroffen“ verhindert ihn immer.
  const choices = [
      [warning, 'VW & Aufklärung'],
      [mute, '/mute'],
      [cmute, '/cmute'],
      [sanction('sanction_fmute', 'FeatureMute'), '/fmute'],
      [sanction('sanction_channellock', 'Channel-Sperre'), 'Channellock'],
      [sanction('sanction_profilecontentdelete', 'Profilinhalte entfernt'), 'Entfernung Profilinhalt'],
      [bws, ''],
      [other, null]
  ];
  for (let mask = 0; mask < 2 ** choices.length; mask++) {
      const selected = choices.filter((_, index) => mask & (1 << index));
      const expected = !selected.length || selected.some(([, label]) => label === null) ? null
          : selected.map(([, label]) => label).filter(Boolean).join(', ');
      verify(selected.map(([input]) => input), expected, `Maßnahmenkombination ${mask}`);
  }

  for (const [inputs, expected, description] of [
      [[warning, mute, bws, { ...other, checked: false }], 'VW & Aufklärung, /mute', 'Haken aus dem gemeldeten Fall'],
      [[bws, { ...warning, checked: false }], '', 'Nur aktive BWS zählt'],
      [[other, { ...bws, checked: false }], null, 'Bereits getroffen ohne aktive BWS'],
      [[sanction('sanction_other', 'Maßnahme durch andere Meldung'), bws], null, 'Fremdfallhinweis anhand des Labels'],
      [[sanction('sanction_temporarylock', 'Sperrung (temporär)'), bws], 'Sperrung', 'Weitere Maßnahme mit BWS'],
      [[{ ...bws, id: 'evidence' }, { ...mute, id: 'mute' }], '/mute', 'Bekannte Feldnamen bei abweichenden IDs'],
      [[{ ...bws, name: 'evidence' }, { ...mute, name: 'mute' }], '/mute', 'Bekannte IDs bei abweichenden Feldnamen'],
      [[sanction('sanction_future', 'Weitere Maßnahme'), bws], 'Weitere Maßnahme', 'Noch nicht fest zugeordnete Maßnahme'],
      [[{ ...bws, checked: false }], null, 'Abgewählte BWS löst nichts aus'],
      [[sanction('unrelated', 'Unabhängige Einstellung')], null, 'Andere Formularhaken sind keine Maßnahme']
  ]) verify(inputs, expected, description);

});
