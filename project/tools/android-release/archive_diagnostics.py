"""Bewahrt R8-Diagnosen getrennt von APK-Auslieferungen in einem privaten Benutzerordner auf."""
import csv
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess


def archive(repository, apk, area, module, package):
    mapping = repository / "build" / area / module / "outputs/mapping/release"
    if not (mapping / "mapping.txt").is_file():
        raise RuntimeError("R8-Mapping für die geprüfte Release-APK fehlt.")
    digest = hashlib.sha256(apk.read_bytes()).hexdigest()
    base = Path.home() / ".android/release-diagnostics" / package
    base.mkdir(parents=True, exist_ok=True, mode=0o700)
    if os.name == "nt":
        identity = subprocess.check_output(["whoami", "/user", "/fo", "csv", "/nh"], text=True)
        sid = next(csv.reader([identity.strip()]))[1]
        subprocess.run(["icacls", str(base), "/inheritance:r", "/grant:r",
                        "*" + sid + ":(OI)(CI)F", "*S-1-5-18:(OI)(CI)F"],
                       check=True, capture_output=True)
        subprocess.run(["icacls", str(base), "/remove:g", "*S-1-5-32-544", "*S-1-3-4"],
                       check=True, capture_output=True)
    else:
        base.chmod(0o700)
    target = base / digest
    target.mkdir(exist_ok=True, mode=0o700)
    if os.name == "nt":
        subprocess.run(["icacls", str(target), "/inheritance:r", "/grant:r",
                        "*" + sid + ":(OI)(CI)F", "*S-1-5-18:(OI)(CI)F"],
                       check=True, capture_output=True)
        subprocess.run(["icacls", str(target), "/remove:g", "*S-1-5-32-544", "*S-1-3-4"],
                       check=True, capture_output=True)
    for path in mapping.iterdir():
        if path.is_file() and path.suffix in {".txt", ".json", ".prt", ".pb", ".html"}:
            shutil.copy2(path, target / path.name)
            (target / path.name).chmod(0o600)
    files = subprocess.check_output(
        ["git", "-C", str(repository), "ls-files", "--cached", "--others", "--exclude-standard", "-z"])
    source = hashlib.sha256()
    for name in sorted(set(files.decode("utf-8").split("\0"))):
        path = repository / name
        if not name or not path.is_file() or not path.resolve().is_relative_to(repository.resolve()):
            continue
        source.update(name.encode("utf-8"))
        source.update(path.read_bytes().replace(b"\r\n", b"\n") if path.suffix in {".java", ".xml", ".md", ".json", ".py", ".gradle", ".keep"} else path.read_bytes())
    record = {"apk_sha256": digest, "source_sha256": source.hexdigest(),
              "base_commit": subprocess.check_output(["git", "-C", str(repository), "rev-parse", "HEAD"], text=True).strip(),
              "local_changes": bool(subprocess.check_output(["git", "-C", str(repository), "status", "--porcelain"])),
              "diagnostics": {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                              for p in target.iterdir() if p.is_file() and p.name != "build.json"}}
    (target / "build.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    (target / "build.json").chmod(0o600)
    print("R8-Diagnosen privat gesichert: " + str(target))
