"""Nur den tatsächlich installierten Main-Installer desselben Commits ausliefern."""
from pathlib import Path
import argparse
import json
import os
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

ARTIFACT = "MyChannel-Deploy-Installer"
TAG_PREFIX = "mychannel-deploy/v"
WORKFLOW_FILE = "mychannel-deploy-windows.yml"
INSTALL_STEP = "Installation, Start, Update und Deinstallation isoliert prüfen"


def resolve_tag(api, repo, version):
    obj = api(f"/repos/{repo}/git/ref/tags/{TAG_PREFIX}{version}")["object"]
    for _ in range(4):
        if obj["type"] == "commit":
            return obj["sha"]
        if obj["type"] != "tag":
            break
        obj = api(f"/repos/{repo}/git/tags/{obj['sha']}")["object"]
    raise ValueError("Der Versionstag verweist nicht eindeutig auf einen Commit.")


def check_proof(run, jobs, artifacts, repo, sha):
    if run["head_sha"] != sha or run["head_branch"] != "main" or run.get("head_repository", {}).get("full_name", "").casefold() != repo.casefold():
        raise ValueError("Der Installer stammt nicht aus dem eigenen passenden Main-Stand.")
    if run["status"] != "completed" or run["conclusion"] != "success":
        raise ValueError("Der vollständige Main-Lauf ist nicht erfolgreich.")
    verified = [j for j in jobs if j["name"] == "verify" and j["conclusion"] == "success"
                and any(s["name"] == INSTALL_STEP and s["conclusion"] == "success" for s in j["steps"])]
    candidates = [a for a in artifacts if a["name"] == ARTIFACT and not a["expired"] and a["size_in_bytes"] > 0]
    if len(verified) != 1 or len(candidates) != 1:
        raise ValueError("Installationsnachweis oder vollständiges Installer-Artefakt fehlt.")
    return run["id"]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["mark", "wait"])
    args = parser.parse_args()
    repo, sha = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_SHA"]
    token = os.environ["GH_TOKEN"]
    version = ET.parse(Path(__file__).resolve().parents[2] / "Directory.Build.props").findtext("./PropertyGroup/Version")

    def api(path):
        request = urllib.request.Request("https://api.github.com" + path, headers={
            "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"})
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)

    def pages(path, field):
        result = []
        for page in range(1, 100):
            data = api(path + ("&" if "?" in path else "?") + f"per_page=100&page={page}")
            result.extend(data[field])
            if len(data[field]) < 100:
                if len(result) != data["total_count"]:
                    raise ValueError("Unvollständige CI-Metadaten.")
                return result
        raise ValueError("Zu viele CI-Metadaten; keine unsichere Auswahl.")

    def output(key, value):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
            stream.write(f"{key}={value}\n")

    if args.mode == "mark":
        try:
            ready = os.environ["GITHUB_REF"] == "refs/heads/main" and resolve_tag(api, repo, version) == sha
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise
            ready = False
        output("release_ready", str(ready).lower())
        return
    if os.environ["GITHUB_REF"] != "refs/tags/" + TAG_PREFIX + version or resolve_tag(api, repo, version) != sha:
        raise ValueError("Produktversion, Tag und Auslieferungscommit stimmen nicht überein.")
    deadline = time.monotonic() + 20 * 60
    while time.monotonic() < deadline:
        runs = pages(f"/repos/{repo}/actions/workflows/{WORKFLOW_FILE}/runs?branch=main&head_sha={sha}", "workflow_runs")
        runs = sorted((r for r in runs if r["head_sha"] == sha and r["head_branch"] == "main"), key=lambda r: r["id"], reverse=True)
        if runs and runs[0]["status"] == "completed":
            run = runs[0]
            jobs = pages(f"/repos/{repo}/actions/runs/{run['id']}/jobs", "jobs")
            artifacts = pages(f"/repos/{repo}/actions/runs/{run['id']}/artifacts", "artifacts")
            output("run_id", check_proof(run, jobs, artifacts, repo, sha))
            print("Installationsgeprüfter Main-Installer bestätigt:", run["id"])
            return
        time.sleep(10)
    raise TimeoutError("Kein vollständiger installierter Main-Build desselben Commits verfügbar.")


if __name__ == "__main__":
    main()
