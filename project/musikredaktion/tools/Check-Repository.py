"""Prüft lokale Regeln, Verweise und Projektstruktur ohne persönliche Quellen."""
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]

def unique_pairs(items):
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError(f'Doppelter JSON-Schlüssel: {key}')
        result[key] = value
    return result

rules = json.loads((ROOT / 'agent-rules.json').read_text(encoding='utf-8-sig'), object_pairs_hook=unique_pairs)
assert rules['schema_version'] == 1
assert rules['standard_source']['version'] == rules['common_standard']['version']
assert re.fullmatch('[a-f0-9]{64}', rules['standard_source']['sha256'])
assert rules['common_standard']['prompt']['agent_instructions']['entry_file']['content'].replace('agent-rules.json', rules['repository_rules']['rules_file']) in (ROOT / 'AGENTS.md').read_text(encoding='utf-8-sig')
assert rules['repository_rules']['scope'] == '.' and rules['repository_rules']['includes_descendants'] is True

def sections(items):
    assert isinstance(items, list)
    for item in items:
        assert isinstance(item['title'], str)
        assert isinstance(item['content'], list) and all(isinstance(line, str) for line in item['content'])
        sections(item['sections'])

sections(rules['repository_rules']['sections'])
scopes = set()
for area in rules['area_rules']:
    scope = area['scope']
    assert scope not in scopes and '\\' not in scope and ':' not in scope and not scope.startswith('/')
    assert '..' not in scope.split('/') and (ROOT / scope).is_dir()
    assert isinstance(area['includes_descendants'], bool)
    scopes.add(scope)
    sections(area['sections'])

names = subprocess.check_output(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], cwd=ROOT).decode('utf-8').split('\0')
files = sorted({name for name in names if name and (ROOT / name).is_file()})
assert [name for name in files if re.search(r'(^|/)AGENTS(?:\.override)?\.md$', name, re.I)] == ['AGENTS.md']
assert [name for name in files if re.search(r'(^|/)readme(?:\.[^/]*)?$', name, re.I)] == ['README.md']
assert rules['repository_rules']['rules_file'] == 'agent-rules.json'
assert 'agents-rules.json' not in files
assert not any(name.startswith(('build/', 'dist/')) for name in files)
links = 0
for name in files:
    file = ROOT / name
    if file.suffix.lower() in ('.md', '.txt') and (name == 'README.md' or name.startswith(('project/musikredaktion/', 'project/docs/'))):
        text = file.read_text(encoding='utf-8-sig')
        targets = re.findall(r'!?\[[^\]\n]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)', text)
        targets += re.findall(r'<img\b[^>]*\bsrc=["\x27]([^"\x27]+)', text, re.I)
        from urllib.parse import unquote
        for target in targets:
            if re.match(r'^(?:[a-z]+:|#|//)', target, re.I):
                continue
            target = unquote(target.split('#')[0])
            if target:
                assert (file.parent / target).exists(), f'{name}: fehlendes Linkziel {target}'
                links += 1
    if name.startswith('.github/workflows/') and file.suffix in ('.yml', '.yaml'):
        text = file.read_text(encoding='utf-8-sig')
        for action, commit in re.findall(r'uses:\s*([\w.-]+/[\w./-]+)@([^\s#]+)', text):
            assert re.fullmatch('[a-f0-9]{40}', commit), f'{name}: Action ohne Commit-SHA'
        for step in re.split(r'\n\s*-\s+(?:uses:|name:)', text):
            if 'actions/upload-artifact@' in step:
                assert re.search(r'retention-days:\s*1\s*(?:\n|$)', step), f'{name}: Artefaktfrist'
    if file.suffix == '.csproj':
        tree = ET.parse(file)
        for reference in tree.findall('.//ProjectReference'):
            assert (file.parent / reference.attrib['Include'].replace('\\', '/')).is_file(), f'{name}: Projektreferenz fehlt'

print(f'Lokale Regeln, Struktur, Projektreferenzen, {links} Linkziele und CI-Vorgaben geprüft.')
