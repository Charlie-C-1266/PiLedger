"""start.sh picks the right virtualenv.

`uv sync` creates `.venv/`, the plain pip flow creates `venv/`; start.sh
must run whichever exists (preferring `.venv/`) and fail clearly when
neither does. Each test copies the script into a temp dir with stub
`uvicorn` executables that report which one ran.
"""

import shutil
import stat
import subprocess
from pathlib import Path

import pytest

START_SH = Path(__file__).resolve().parent.parent / "start.sh"


def _stub_uvicorn(root: Path, venv: str) -> None:
    bin_dir = root / venv / "bin"
    bin_dir.mkdir(parents=True)
    stub = bin_dir / "uvicorn"
    stub.write_text(f'#!/bin/sh\necho "{venv} $*"\n')
    stub.chmod(stub.stat().st_mode | stat.S_IXUSR)


def _run(root: Path) -> subprocess.CompletedProcess[str]:
    script = root / "start.sh"
    shutil.copy(START_SH, script)
    return subprocess.run(
        ["bash", str(script)], capture_output=True, text=True, timeout=10
    )


@pytest.mark.parametrize(
    ("venvs", "expected"),
    [
        ([".venv"], ".venv"),
        (["venv"], "venv"),
        ([".venv", "venv"], ".venv"),
    ],
)
def test_runs_uvicorn_from_available_venv(
    tmp_path: Path, venvs: list[str], expected: str
) -> None:
    for venv in venvs:
        _stub_uvicorn(tmp_path, venv)
    result = _run(tmp_path)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == (
        f"{expected} --app-dir src app:app --host 0.0.0.0 --port 8080"
    )


def test_fails_clearly_without_a_venv(tmp_path: Path) -> None:
    result = _run(tmp_path)
    assert result.returncode == 1
    assert "no virtualenv found" in result.stderr
