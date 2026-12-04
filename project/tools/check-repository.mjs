#!/usr/bin/env node
// Zentrale Stammprüfung des Knuddels-Monorepos: Einstiege, Regeldatei, Stammdateien, Bereichswurzeln,
// Submodule, Workflows, README-Verweise, Versionsangaben, Zeilenenden und das gemeinsame Testmodell. Die fachlichen Prüfungen der Bereiche laufen in
// deren eigenen Werkzeugen; dieses Skript prüft nur, was allen Bereichen gemeinsam ist.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkTestLayout, PLAN_FILE } from './testing/test-plan.cjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const failures = [];
const fail = message => failures.push(message);
const at = relative => path.join(ROOT, relative);
const exists = relative => fs.existsSync(at(relative));
const read = relative => fs.readFileSync(at(relative), 'utf8');

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

// Vor dem Starter-Commit zählt der nicht ignorierte Bestand als versionierbar; mit HEAD gilt der versionierte Bestand
// zuzüglich noch nicht ignorierter neuer Dateien. Ignorierte Dateien sind in beiden Fällen kein Bestand.
const tracked = new Set(git('ls-files', '--cached', '--others', '--exclude-standard', '-z')
  .split('\0').filter(Boolean).map(entry => entry.replace(/\\/g, '/')));
// Submodule sind Gitlinks im Index oder, vor dem Starter-Commit, bereits geklonte Arbeitskopien mit eigenem .git.
const gitlinks = new Set(git('ls-files', '--stage', '-z').split('\0').filter(Boolean)
  .filter(entry => entry.startsWith('160000 ')).map(entry => entry.split('\t')[1]));
const declaredSubmodules = exists('.gitmodules') ? [...read('.gitmodules').matchAll(/^\s*path\s*=\s*(\S+)/gm)].map(match => match[1]) : [];
for (const sub of declaredSubmodules) if (exists(`${sub}/.git`)) gitlinks.add(sub);
const isOwn = file => !/(^|\/)node_modules\//.test(file) && ![...gitlinks].some(link => file.startsWith(link + '/'));
const own = [...tracked].filter(isOwn);
// Ein Verzeichnis gilt als im Bestand, wenn es Dateien des Bestands oder ein Submodul enthält.
const inBestand = file => tracked.has(file) || [...tracked].some(entry => entry.startsWith(file.replace(/\/$/, '') + '/'))
  || [...gitlinks].some(link => file === link || file.startsWith(link + '/') || link.startsWith(file.replace(/\/$/, '') + '/'));

// Regeldatei. JSON.parse übernimmt bei doppelten Objektschlüsseln still den letzten Wert; deshalb vorher eigens suchen.
function duplicateKeys(text) {
  const duplicates = [];
  const open = [];
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]/g)) {
    const token = match[0];
    if (token === '{') open.push(new Set());
    else if (token === '[') open.push(null);
    else if (token === '}' || token === ']') open.pop();
    else if (open.at(-1) && /^\s*:/.test(text.slice(match.index + token.length, match.index + token.length + 20))) {
      const key = JSON.parse(token);
      if (open.at(-1).has(key)) duplicates.push(key);
      open.at(-1).add(key);
    }
  }
  return duplicates;
}
// Kanonische Form mit sortierten Schlüsseln für den Herkunftsnachweis des gemeinsamen Standards.
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object'
    ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
    : JSON.stringify(value);
