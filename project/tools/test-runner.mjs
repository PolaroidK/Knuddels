#!/usr/bin/env node
// Gemeinsamer Testrunner aller npm-Bereiche (node:test). Findet die Testdateien der gewählten Stufen
// automatisch, wählt Funktionstests nach Änderung über tests/testplan.json aus und startet sie in einem
// eigenen node --test-Prozess mit TEMP unter build/<bereich>/test-temp/.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { areaPaths, removeBuildPath } from './testing/paths.cjs';
import { STAGES, DEFAULT_STAGES, readPlan, discoverTests, selectUnits, changedFiles } from './testing/test-plan.cjs';

const USAGE = 'Aufruf: node project/tools/test-runner.mjs <bereich> [--stufe grundlagen,grundtest|funktionen|abnahme|alle] [--geaendert [<git-ref>]] [--liste]';
// Ohne angegebenen Vergleichsstand gilt der Standardbranch.
const DEFAULT_REF = 'origin/main';

export function parseArguments(argv) {
  const options = { area: null, stages: DEFAULT_STAGES, changedRef: null, list: false };
  let explicitStages = false;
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
      explicitStages = true;
    } else if (argument === '--geaendert') {
      // Leerer Wert (etwa github.event.before bei manuellem Start) fällt auf den Standardbranch zurück.
      const next = argv[index + 1];
      options.changedRef = next !== undefined && !next.startsWith('--') ? (index++, next || DEFAULT_REF) : DEFAULT_REF;
    } else if (!argument.startsWith('--') && !options.area) options.area = argument;
    else throw new Error(USAGE);
  }
  if (!options.area) throw new Error(USAGE);
  if (options.changedRef && !(explicitStages && options.stages.includes('funktionen'))) {
    throw new Error('--geaendert wählt Funktionstests aus und verlangt --stufe funktionen (oder alle).');
  }
  return options;
}

// Ermittelt die Testdateien; liefert zusätzlich eine Beschreibung für die Ausgabe.
export function selectTests(options, { root } = {}) {
  const paths = areaPaths(options.area, root ? { root } : {});
  if (!paths.projectRoot) throw new Error(`project/${options.area}: kein eindeutiges npm-Arbeitsverzeichnis gefunden.`);
  const plan = readPlan(paths.projectRoot);
  let units = null, note = '';
  if (options.changedRef && options.stages.includes('funktionen')) {
    const changed = changedFiles(options.changedRef, { cwd: paths.repositoryRoot });
    if (changed === null) note = `Vergleichsstand ${options.changedRef} nicht verfügbar: alle Funktionstests.`;
    else {
      const prefix = path.relative(paths.repositoryRoot, paths.projectRoot).split(path.sep).join('/');
      units = selectUnits(plan, changed, prefix);
      note = `${changed.length} geänderte Dateien seit ${options.changedRef}; Einheiten: ${units.join(', ') || 'keine'}.`;
    }
  }
  return { paths, files: discoverTests(paths.projectRoot, options.stages, units), note };
}

export function run(argv, { root, stdio = 'inherit' } = {}) {
  const options = parseArguments(argv);
  const { paths, files, note } = selectTests(options, { root });
  if (note) console.log(note);
  if (options.list) { if (files.length) console.log(files.join('\n')); return Promise.resolve(0); }
  if (!files.length) {
    // Bei Auswahl nach Änderung ist „nichts betroffen“ ein gültiges Ergebnis, sonst fehlt die Stufe.
    if (options.changedRef) { console.log('Keine Funktionstests betroffen.'); return Promise.resolve(0); }
    throw new Error(`Keine Testdateien für ${options.stages.join(', ')} in project/${options.area}.`);
  }
  console.log(`${options.area}: ${files.length} Testdateien (${options.stages.join(', ')}).`);
  fs.mkdirSync(paths.testTempRoot, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(paths.testTempRoot, 'lauf-'));
  const env = { ...process.env, TEMP: temporary, TMP: temporary, TMPDIR: temporary };
  // Auch ein Aufruf aus einem laufenden Test startet einen eigenständigen Testlauf.
  delete env.NODE_TEST_CONTEXT;
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['--test', ...files], { cwd: paths.projectRoot, env, stdio });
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
