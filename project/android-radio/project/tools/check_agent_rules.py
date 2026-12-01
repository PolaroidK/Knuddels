"""Prüft die vollständig lokalen Agentenregeln ohne zentrale oder private Quelldatei."""
import json
import hashlib
from pathlib import Path
import re
import sys


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('Doppelter JSON-Schlüssel: ' + key)
        result[key] = value
    return result


def validate(root):
    def reject_constant(value):
        raise ValueError('Nicht endliche JSON-Zahl: ' + value)
    rules = json.loads((root / 'agent-rules.json').read_text(encoding='utf-8-sig'),
                       object_pairs_hook=unique_object, parse_constant=reject_constant)
    assert rules['schema_version'] == 1
    assert rules['standard_source']['version'] == rules['common_standard']['version']
    assert re.fullmatch(r'[a-f0-9]{64}', rules['standard_source']['sha256'])
    canonical = json.dumps(rules['common_standard'], ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8')
    assert hashlib.sha256(canonical).hexdigest() == rules['standard_source']['common_standard_sha256']
    assert rules['repository_rules']['rules_file'] == 'agent-rules.json'
    assert rules['repository_rules']['scope'] == '.'
    assert isinstance(rules['area_rules'], list)
    scopes = set()

    def sections(items):
        assert isinstance(items, list)
        for section in items:
            assert isinstance(section['title'], str)
            assert isinstance(section['content'], list) and all(isinstance(s, str) for s in section['content'])
            sections(section['sections'])
    for area in [rules['repository_rules'], *rules['area_rules']]:
        scope = area['scope']
        assert isinstance(scope, str) and scope not in scopes
        assert scope == '.' or (not scope.startswith('/') and '\\' not in scope and ':' not in scope
                               and all(p not in ['', '.', '..'] for p in scope.split('/')))
        assert isinstance(area['includes_descendants'], bool)
        scopes.add(scope)
        sections(area['sections'])
    instruction = rules['common_standard']['prompt']['agent_instructions']['entry_file']['content']
    standard_file = rules['common_standard']['prompt']['agent_instructions']['rules_file']['path']
    instruction = instruction.replace(f'[{standard_file}]({standard_file})', '[agent-rules.json](agent-rules.json)')
    assert instruction in (root / 'AGENTS.md').read_text(encoding='utf-8-sig')
    assert not (root / 'agents-rules.json').exists()


if __name__ == '__main__':
    try:
        validate(Path(__file__).resolve().parents[4])
        print('Lokale Agentenregeln: eindeutiges JSON, Geltungsbereiche, Herkunft und Leseverweis geprüft.')
    except (AssertionError, KeyError, TypeError, ValueError) as error:
        print('Ungültige lokale Agentenregeln: ' + type(error).__name__, file=sys.stderr)
        sys.exit(1)