function checkSections(label, sections) {
  if (!Array.isArray(sections)) { fail(`${label}: sections muss eine Liste sein.`); return; }
  for (const section of sections) {
    if (typeof section?.title !== 'string' || !Array.isArray(section?.content) || section.content.some(line => typeof line !== 'string')) {
      fail(`${label}: Abschnitt „${section?.title}“ benötigt title und eine Liste von Textzeilen als content.`);
    }
    checkSections(`${label} › ${section?.title}`, section?.sections);
  }
}
let rules;
try {
  rules = JSON.parse(read('agent-rules.json'));
  for (const key of duplicateKeys(read('agent-rules.json'))) fail(`agent-rules.json: doppelter Objektschlüssel "${key}".`);
} catch (error) {
  fail(`agent-rules.json ist kein gültiges JSON: ${error.message}`);
}
const areas = [];
if (rules) {
  if (rules.schema_version !== 1) fail('agent-rules.json: schema_version muss 1 sein.');
  const source = rules.standard_source || {};
  if (typeof source.file_name !== 'string' || !Number.isInteger(source.version) || !/^[0-9a-f]{64}$/.test(source.sha256 || '')) {
    fail('agent-rules.json: standard_source benötigt file_name, ganzzahlige version und SHA-256.');
  }
  if (!rules.common_standard || rules.common_standard.version !== source.version) {
    fail('agent-rules.json: common_standard fehlt oder seine version weicht von standard_source.version ab.');
  }
  if (createHash('sha256').update(canonical(rules.common_standard ?? null), 'utf8').digest('hex') !== source.common_standard_sha256) {
    fail('agent-rules.json: common_standard stimmt nicht mit standard_source.common_standard_sha256 überein.');
  }
  const repo = rules.repository_rules || {};
  if (repo.rules_file !== 'agent-rules.json') fail('agent-rules.json: repository_rules.rules_file muss agent-rules.json sein.');
  if (repo.profile !== 'monorepo' || !rules.common_standard?.prompt?.profiles?.[repo.profile]) {
    fail('agent-rules.json: repository_rules.profile muss das im Standard enthaltene Profil monorepo nennen.');
  }
  checkSections('repository_rules', repo.sections);
  if (repo.scope !== '.' || repo.includes_descendants !== true || !Array.isArray(repo.sections) || !repo.sections.length) {
    fail('agent-rules.json: repository_rules benötigt scope ".", includes_descendants true und gefüllte sections.');
  }
  if (!Array.isArray(rules.area_rules) || !rules.area_rules.length) fail('agent-rules.json: area_rules fehlen.');
  for (const area of rules.area_rules || []) {
    const match = /^project\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(area.scope || '');
    if (!match) { fail(`area_rules: ungültiger scope "${area.scope}".`); continue; }
    if (areas.includes(match[1])) fail(`area_rules: doppelter scope ${area.scope}.`);
    areas.push(match[1]);
    if (area.includes_descendants !== true) fail(`area_rules ${area.scope}: includes_descendants muss true sein.`);
    checkSections(`area_rules ${area.scope}`, area.sections);
    if (!Array.isArray(area.sections) || !area.sections.length) fail(`area_rules ${area.scope}: sections fehlen.`);
    else if (area.sections[0].title !== 'Bereich und Auslieferung') {
      fail(`area_rules ${area.scope}: erster Abschnitt muss „Bereich und Auslieferung“ heißen.`);
    }
    if (!fs.existsSync(at(area.scope)) || !fs.statSync(at(area.scope)).isDirectory()) fail(`Bereichswurzel ${area.scope} fehlt.`);
  }
  const shared = new Set(['assets', 'contracts', 'docs', 'extern', 'gradle', 'tools']);
  for (const entry of fs.readdirSync(at('project'), { withFileTypes: true })) {
    if (entry.isDirectory() && !shared.has(entry.name) && !areas.includes(entry.name)) {
      fail(`project/${entry.name} ist weder Bereich mit area_rules-Eintrag noch ein festgelegter gemeinsamer Ort.`);
    }
  }
}

// Einstieg AGENTS.md
const entry = rules?.common_standard?.prompt?.agent_instructions?.entry_file;
if (!exists('AGENTS.md')) fail('AGENTS.md fehlt im Stamm.');
else if (entry && read('AGENTS.md').trim() !== entry.content) fail('AGENTS.md muss genau die Leseanweisung des Standards enthalten.');

// Genau eine README.md und eine AGENTS.md, keine Regeldateien in den Bereichen
const readmes = own.filter(file => /(^|\/)readme(\.|$)/i.test(file));
if (readmes.length !== 1 || readmes[0] !== 'README.md') fail(`Genau eine README.md im Stamm erwartet, gefunden: ${readmes.join(', ') || 'keine'}.`);
const agentFiles = own.filter(file => /(^|\/)agents(\.override)?\.md$/i.test(file));
if (agentFiles.length !== 1 || agentFiles[0] !== 'AGENTS.md') fail(`Genau eine AGENTS.md im Stamm erwartet, gefunden: ${agentFiles.join(', ') || 'keine'}.`);
for (const file of own.filter(file => /(^|\/)agents?-rules\.json$/.test(file) && file !== 'agent-rules.json')) fail(`Zweite Regeldatei: ${file}`);
for (const file of own.filter(file => /^project\/[^/]+\/.*(^|\/)\.github(\/|$)/.test(file))) fail(`Bereichseigene .github-Dateien sind nicht erlaubt: ${file}`);

