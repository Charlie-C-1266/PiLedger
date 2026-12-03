#!/bin/bash
cd "$(dirname "$0")"
# Use whichever virtualenv the setup created: `uv sync` makes .venv/, the
# plain pip flow makes venv/. .venv/ wins when both exist, since it is the
# one `uv` keeps in sync with uv.lock.
if [ -x .venv/bin/uvicorn ]; then
  UVICORN=.venv/bin/uvicorn
elif [ -x venv/bin/uvicorn ]; then
  UVICORN=venv/bin/uvicorn
else
  echo "start.sh: no virtualenv found — run 'uv sync' (or see docs/getting-started.md)" >&2
  exit 1
fi
# --app-dir src puts the source tree on sys.path so `app:app` resolves to
# src/app.py after the 2026 restructure. CWD stays at the project root
# so the default SQLite path (constants.DB) lands `piledger.db` alongside
# this script rather than inside src/.
exec "./$UVICORN" --app-dir src app:app --host 0.0.0.0 --port 8080
