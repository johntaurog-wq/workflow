#!/usr/bin/env bash
# Crea/usa il virtualenv, installa le dipendenze e avvia uvicorn su :8080
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PYTHON_BIN="/Library/Frameworks/Python.framework/Versions/3.11/bin/python3"
if [ ! -x "$PYTHON_BIN" ]; then
  PYTHON_BIN="python3"
fi

# Crea il venv se manca
if [ ! -d ".venv" ]; then
  "$PYTHON_BIN" -m venv .venv
fi

# Attiva il venv
source .venv/bin/activate

# Installa le dipendenze
pip install --upgrade pip >/dev/null
pip install -r requirements.txt

# Reseed opzionale: `./run.sh --reseed` svuota e ripopola il DB col dataset base
if [ "$1" == "--reseed" ]; then
  echo "Reseed del database in corso..."
  python -m app.seed --reset
fi

# Avvia il server
exec uvicorn app.main:app --host 0.0.0.0 --port 8080