// Stammdateien
const allowedStem = new Set(['README.md', 'AGENTS.md', 'agent-rules.json', 'SECURITY.md', '.gitignore', '.gitattributes', '.editorconfig',
  '.gitmodules', '.github', 'project']);
for (const name of new Set(own.map(file => file.split('/')[0]))) {
  if (!allowedStem.has(name)) fail(`Nicht erlaubter Eintrag im Repository-Stamm: ${name}`);
}
for (const required of ['README.md', 'AGENTS.md', 'agent-rules.json', '.gitignore', '.gitattributes', '.editorconfig', '.gitmodules']) {
  if (!tracked.has(required)) fail(`Pflichtdatei im Stamm fehlt oder ist ignoriert: ${required}`);
}

// Bereichswurzeln
for (const area of areas) {
  const root = `project/${area}`;
  // Fertige Stände entstehen unter build/<bereich>/; nur die installierbaren Scripts liegen versioniert in dist/.
  if (area !== 'browser-scripts' && exists(`${root}/dist`)) fail(`${root}/dist ist nicht zulässig; Ausgaben gehören nach build/${area}/.`);
  if (!tracked.has(`${root}/UEBERBLICK.md`)) fail(`${root}/UEBERBLICK.md fehlt oder ist nicht im Bestand.`);
  for (const file of own.filter(file => file.startsWith(root + '/'))) {
    const name = path.posix.basename(file);
    if (/^readme(?:\.|$)/i.test(name) || /^agents(?:\.|$)/i.test(name) || /^agents?-rules\.json$/.test(name)) fail(`Stammdatei im Bereich ${area}: ${file}`);
  }
}

// Die Knuddels-Signaturreferenzen liegen genau einmal unter project/extern/referenz.
const API_REFERENCES = ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js'];
for (const name of API_REFERENCES) {
  if (!tracked.has(`project/extern/referenz/${name}`)) fail(`Gemeinsame API-Referenz fehlt: project/extern/referenz/${name}`);
  for (const file of own.filter(entry => exists(entry) && path.posix.basename(entry) === name && entry !== `project/extern/referenz/${name}`)) {
    fail(`Kopie der gemeinsamen API-Referenz: ${file}`);
  }
}

// Einheitliche Dokumentnamen, Ablageorte und Überblicke je Bereich (project_directory_standard.document_names)
const DOC_NAME = /^(?:[A-Z0-9]+(?:-[A-Z0-9]+)*|RELEASE_NOTES)\.md$/;
const FORBIDDEN_DOCS = /^(?:build|build[-_]release|build[-_]dependencies|development|usage|verwendung|preview|architecture|release|release-[0-9.]+|reference|installation-und-nutzung)\.md$/i;
const OVERVIEW = ['Vorschau', 'Funktionen', 'Voraussetzungen und Installation', 'Erste Schritte', 'Konfiguration und Daten', 'Entwicklung',
  'Hilfe und Mitwirken', 'Lizenz und Verantwortliche'];
