"""Dependency updates and audits cover every package manager in the repo.

Guards against a manifest being added (or a Dependabot entry being dropped)
without the automation following: each ecosystem PiLedger uses must have a
Dependabot entry pointing at the right directory, and CI must audit both the
Python and the npm dependency trees.
"""

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent

# ecosystem -> (Dependabot directory, file that proves the ecosystem is in use)
EXPECTED = {
    "uv": ("/", "uv.lock"),
    "npm": ("/frontend", "frontend/package-lock.json"),
    "github-actions": ("/", ".github/workflows/ci.yml"),
    "docker": ("/", "Dockerfile"),
}


def _dependabot_entries() -> dict[str, dict]:
    config = yaml.safe_load((ROOT / ".github/dependabot.yml").read_text())
    assert config["version"] == 2
    return {u["package-ecosystem"]: u for u in config["updates"]}


def test_every_ecosystem_has_a_dependabot_entry() -> None:
    entries = _dependabot_entries()
    for ecosystem, (directory, manifest) in EXPECTED.items():
        assert (ROOT / manifest).exists(), manifest
        assert ecosystem in entries, f"no Dependabot entry for {ecosystem}"
        assert entries[ecosystem]["directory"] == directory
        assert entries[ecosystem]["schedule"]["interval"]


def test_ruff_is_kept_out_of_the_grouped_python_updates() -> None:
    groups = _dependabot_entries()["uv"]["groups"]
    for group in groups.values():
        assert "ruff" in group.get("exclude-patterns", [])


def test_ci_audits_python_and_npm_dependencies() -> None:
    jobs = yaml.safe_load((ROOT / ".github/workflows/ci.yml").read_text())["jobs"]
    runs = {
        (step.get("run", "").strip(), step.get("working-directory"))
        for job in jobs.values()
        for step in job["steps"]
    }
    assert ("uv run pip-audit --strict", None) in runs
    assert ("npm audit", "frontend") in runs
