"""Repositoryeigene Zusatzprüfung des Knuddels-Monorepos zur gemeinsamen Stammprüfung.

Prüft die in repository_rules („Gemeinsame Quellen“) benannten Verträge, die der Baustein
stammpruefung nicht kennt:

- project/extern: die Submodule liegen nur unter project/extern/ und sind als Gitlink eingetragen;
  die Signaturreferenzen unter project/extern/referenz/ gibt es genau einmal, ohne Kopien.
- Gemeinsames Testmodell der npm-Bereiche (Baustein npm-tests): Jeder Bereich mit testplan.json
  und genau einem npm-Arbeitsverzeichnis erfüllt checkTestLayout aus project/tools/testing/test-plan.cjs.

Wird von project/tools/check_repository.py geladen, das Finding bereitstellt.
"""
import json
import re
import subprocess
from pathlib import PurePosixPath

EXTERN = 'project/extern/'
REFERENCES = ('knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js')
TEST_PLAN = 'testplan.json'
SHARED_SOURCES = ('shared_sources',)
TEST_MODEL = ('testing_standard',)

# Ruft checkTestLayout des Bausteins npm-tests auf; Eingabe und Ausgabe als JSON über stdin/stdout.
NODE_SCRIPT = r"""
const { checkTestLayout } = require(process.argv[1]);
let input = '';
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
  const { root, files, areas } = JSON.parse(input);
  const out = {};
  for (const [area, projectRoot] of Object.entries(areas)) out[area] = checkTestLayout(area, { root, files, projectRoot });
  process.stdout.write(JSON.stringify(out));
});
"""


def git_lines(repo, *args):
    result = subprocess.run(['git', '-C', str(repo.root), *args], capture_output=True, check=False)
    return result.stdout.decode('utf-8', errors='replace').split('\0') if result.returncode == 0 else []


def submodule_findings(repo):
    out = []
    declared = []
    if (repo.root / '.gitmodules').is_file():
        declared = re.findall(r'(?m)^\s*path\s*=\s*(\S+)', repo.text('.gitmodules'))
    gitlinks = {entry.split('\t', 1)[1] for entry in git_lines(repo, 'ls-files', '--stage', '-z')
                if entry.startswith('160000 ') and '\t' in entry}
    for path in declared:
        if path not in gitlinks:
            out.append(Finding(SHARED_SOURCES, path, f'{path}: in .gitmodules eingetragen, aber kein Gitlink im Index'))
        if not path.startswith(EXTERN):
            out.append(Finding(SHARED_SOURCES, path, f'{path}: Submodul außerhalb von {EXTERN}'))
    for path in sorted(gitlinks - set(declared)):
        out.append(Finding(SHARED_SOURCES, path, f'{path}: Gitlink ohne Eintrag in .gitmodules'))
    return out


def reference_findings(repo):
    out = []
    for name in REFERENCES:
        leading = f'{EXTERN}referenz/{name}'
        if leading not in repo.file_set:
            out.append(Finding(SHARED_SOURCES, leading, f'{leading}: gemeinsame Signaturreferenz fehlt'))
        for path in repo.files:
            if PurePosixPath(path).name == name and path != leading:
                out.append(Finding(SHARED_SOURCES, path, f'{path}: Kopie der gemeinsamen Signaturreferenz {leading}'))
    return out


def npm_package(repo, area_root):
    """npm-Arbeitsverzeichnis: die Bereichswurzel oder ihr einziger direkter Unterordner mit package.json."""
    if f'{area_root}/package.json' in repo.file_set:
        return area_root
    nested = sorted({path.rsplit('/', 1)[0] for path in repo.files
                     if path.startswith(area_root + '/') and path.count('/') == area_root.count('/') + 2
                     and path.endswith('/package.json')})
    return nested[0] if len(nested) == 1 else (None if not nested else '')


def test_model_findings(repo, run=subprocess.run):
    out, areas = [], {}
    for area, area_root in sorted(repo.units.items()):
        if f'{area_root}/{TEST_PLAN}' not in repo.file_set:
            continue
        package = npm_package(repo, area_root)
        if package is None:
            continue  # Bereiche ohne npm-Paket (etwa .NET) prüft der Baustein dotnet-tests.
        if not package:
            out.append(Finding(TEST_MODEL, area_root, f'{area_root}: kein eindeutiges npm-Arbeitsverzeichnis für das gemeinsame Testmodell'))
            continue
        areas[area] = str(repo.root / package)
    if not areas:
        return out
    module = str(repo.root / 'project' / 'tools' / 'testing' / 'test-plan.cjs')
    # Gemischte Bereiche (npm und .NET in einer Produktwurzel): Ein xUnit-Projekt tests/<Name>.Tests/
    # gehört zum Baustein dotnet-tests und nicht zum npm-Testmodell; die benannte Abweichung des Bereichs gilt dafür.
    dotnet_dirs = {path.rsplit('/', 1)[0] + '/' for path in repo.files
                   if path.endswith('.Tests.csproj') and '/tests/' in path}
    files = [path for path in repo.files if not any(path.startswith(d) for d in dotnet_dirs)]
    payload = json.dumps({'root': str(repo.root), 'files': files, 'areas': areas})
    skipped = tuple(d.rstrip('/') + ':' for d in dotnet_dirs)
    result = run(['node', '-e', NODE_SCRIPT, module], input=payload.encode('utf-8'), capture_output=True, check=False)
    if result.returncode != 0:
        message = result.stderr.decode('utf-8', errors='replace').strip().splitlines()[-1:] or ['ohne Meldung']
        return out + [Finding(TEST_MODEL, 'project/tools/testing/test-plan.cjs', f'checkTestLayout nicht ausführbar: {message[0]}')]
    for area, problems in sorted(json.loads(result.stdout.decode('utf-8')).items()):
        for problem in problems:
            if problem.startswith(skipped):
                continue
            out.append(Finding(TEST_MODEL, repo.units[area], problem))
    return out


def local_findings(repo):
    return submodule_findings(repo) + reference_findings(repo) + test_model_findings(repo)
