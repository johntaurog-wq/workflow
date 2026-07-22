# Guida: avvio, prova e debug

Tutto quello che serve per far girare il progetto **appena scaricato**, provarlo
davvero (frontend **e** backend) e capire dove mettere le mani se qualcosa non va.

Se vuoi prima capire *cosa fa* il progetto, leggi il [README](README.md).

---

## 1. Prerequisiti

| Serve | Versione | Verifica |
|---|---|---|
| **Node.js** | 18+ | `node -v` |
| **Python** | 3.11+ | `python3 --version` |

**Non serve installare alcun database**: il backend usa **SQLite** e crea il file
`backend/workflow.db` da solo al primo avvio, già popolato con dati demo.
PostgreSQL è opzionale (vedi §7).

---

## 2. Avvio rapido (macOS / Linux)

```bash
git clone https://github.com/johntaurog-wq/workflow.git
cd workflow
./start.sh
```

Lo script fa tutto da solo: crea il virtualenv Python, installa le dipendenze
(`pip` e `npm`), genera la config runtime del frontend e avvia backend + frontend.
Alla fine stampa un riquadro con gli URL:

```
  App (LAN):    http://192.168.x.x:4300      <-- condividi questo
  Backend API:  http://192.168.x.x:8080
  Log backend:  /tmp/wf_backend.log
```

> **Prima esecuzione**: `npm install` può richiedere qualche minuto. Le successive
> partono in pochi secondi.

Varianti:

```bash
./start.sh --local    # solo su questa macchina (localhost, niente LAN)
./start.sh --prod     # build di produzione servita dal backend: tutto su :8080
```

`Ctrl+C` ferma tutto. In alternativa: `./stop.sh`.

---

## 3. Avvio manuale (qualsiasi OS, anche Windows)

Se non puoi usare gli script, due terminali:

**Terminale 1 — backend**
```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt     # Windows: .venv\Scripts\pip
.venv/bin/python -m uvicorn app.main:app --port 8080
```

**Terminale 2 — frontend**
```bash
cd workflow-app
npm install
npm start -- --port 4300
```

Poi apri <http://localhost:4300>.

> Se il frontend gira su una porta/host diversi dal default, aggiorna
> `workflow-app/public/assets/config.json` con il `baseUrl` del backend
> (vedi §6.4): **non serve ricompilare**.

---

## 4. Verificare che funzioni

```bash
# il backend risponde?
curl http://localhost:8080/health
# -> {"status":"ok"}

# ci sono i dati demo?
curl -s -X POST http://localhost:8080/wf/process/HistoryList \
  -H 'Content-Type: application/json' -d '{"startIndex":0,"limit":3}'
```

Nel browser dovresti vedere la **Dashboard** con 4 processi, il riepilogo
attivi/completati e la tabella delle istanze.

Dati demo inclusi: **4 definizioni di processo**, 58 istanze, 69 task, 6 utenti,
8 pazienti. L'utente "loggato" è fittizio: **`m.rossi`** (configurabile con
`CURRENT_USER`, vedi §7).

---

## 5. Giro di prova guidato

Cinque scenari che coprono le funzionalità principali.

### 5.1 Eseguire un task
1. **Task** dal menu → tab *I miei task* (badge: 7).
2. Su una riga premi ▶︎ **Esegui**. In base al `kind` del task si apre l'handler:
   - `test-vars` → form con *Proposta / Test / Fase*
   - `select-patient` → scelta paziente
   - `manual` → completa direttamente
3. Il task sparisce dalla lista e i badge si aggiornano.

> Il pulsante 🐞 **Completa (debug)** chiude il task senza dati: serve a sbloccare
> velocemente un processo durante le prove.

### 5.2 Vedere un processo che **ramifica su una variabile** ⭐
Il processo demo *"Valutazione Richiesta"* ha un **exclusive gateway**.
1. **Processi** → ▶︎ su *Valutazione Richiesta* → si apre il dialog **variabili
   iniziali** (puoi lasciarlo vuoto) → **Avvia**.
2. **Task** → **Esegui** su *Compila valutazione* → scegli `approva` o `respingi`.
3. Torna nella lista: comparirà ***Esegui proposta*** (se `approva`) oppure
   ***Gestisci rifiuto*** (se `respingi`). Il motore ha valutato la condizione
   `${proposta == 'approva'}` sul flusso.

### 5.3 Seguire un'istanza sul diagramma
**Dashboard** → icona ↗︎ su una riga → dettaglio istanza: diagramma BPMN con i
nodi **completati (verde)** e **corrente (azzurro)**, tabella step (filtri,
ordinamento, paginazione), **auto-refresh** ogni 15s e pulsante **Variabili**.

