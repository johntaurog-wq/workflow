#!/usr/bin/env bash
#
# Avvia il progetto workflow (backend FastAPI + frontend Angular) raggiungibile
# anche dagli altri PC della stessa sottorete LAN.
#
# Uso:
#   ./start.sh            dev in LAN (default): ng serve :4300 + backend :8080
#   ./start.sh --local    dev solo su questa macchina (localhost)
#   ./start.sh --prod     build di produzione servita dal backend su :8080
#                         (stessa origine di API, niente ng serve)
#   ./start.sh --prod --local   come sopra ma su localhost
#
# Ferma tutto con Ctrl+C.
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/workflow-app"
PORT_BE=8080
PORT_FE=4300

PYTHON="/Library/Frameworks/Python.framework/Versions/3.11/bin/python3"
[ -x "$PYTHON" ] || PYTHON="python3"

# --- parsing flag --------------------------------------------------------
LOCAL=0
PROD=0
for arg in "$@"; do
  case "$arg" in
    --local) LOCAL=1 ;;
    --prod)  PROD=1 ;;
    *) echo "Flag sconosciuto: $arg" >&2; exit 2 ;;
  esac
done

# --- rileva l'IP LAN (a meno che --local) --------------------------------
detect_ip() {
  local iface="" ip=""
  # macOS
  if command -v ipconfig >/dev/null 2>&1; then
    iface="$(route -n get default 2>/dev/null | awk '/interface:/{print $2}')"
    [ -n "$iface" ] && ip="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
    if [ -z "$ip" ]; then
      for i in en0 en1 en2 en3 en4 en5; do
        ip="$(ipconfig getifaddr "$i" 2>/dev/null || true)"
        [ -n "$ip" ] && break
      done
    fi
  fi
  # Linux
  if [ -z "$ip" ] && command -v ip >/dev/null 2>&1; then
    ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}')"
  fi
  if [ -z "$ip" ] && command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  fi
  echo "${ip:-127.0.0.1}"
}

if [ "$LOCAL" = "1" ]; then
  HOST_BIND="127.0.0.1"
  IP="localhost"
  echo "Modalità: solo locale (localhost)"
else
  HOST_BIND="0.0.0.0"
  IP="$(detect_ip)"
  echo "Modalità: LAN — IP rilevato: $IP"
fi

BASE_URL="http://$IP:$PORT_BE"

# --- scrive la config a runtime del frontend (roadmap #29) ---------------
write_config() {
  # $1 = cartella di destinazione, $2 = baseUrl
  mkdir -p "$1"
  cat > "$1/config.json" <<EOF
{
  "useMock": false,
  "api": {
    "baseUrl": "$2"
  }
}
EOF
}

# --- backend (setup on-demand) -------------------------------------------
cd "$BACKEND"
if [ ! -d .venv ]; then
  echo "Creo il virtualenv del backend..."
  "$PYTHON" -m venv .venv
  ./.venv/bin/pip install --upgrade pip >/dev/null
  ./.venv/bin/pip install -r requirements.txt
fi

# --- frontend: build (prod) o config per ng serve (dev) ------------------
cd "$FRONTEND"
[ -d node_modules ] || { echo "Installo le dipendenze npm..."; npm install; }

if [ "$PROD" = "1" ]; then
  echo "Build di produzione del frontend..."
  npx ng build --configuration production
  # il FE è servito dal backend (stessa origine): baseUrl = http://IP:8080
  write_config "$FRONTEND/dist/workflow-app/browser/assets" "$BASE_URL"
  echo "Frontend buildato → servito dal backend su $BASE_URL"
else
  # dev: ng serve legge public/assets/config.json a runtime (unica fonte del
  # baseUrl; environment.development.ts resta solo come fallback compilato)
  write_config "$FRONTEND/public/assets" "$BASE_URL"
  echo "Frontend → backend: $BASE_URL"
fi

# --- avvio backend in background -----------------------------------------
cd "$BACKEND"
echo "Avvio backend (uvicorn :$PORT_BE)..."
./.venv/bin/python -m uvicorn app.main:app --host "$HOST_BIND" --port "$PORT_BE" \
  > /tmp/wf_backend.log 2>&1 &
BE_PID=$!
echo "$BE_PID" > /tmp/wf_backend.pid

cleanup() {
  echo
  echo "Arresto backend (PID $BE_PID)..."
  kill "$BE_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM HUP

echo -n "Attendo il backend"
for _ in $(seq 1 40); do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT_BE/health"; then
    echo " → pronto."
    break
  fi
  echo -n "."
  sleep 1
done

echo
echo "=========================================================="
if [ "$PROD" = "1" ]; then
  echo "  App (prod):   $BASE_URL      <-- FE + API stessa porta"
elif [ "$LOCAL" = "1" ]; then
  echo "  App:          http://localhost:$PORT_FE"
else
  echo "  App (LAN):    http://$IP:$PORT_FE      <-- condividi questo"
fi
echo "  Backend API:  $BASE_URL"
echo "  Log backend:  /tmp/wf_backend.log"
echo "  (Ctrl+C per fermare)"
echo "=========================================================="
echo

if [ "$PROD" = "1" ]; then
  # niente ng serve: il backend serve anche il FE. Resta in attesa del BE.
  wait "$BE_PID"
else
  # ng serve in foreground: alla chiusura scatta cleanup() e ferma il BE
  cd "$FRONTEND"
  npx ng serve --host "$HOST_BIND" --port "$PORT_FE"
fi
