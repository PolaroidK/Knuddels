"""Tests der repositoryeigenen Zusatzprüfung check_repository_local.py an synthetischen Ständen."""
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))
import check_repository  # noqa: E402

spec = importlib.util.spec_from_file_location('check_repository_local', TOOLS / 'check_repository_local.py')
local = importlib.util.module_from_spec(spec)
local.Finding = check_repository.Finding
spec.loader.exec_module(local)


def make_repo(root, files, units=None):
    for name, content in files.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')
    return check_repository.Repository(root, sorted(files), {}, 'monorepo', {}, units or {})


class Result:
    def __init__(self, returncode, stdout=b'', stderr=b''):
        self.returncode, self.stdout, self.stderr = returncode, stdout, stderr


class ReferenceTests(unittest.TestCase):
    def test_leading_references_without_copies_pass(self):
        with tempfile.TemporaryDirectory() as temp:
            repo = make_repo(Path(temp), {f'project/extern/referenz/{name}': '' for name in local.REFERENCES})
            self.assertEqual(local.reference_findings(repo), [])

    def test_copy_in_area_and_missing_reference_are_reported(self):
        with tempfile.TemporaryDirectory() as temp:
            name = local.REFERENCES[0]
            repo = make_repo(Path(temp), {f'project/extern/referenz/{name}': '', f'project/app/{name}': ''})
            subjects = [finding.subject for finding in local.reference_findings(repo)]
            self.assertIn(f'project/app/{name}', subjects)
            self.assertIn(f'project/extern/referenz/{local.REFERENCES[1]}', subjects)


class SubmoduleTests(unittest.TestCase):
    def git(self, root, *args):
        subprocess.run(['git', '-C', str(root), *args], check=True, capture_output=True)

    def test_declared_submodule_outside_extern_without_gitlink(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.git(root, 'init', '-q')
            repo = make_repo(root, {'.gitmodules': '[submodule "x"]\n\tpath = project/x\n\turl = https://example.invalid/x.git\n'})
            messages = [finding.message for finding in local.submodule_findings(repo)]
            self.assertTrue(any('kein Gitlink' in message for message in messages))
            self.assertTrue(any('außerhalb' in message for message in messages))

    def test_gitlink_under_extern_passes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.git(root, 'init', '-q')
            self.git(root, 'update-index', '--add', '--cacheinfo', f'160000,{"1" * 40},project/extern/Ref')
            repo = make_repo(root, {'.gitmodules': '[submodule "r"]\n\tpath = project/extern/Ref\n\turl = https://example.invalid/r.git\n'})
            self.assertEqual(local.submodule_findings(repo), [])


class TestModelTests(unittest.TestCase):
    def test_npm_area_problems_become_findings(self):
        with tempfile.TemporaryDirectory() as temp:
            repo = make_repo(Path(temp), {'project/web/testplan.json': '{}', 'project/web/package.json': '{}',
                                          'project/net/testplan.json': '{}'},
                             {'web': 'project/web', 'net': 'project/net'})
            calls = []

            def run(command, input, **_):
                calls.append(json.loads(input))
                return Result(0, json.dumps({'web': ['project/web/tests/ fehlt.']}).encode())
            findings = local.test_model_findings(repo, run=run)
            self.assertEqual(list(calls[0]['areas']), ['web'])
            self.assertEqual([(f.subject, f.message) for f in findings], [('project/web', 'project/web/tests/ fehlt.')])

    def test_nested_package_and_failed_node_call(self):
        with tempfile.TemporaryDirectory() as temp:
            repo = make_repo(Path(temp), {'project/app/testplan.json': '{}', 'project/app/userapp/package.json': '{}'},
                             {'app': 'project/app'})
            findings = local.test_model_findings(repo, run=lambda *a, **k: Result(1, stderr=b'Fehler X'))
            self.assertEqual(len(findings), 1)
            self.assertIn('Fehler X', findings[0].message)

    def test_real_check_test_layout_runs(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            repo = make_repo(root, {'project/web/testplan.json': '{}', 'project/web/package.json': '{"name":"web"}'},
                             {'web': 'project/web'})
            (root / 'project' / 'tools' / 'testing').mkdir(parents=True)
            for name in ('test-plan.cjs', 'paths.cjs', 'clock.cjs'):
                (root / 'project/tools/testing' / name).write_bytes((TOOLS / 'testing' / name).read_bytes())
            findings = local.test_model_findings(repo)
            self.assertTrue(findings)
            self.assertTrue(all(finding.subject == 'project/web' for finding in findings), findings)


if __name__ == '__main__':
    unittest.main()
