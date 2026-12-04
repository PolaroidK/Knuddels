#!/usr/bin/env node
// Gemeinsamer Testrunner aller npm-Pakete (Baustein npm-tests, node:test). Findet die Testdateien der
// gewählten Stufen unter tests/ des Pakets, wählt Funktionstests nach Änderung über project/<bereich>/testplan.json
// und den Baustein testauswahl aus und startet sie in einem eigenen node --test-Prozess mit TEMP unter
// build/<bereich>/test-temp/. Paket ist das Arbeitsverzeichnis von npm run, sonst das einzige Paket des Bereichs.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { areaPaths, removeBuildPath } from './testing/paths.cjs';
import { STAGES, DEFAULT_STAGES, readPlan, discoverTests, selectUnits } from './testing/test-plan.cjs';

const USAGE = 'Aufruf: node project/tools/test-runner.mjs <bereich> [--stufe grundlagen,grundtest|funktionen|abnahme|alle] [--geaendert [<git-ref>]] [--liste]';
// Ohne angegebenen Vergleichsstand gilt TEST_BASIS aus der Umgebung (so erreicht er auch einen Runner, der in
// firebase emulators:exec eingebettet ist), sonst der Standardbranch.
const defaultRef = () => process.env.TEST_BASIS || 'origin/main';

export function parseArguments(argv) {
  const options = { area: null, stages: DEFAULT_STAGES, changedRef: null, list: false, explicitStages: false };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === '--liste') options.list = true;
    else if (argument === '--stufe') {
      const value = argv[++index];
      if (!value) throw new Error(USAGE);
      const names = value.split(',').map(name => name.trim());
      const unknown = names.filter(name => name !== 'alle' && !STAGES.includes(name));
      if (unknown.length) throw new Error(`Unbekannte Stufe: ${unknown.join(', ')}\n${USAGE}`);
      options.stages = names.includes('alle') ? STAGES : STAGES.filter(stage => names.includes(stage));
      options.explicitStages = true;
    } else if (argument === '--geaendert') {
      // Leerer Wert (etwa github.event.before bei manuellem Start) fällt auf TEST_BASIS beziehungsweise den Standardbranch zurück.
      const next = argv[index + 1];
      options.changedRef = next !== undefined && !next.startsWith('--') ? (index++, next || defaultRef()) : defaultRef();
    } else if (!argument.startsWith('--') && !options.area) options.area = argument;
    else throw new Error(USAGE);
  }
  if (!options.area) throw new Error(USAGE);
  if (options.changedRef && !(options.explicitStages && options.stages.includes('funktionen'))) {
    throw new Error('--geaendert wählt Funktionstests aus und verlangt --stufe funktionen (oder alle).');
  }
  return options;
}

// Paket des Laufs: das Arbeitsverzeichnis von npm run, wenn es ein npm-Paket des Bereichs ist,
// sonst das einzige Paket des Bereichs.
function packageOf(area, { root, cwd }) {
  const areaRoot = path.join(path.resolve(root ?? areaPaths(area).repositoryRoot), 'project', area);
  const relative = path.relative(areaRoot, path.resolve(cwd));
  const inside = !relative.startsWith('..') && !path.isAbsolute(relative);
  return inside && fs.existsSync(path.join(cwd, 'package.json')) ? path.resolve(cwd) : null;
}

// Ermittelt die Testdateien; liefert zusätzlich eine Beschreibung für die Ausgabe.
export function selectTests(options, { root, cwd = process.cwd() } = {}) {
  const projectRoot = packageOf(options.area, { root, cwd });
  const paths = areaPaths(options.area, { ...(root ? { root } : {}), ...(projectRoot ? { projectRoot } : {}) });
  if (!paths.projectRoot) throw new Error(`project/${options.area}: kein eindeutiges npm-Arbeitsverzeichnis gefunden.`);
  const plan = readPlan(paths.areaRoot);
  let units = null, note = '';
  if (options.changedRef && options.stages.includes('funktionen')) {
    const selected = plan ? selectUnits(options.area, options.changedRef, root ? { root } : {}) : [];
    if (selected === null) note = `Vergleichsstand ${options.changedRef} nicht verfügbar: alle Funktionstests.`;
    else {
      units = selected;
      note = `Geändert seit ${options.changedRef}; Einheiten: ${units.join(', ') || 'keine'}.`;
    }
  }
  return { paths, files: discoverTests(paths.projectRoot, options.stages, units), note };
}

export function run(argv, { root, cwd = process.cwd(), stdio = 'inherit' } = {}) {
  const options = parseArguments(argv);
  const { paths, files, note } = selectTests(options, { root, cwd });
  if (note) console.log(note);
  if (options.list) { if (files.length) console.log(files.join('\n')); return Promise.resolve(0); }
  if (!files.length) {
    // Bei Auswahl nach Änderung ist „nichts betroffen“ ein gültiges Ergebnis. Ohne Stufe 1 und 2 ist ein Paket
    // zulässig, dessen Produkt den Grundtest in einem anderen Paket oder einer anderen Technik führt
    // (etwa Firebase-Regeln einer Android-App); ausdrücklich verlangte Stufen müssen Tests haben.
    if (options.changedRef) { console.log('Keine Funktionstests betroffen.'); return Promise.resolve(0); }
    if (!options.explicitStages) { console.log(`Keine Tests der Stufen ${options.stages.join(', ')} in diesem Paket.`); return Promise.resolve(0); }
    throw new Error(`Keine Testdateien für ${options.stages.join(', ')} in project/${options.area}.`);
  }
  console.log(`${options.area}: ${files.length} Testdateien (${options.stages.join(', ')}).`);
  fs.mkdirSync(paths.testTempRoot, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(paths.testTempRoot, 'lauf-'));
  const env = { ...process.env, TEMP: temporary, TMP: temporary, TMPDIR: temporary };
  // Auch ein Aufruf aus einem laufenden Test startet einen eigenständigen Testlauf.
  delete env.NODE_TEST_CONTEXT;
  // Testdateien gegen gemeinsam genutzte Firebase-Emulatoren (firebase emulators:exec setzt FIREBASE_EMULATOR_HUB)
  // teilen deren Datenbestand und laufen daher nacheinander.
  const serial = process.env.FIREBASE_EMULATOR_HUB ? ['--test-concurrency=1'] : [];
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['--test', ...serial, ...files], { cwd: paths.projectRoot, env, stdio });
    const finish = code => {
      try { removeBuildPath(options.area, temporary, root ? { root } : {}); } catch (error) { console.error(`Aufräumen fehlgeschlagen: ${error.message}`); }
      resolve(code);
    };
    child.on('error', error => { console.error(`Teststart fehlgeschlagen: ${error.message}`); finish(1); });
    child.on('exit', code => finish(code === 0 ? 0 : 1));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