### 5.4 Disegnare / modificare un processo
- **Crea processo**: modeler completo. Seleziona uno UserTask → pannello a destra:
  *Assegnazione* (assignee/candidati con autocomplete), *Esecuzione* (il `kind`
  dell'handler), **Form** (campi del form dinamico), *Listener*.
- Su un flusso uscente da un **gateway** trovi il campo **Condizione**
  (es. `${proposta == 'approva'}`).
- **Processi → ✏️ Modifica** su un processo esistente → *Pubblica nuova versione*
  (la versione viene incrementata; le versioni superate non sono più avviabili).

### 5.5 Riassegnare un task
**Dashboard** → colonna *Assegnatario* su una riga **attiva** → scrivi nel campo:
autocomplete degli utenti → seleziona. L'icona 👤✕ rimuove l'assegnazione.

---

## 6. Debug

### 6.1 Log del backend
```bash
tail -f /tmp/wf_backend.log          # se avviato con ./start.sh
```
Avviandolo a mano, i log escono direttamente nel terminale di `uvicorn`.

### 6.2 API interattive (Swagger)
Il backend espone la documentazione automatica: <http://localhost:8080/docs>
Da lì puoi invocare **qualsiasi endpoint** senza passare dal frontend — il modo
più rapido per capire se un problema è nel FE o nel BE.

### 6.3 Ispezionare il database
Di default è un file SQLite:
```bash
sqlite3 backend/workflow.db ".tables"
sqlite3 backend/workflow.db "SELECT name, status, started_by FROM process_instance LIMIT 5;"
```

### 6.4 Cambiare backend senza ricompilare
`workflow-app/public/assets/config.json` è letto **a runtime** all'avvio dell'app:
```json
{ "useMock": false, "api": { "baseUrl": "http://localhost:8080" } }
```
- Cambia `baseUrl` per puntare a un altro backend.
- Metti `"useMock": true` per la **demo offline**: il frontend usa dati finti,
  nessuna chiamata di rete, backend non necessario.

Se il file non viene caricato, in console del browser compare un warning esplicito
con i valori di fallback effettivamente usati.

### 6.5 Rigenerare i dati demo
```bash
cd backend && ./run.sh --reseed
# oppure, senza avviare il server:
.venv/bin/python -m app.seed --reset
```
Riporta il DB allo stato iniziale (ricrea anche lo schema).

### 6.6 Frontend
- Console del browser + tab **Network**: le chiamate sono POST verso `/wf/...`.
- `ng serve` ricompila a ogni salvataggio ed espone gli errori in console.

---

## 7. Configurazione (opzionale)

Senza `.env` funziona tutto. Crea `backend/.env` (modello: `backend/.env.example`)
solo se vuoi cambiare qualcosa:

```
# PostgreSQL invece di SQLite (opzionale)
DATABASE_URL=postgresql+psycopg://utente:password@localhost:5432/workflow
API_PORT=8080
CURRENT_USER=m.rossi     # l'utente "loggato" usato da "I miei task"
```

> Le credenziali stanno **solo** in `.env`, che non viene versionato.

---

## 8. Test automatici

```bash
# Backend — mini-engine BPMN (parsing, condizioni, routing dei gateway)
cd backend && .venv/bin/python -m pytest tests/ -q
# atteso: 8 passed

# Frontend — richiede Chrome installato
cd workflow-app && npx ng test --watch=false --browsers=ChromeHeadless
# atteso: TOTAL: 5 SUCCESS
```

Su macOS, se Karma non trova il browser:
```bash
export CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

---

## 9. Problemi frequenti

| Sintomo | Causa / soluzione |
|---|---|
| **Porta 4300 o 8080 occupata** | `./stop.sh` (libera entrambe), oppure avvia su un'altra porta e allinea `baseUrl` in `config.json`. |
| **La dashboard è vuota / errori di rete** | Il backend non è partito: controlla `/tmp/wf_backend.log` e prova `curl localhost:8080/health`. |
| **Vedo dati che non cambiano mai** | Sei in **mock mode**: metti `"useMock": false` in `config.json`. |
| **`ng: command not found`** | Usa `npx ng ...` oppure `npm start` (le dipendenze sono locali al progetto). |
| **`npm install` fallisce** | Verifica `node -v` ≥ 18. In caso, cancella `workflow-app/node_modules` e riprova. |
| **Errori DB dopo aver modificato i modelli** | Rigenera lo schema: `.venv/bin/python -m app.seed --reset`. |
| **Da un altro PC non si apre** | Usa `./start.sh` (non `--local`) e l'URL con l'IP LAN stampato; verifica il firewall. |
| **`ModuleNotFoundError` nel backend** | Virtualenv non attivo: usa i binari in `backend/.venv/bin/` o riattivalo. |

---

## 10. Dove mettere le mani

| Voglio... | File |
|---|---|
| Cambiare/aggiungere un **esecutore di task** | `workflow-app/src/app/features/workflow/task-handlers/` + `registerTaskHandler()` |
| Toccare il **pannello proprietà BPMN** | `workflow-app/src/app/shared/bpmn/custom-module/` |
| Modificare le **chiamate HTTP** | `workflow-app/src/app/core/workflow/workflow-http.service.ts` |
| Cambiare i **dati demo** | `backend/app/seed.py` (poi `--reset`) |
| Toccare il **motore BPMN** | `backend/app/bpmn_engine.py` (test in `backend/tests/`) |
| Vedere il **contratto HTTP** | [backend/CONTRACT.md](backend/CONTRACT.md) |