// Technisch benötigter Abschnitt: Der Gradle-Task generateDescriptionAsset liest ihn als Store-Beschreibung.
const OVERVIEW_EXTRA = { 'android-radio': ['Beschreibung'] };
// Fachdokumente je Objekt mit stabiler Kennung.
const DOC_FOLDERS = new Set(['screenshots', 'spiele', 'game-prompts']);
for (const area of areas) {
  const docs = `project/${area}/docs/`;
  if (!tracked.has(`${docs}ENTWICKLUNG.md`)) fail(`${docs}ENTWICKLUNG.md fehlt oder ist nicht im Bestand.`);
  if (!exists(`project/${area}/CHANGELOG.md`)) fail(`project/${area}/CHANGELOG.md fehlt.`);
  else {
    // Einheitlich: Titel „Änderungen“, Abschnitte „Noch nicht veröffentlicht“ oder „Version <Version>“, jeweils optional „ – <Datum/Thema>“.
    const log = read(`project/${area}/CHANGELOG.md`).replace(/^﻿/, '').replace(/```[\s\S]*?```/g, '');
    if (!/^# Änderungen\r?\n/.test(log)) fail(`project/${area}/CHANGELOG.md: Titel lautet „# Änderungen“.`);
    for (const [heading] of log.matchAll(/^## .*$/gm)) {
      if (!/^## (?:Noch nicht veröffentlicht|Version \d+(?:\.\d+)+(?: \/ Build \d+)?)(?: – .+)?\r?$/.test(heading)) fail(`project/${area}/CHANGELOG.md: Abschnitt „${heading.trim()}“ folgt nicht dem Schema „## Version <Version> – …“ beziehungsweise „## Noch nicht veröffentlicht“.`);
      if (/\d{4}-\d{2}-\d{2}/.test(heading)) fail(`project/${area}/CHANGELOG.md: Datum ausschreiben (z. B. 30. November 2026): „${heading.trim()}“.`);
    }
  }
  // RELEASE_NOTES.md ist der Text des GitHub-Release unter dessen Titel: keine Markdown-Hauptüberschrift, erste Zeile mit Produkt und Version.
  if (!exists(`${docs}RELEASE_NOTES.md`)) fail(`${docs}RELEASE_NOTES.md fehlt.`);
  else {
    const first = read(`${docs}RELEASE_NOTES.md`).replace(/^﻿/, '').split(/\r?\n/, 1)[0];
    if (/^#/.test(first) || !/\d+\.\d+/.test(first)) fail(`${docs}RELEASE_NOTES.md: erste Zeile nennt Produkt und Version ohne Überschrift, gefunden: „${first}“.`);
  }
  // Keine Startdateien: Der Quellstart steht als Befehl in ENTWICKLUNG.md. Der Gradle-Wrapper ist zulässig.
  for (const name of fs.readdirSync(at(`project/${area}`)).filter(name => /\.(?:cmd|bat)$/i.test(name) && name !== 'gradlew.bat')) {
    fail(`project/${area}/${name}: keine Startdateien in der Bereichswurzel; den Quellstart in ENTWICKLUNG.md beschreiben.`);
  }
  for (const file of own.filter(entry => entry.startsWith(`project/${area}/`) && exists(entry))) {
    const name = path.posix.basename(file);
    if (FORBIDDEN_DOCS.test(name)) fail(`Uneinheitlicher Dokumentname: ${file}`);
    if (name === 'CHANGELOG.md' && file !== `project/${area}/CHANGELOG.md`) fail(`CHANGELOG.md gehört in die Bereichswurzel: ${file}`);
    if (name === 'RELEASE_NOTES.md' && file !== `${docs}RELEASE_NOTES.md`) fail(`RELEASE_NOTES.md gehört nach ${docs}: ${file}`);
    if (!file.startsWith(docs)) continue;
    const rest = file.slice(docs.length).split('/');
    if (rest.length > 1 && !DOC_FOLDERS.has(rest[0])) fail(`Unterordner in ${docs} ist nicht vorgesehen: ${file}`);
    if (rest.length === 1 && name.endsWith('.md') && !DOC_NAME.test(name) && !name.endsWith('.example.md')) fail(`Dokumentname entspricht nicht dem Schema: ${file}`);
  }
  if (!exists(`project/${area}/UEBERBLICK.md`)) continue;
  const overview = read(`project/${area}/UEBERBLICK.md`).replace(/```[\s\S]*?```/g, '');
  const headings = [...overview.matchAll(/^## (.+?)\s*$/gm)].map(match => match[1]);
  const allowed = headings.filter(heading => !(OVERVIEW_EXTRA[area] ?? []).includes(heading));
  for (const heading of allowed) if (!OVERVIEW.includes(heading)) fail(`project/${area}/UEBERBLICK.md: Abschnitt „${heading}“ ist nicht vorgesehen.`);
  const order = allowed.map(heading => OVERVIEW.indexOf(heading)).filter(index => index >= 0);
  if (order.some((value, index) => index && value <= order[index - 1])) fail(`project/${area}/UEBERBLICK.md: Abschnittsfolge weicht vom Standard ab.`);
  const titles = (overview.match(/^# /gm) || []).length + (overview.match(/<h1[ >]/g) || []).length;
  if (titles !== 1) fail(`project/${area}/UEBERBLICK.md: genau eine Hauptüberschrift erwartet, gefunden: ${titles}.`);
  const badge = overview.match(/actions\/workflows\/([^/"]+\.ya?ml)\/badge\.svg/);
  if (!badge) fail(`project/${area}/UEBERBLICK.md: CI-Badge des Bereichs fehlt.`);
  else if (!badge[1].startsWith(`${area}-`) || !exists(`.github/workflows/${badge[1]}`)) fail(`project/${area}/UEBERBLICK.md: CI-Badge verweist nicht auf einen Workflow des Bereichs: ${badge[1]}`);
}

// Zeilenenden: Versionierte Textdateien liegen laut .gitattributes normalisiert (LF) im Index; CRLF entsteht
// nur beim Auschecken der dafür freigegebenen Dateien. Binärdateien (-text) bleiben unberührt.
let lineEndingFiles = 0;
for (const entry of git('ls-files', '--eol', '-z').split('\0').filter(Boolean)) {
  const [info, file] = entry.split('\t');
  const index = /^i\/(\S*)/.exec(info)?.[1], attributes = /attr\/(.*)$/.exec(info)?.[1].trim() ?? '';
  if (!isOwn(file) || /(^|\s)-text\b/.test(attributes)) continue;
  lineEndingFiles++;
  if (index === 'crlf' || index === 'mixed') fail(`${file}: versionierte Textdatei mit ${index === 'crlf' ? 'CRLF' : 'gemischten Zeilenenden'} im Index; laut .gitattributes normalisiert einchecken (git add --renormalize).`);
}

// Gemeinsames Testmodell: npm-Bereiche mit testplan.json in der Bereichswurzel folgen Stufenordnern, Testplan und
// einheitlichen npm-Skripten. Bereiche ohne Testplan sind noch nicht umgestellt und bleiben hier unberührt.
const testAreas = [];
for (const area of areas) {
  if (!exists(`project/${area}/${PLAN_FILE}`)) continue;
  // npm-Paket des Bereichs: die flache Bereichswurzel oder ihr einziger direkter Unterordner mit package.json
  // (mischwerk/userapp). Die Suche von areaPaths im Baustein npm-tests kennt nur die frühere innere project/-Ebene.
  const areaRoot = at(`project/${area}`);
  const packages = fs.existsSync(path.join(areaRoot, 'package.json')) ? [areaRoot]
    : fs.readdirSync(areaRoot, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && fs.existsSync(path.join(areaRoot, entry.name, 'package.json')))
      .map(entry => path.join(areaRoot, entry.name));
  // Bereiche ohne npm-Paket (etwa .NET mit testplan.json) prüft der Baustein dotnet-tests.
  if (packages.length === 0) continue;
  if (packages.length !== 1) { fail(`project/${area}: kein eindeutiges npm-Arbeitsverzeichnis für das gemeinsame Testmodell.`); continue; }
  testAreas.push(area);
  for (const problem of checkTestLayout(area, { root: ROOT, files: own, projectRoot: packages[0] })) fail(problem);
}

// Submodule
for (const sub of declaredSubmodules) {
  if (!gitlinks.has(sub)) fail(`Submodul ${sub} ist in .gitmodules eingetragen, aber weder Gitlink im Index noch geklonte Arbeitskopie.`);
  if (!sub.startsWith('project/extern/')) fail(`Submodul außerhalb von project/extern/: ${sub}`);
}

// Workflows: Bereichspräfix oder repository-, einheitliche Pins, Leserechte, retention-days
const PINS = new Set([
  'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
  'actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1',
  'actions/setup-dotnet@26b0ec14cb23fa6904739307f278c14f94c95bf1',
  'actions/setup-python@ece7cb06caefa5fff74198d8649806c4678c61a1',
  'actions/upload-artifact@b7c566a772e6b6bfb58ed0dc250532a479d7789f',
  'actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef350131',
  'actions/setup-java@b6effb05e454b25005698d916606bdc6ffcbf961',
  'gradle/actions/setup-gradle@4c125117fe7c5aed11272ec4213f602f012f89f2',
]);
const workflowDir = '.github/workflows';
const uploadingWorkflows = [];
const workflows = exists(workflowDir) ? fs.readdirSync(at(workflowDir)).filter(name => /\.ya?ml$/.test(name)) : [];
if (!workflows.length) fail('Keine Workflows unter .github/workflows/.');
for (const name of workflows) {
  const owner = areas.find(area => name.startsWith(`${area}-`));
  if (!owner && !name.startsWith('repository-')) fail(`Workflow ohne Bereichs- oder repository-Präfix: ${name}`);
  const content = read(`${workflowDir}/${name}`);
  for (const match of content.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)) {
    // Lokale wiederverwendbare Workflows laufen im selben Commit und tragen keinen Pin; die Datei muss existieren.
    const local = /^\.\/\.github\/workflows\/([^/@]+\.ya?ml)$/.exec(match[1]);
    if (local) { if (!workflows.includes(local[1])) fail(`${name}: aufgerufener Workflow ${match[1]} fehlt.`); continue; }
    if (!PINS.has(match[1])) fail(`${name}: Action ${match[1]} ist nicht auf den einheitlichen Pin festgelegt.`);
  }
  const checkouts = (content.match(/uses:\s*actions\/checkout@/g) || []).length;
  const noPersist = (content.match(/persist-credentials:\s*false/g) || []).length;
  if (noPersist < checkouts) fail(`${name}: jeder Checkout benötigt persist-credentials: false.`);
  const uploads = (content.match(/uses:\s*actions\/upload-artifact@/g) || []).length;
  const retention = (content.match(/retention-days:\s*1\b/g) || []).length;
  if (uploads) uploadingWorkflows.push(/^name:\s*(.+?)\s*$/m.exec(content)?.[1] ?? name);
  if (retention < uploads) fail(`${name}: jeder Artefakt-Upload benötigt retention-days: 1.`);
  const permissions = /^permissions:\n((?:[ \t]+.*\n)+)/m.exec(content);
  if (!permissions || !/^\s+contents:\s*read\s*$/m.test(permissions[1])) fail(`${name}: Standardrechte permissions.contents müssen read sein.`);
  // Pfadfilter in der Inline-Form des Standards (paths: ['a', 'b']) oder als Liste mit einem Eintrag je Zeile.
  const filters = [...content.matchAll(/^    paths:[ \t]*(?:\[([^\]\n]*)\][ \t]*\n|\n((?:      - .*\n)+))/gm)]
    .map(match => (match[1] !== undefined ? match[1].split(',') : match[2].split('\n').map(line => line.trim().replace(/^- /, '')))
      .map(item => item.trim()).filter(Boolean));
  const quoted = filters.every(filter => filter.every(item => /^'[^']+'$/.test(item)));
  const entriesOf = filter => filter.map(item => item.slice(1, -1));
  if (owner && /\bpaths\s*:/.test(content) && !filters.some(filter => entriesOf(filter).some(entry => entry.startsWith(`project/${owner}/`)))) fail(`${name}: Pfadfilter für project/${owner}/ fehlt.`);
  if (!/^concurrency:/m.test(content)) fail(`${name}: concurrency auf Workflow-Ebene fehlt.`);
  // Ein Bereich reagiert nur auf seine Eingaben und seine eigene Workflow-Datei. Regeldatei und fremde Workflows prüft die Stammprüfung.
  if (owner) {
    for (const filter of filters) {
      const entries = entriesOf(filter);
      if (!entries.includes(`${workflowDir}/${name}`)) fail(`${name}: Pfadfilter für die eigene Workflow-Datei fehlt.`);
      for (const entry of entries) {
        if (entry === 'agent-rules.json' || entry === '**' || (entry.startsWith('.github/') && entry !== `${workflowDir}/${name}`)) {
          fail(`${name}: Pfadfilter ${entry} startet den Bereich ohne eigene Änderung.`);
        }
      }
    }
    if (filters.length > 1 && new Set(filters.map(filter => filter.join(','))).size !== 1) fail(`${name}: Pfadfilter für push und pull_request weichen voneinander ab.`);
    if (!quoted || filters.length !== (content.match(/\bpaths\s*:/g) || []).length) fail(`${name}: Pfadfilter sind nicht in Listen- oder Inline-Form mit einfachen Anführungszeichen geschrieben.`);
  }
}
// Die Artefaktbereinigung startet genau nach den Workflows, die Artefakte hochladen.
if (workflows.includes('repository-artifact-cleanup.yml')) {
  const list = /^    workflows:\n((?:      - .*\n)+)/m.exec(read(`${workflowDir}/repository-artifact-cleanup.yml`))?.[1] ?? '';
  const triggers = [...list.matchAll(/- '([^']+)'/g)].map(match => match[1]).sort();
  if (triggers.join('\n') !== [...uploadingWorkflows].sort().join('\n')) {
    fail(`repository-artifact-cleanup.yml: Auslöser müssen genau den Workflows mit Artefakt-Uploads entsprechen: ${uploadingWorkflows.join(', ')}.`);
  }
}
for (const required of ['repository-structure.yml', 'repository-artifact-cleanup.yml']) {
  if (!workflows.includes(required)) fail(`Workflow ${required} fehlt.`);
}

// Maßgebliche Versionsstellen je Bereich
function versionOf(area) {
  const sources = {
    'hall-of-games': () => /^appVersion\s*=\s*(\S+)/m.exec(read('project/hall-of-games/src/backend/app.config'))?.[1],
    'michasecke': () => /^appVersion\s*=\s*(\S+)/m.exec(read('project/michasecke/config/app.config'))?.[1],
    'only-men': () => /^appVersion\s*=\s*(\S+)/m.exec(read('project/only-men/src/backend/app.config'))?.[1],
    'mischwerk': () => JSON.parse(read('project/mischwerk/userapp/package.json')).version,
    'live-studio': () => JSON.parse(read('project/live-studio/package.json')).version,
    'musikredaktion': () => /<Version>([^<]+)<\/Version>/.exec(read('project/musikredaktion/Directory.Build.props'))?.[1],
    'verwaltung': () => /<Version>([^<]+)<\/Version>/.exec(read('project/verwaltung/Directory.Build.props'))?.[1],
    'android-radio': () => /^release\.versionName\s*=\s*(\S+)/m.exec(read('project/android-radio/gradle.properties'))?.[1],
    'emulator': () => /<Version>([^<]+)<\/Version>/.exec(read('project/emulator/Directory.Build.props'))?.[1],
    'mychannel-deploy': () => /<Version>([^<]+)<\/Version>/.exec(read('project/mychannel-deploy/Directory.Build.props'))?.[1],
    'kcode-studio': () => /<Version>([^<]+)<\/Version>/.exec(read('project/kcode-studio/Directory.Build.props'))?.[1],
    'quickkeys': () => /<Version>([^<]+)<\/Version>/.exec(read('project/quickkeys/Directory.Build.props'))?.[1],
    'anti-extremismus-tool': () => /<Version>([^<]+)<\/Version>/.exec(read('project/anti-extremismus-tool/Directory.Build.props'))?.[1],
    'browser-scripts': () => {
      const versions = Object.values(JSON.parse(read('project/browser-scripts/package.json')).userscriptVersions || {}).map(entry => entry.version);
      return versions.length && versions.every(version => version === versions[0]) ? versions[0] : undefined;
    },
  };
  try { return sources[area]?.(); } catch { return undefined; }
}
const readme = exists('README.md') ? read('README.md') : '';
const repoRulesText = JSON.stringify(rules?.repository_rules || {});
for (const area of areas) {
  const version = versionOf(area);
  if (!version || !/^\d+\.\d+(\.\d+)?$/.test(version)) { fail(`Bereich ${area}: maßgebliche Produktversion nicht ermittelbar.`); continue; }
  const tag = `${area}/v${version}`;
  if (!readme.includes(tag)) fail(`README.md nennt den aktuellen Tag ${tag} nicht.`);
  if (!repoRulesText.includes(tag)) fail(`repository_rules nennen den aktuellen Tag ${tag} nicht.`);
  if (!readme.includes(`project/${area}/UEBERBLICK.md`)) fail(`README.md verlinkt project/${area}/UEBERBLICK.md nicht.`);
}

// README-Verweise auf Dateien im Bestand
const links = [...readme.matchAll(/\]\(([^)\s]+)\)/g), ...readme.matchAll(/src="([^"]+)"/g)].map(match => match[1]);
for (const target of links) {
  if (/^(https?:|mailto:|#)/.test(target)) continue;
  const clean = decodeURI(target.split('#')[0]);
  if (!exists(clean)) fail(`README.md verweist auf eine fehlende Datei: ${target}`);
  else if (!inBestand(clean)) fail(`README.md verweist auf eine nicht versionierte Datei: ${target}`);
}

if (failures.length) {
  console.error('Stammprüfung fehlgeschlagen:');
  for (const message of failures) console.error(` - ${message}`);
  process.exit(1);
}
console.log(`Stammprüfung bestanden: ${areas.length} Bereiche, ${workflows.length} Workflows, ${links.length} README-Verweise, ${gitlinks.size} Submodule, `
  + `${lineEndingFiles} Textdateien mit Zeilenenden, ${testAreas.length} Bereiche im gemeinsamen Testmodell.`);
