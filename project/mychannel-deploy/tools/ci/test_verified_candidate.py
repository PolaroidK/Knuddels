"""Releasekandidat tools/ci/verified-candidate.py: Nachweis desselben Commits, Installationsschritt und Artefakt."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("candidate", Path(__file__).resolve().parent / "verified-candidate.py")
candidate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(candidate)


class CandidateTests(unittest.TestCase):
    def proof(self, **changes):
        run = dict(id=42, head_sha="abc", head_branch="main", head_repository={"full_name": "owner/repo"}, status="completed", conclusion="success")
        jobs = [dict(name="verify", conclusion="success", steps=[dict(name=candidate.INSTALL_STEP, conclusion="success")])]
        artifacts = [dict(name=candidate.ARTIFACT, expired=False, size_in_bytes=100)]
        run.update(changes)
        return run, jobs, artifacts

    def test_complete_same_commit_is_accepted(self):
        self.assertEqual(candidate.check_proof(*self.proof(), "owner/repo", "abc"), 42)

    def test_wrong_commit_branch_or_repository_is_rejected(self):
        for changes in [dict(head_sha="old"), dict(head_branch="other"), dict(head_repository={"full_name": "fork/repo"})]:
            with self.assertRaises(ValueError): candidate.check_proof(*self.proof(**changes), "owner/repo", "abc")

    def test_failure_or_incomplete_run_is_rejected(self):
        for changes in [dict(conclusion="failure"), dict(status="in_progress")]:
            with self.assertRaises(ValueError): candidate.check_proof(*self.proof(**changes), "owner/repo", "abc")

    def test_missing_or_failed_installation_is_rejected(self):
        for steps in [[], [dict(name=candidate.INSTALL_STEP, conclusion="failure")], [dict(name=candidate.INSTALL_STEP, conclusion="skipped")]]:
            run, jobs, artifacts = self.proof(); jobs[0]["steps"] = steps
            with self.assertRaises(ValueError): candidate.check_proof(run, jobs, artifacts, "owner/repo", "abc")

    def test_missing_expired_or_ambiguous_artifact_is_rejected(self):
        run, jobs, artifacts = self.proof()
        for invalid in [[], artifacts * 2, [dict(name=candidate.ARTIFACT, expired=True, size_in_bytes=100)]]:
            with self.assertRaises(ValueError): candidate.check_proof(run, jobs, invalid, "owner/repo", "abc")

    def test_lightweight_and_annotated_tags_resolve_to_commit(self):
        for obj in [dict(type="commit", sha="abc"), dict(type="tag", sha="tag")]:
            def api(path): return {"object": dict(type="commit", sha="abc") if path.endswith("/git/tags/tag") else obj}
            self.assertEqual(candidate.resolve_tag(api, "owner/repo", "1.0"), "abc")
