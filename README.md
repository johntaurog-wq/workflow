# Workflow

Modulo **workflow** — un *designer + console di monitoraggio* per processi BPMN,
con un editor di diagrammi (bpmn-js), la gestione dei task e delle istanze, e un
punto di estensione per l'esecuzione dei task. Frontend **Angular 18** +
backend **FastAPI** (dev harness con mini-engine BPMN, SQLite di default).

> **Contesto (importante per chi analizza il progetto).** Questo modulo è stato
> **estratto** da un gestionale legacy in Angular 8, ormai **dismesso**.
> Nel sistema originale il modulo **non eseguiva** i task: si disegnavano i
> processi e si assegnavano i candidati, ma le istanze venivano **avviate ed
> eseguite altrove** (le "activity"/RAD dell'ospite). Il pulsante "Completa
> task" era di fatto un tasto di debug. Qui l'esecuzione è stata reinterpretata
> come un **registry di handler** (vedi sotto), così il modulo resta fedele al
> suo ruolo ma diventa **dimostrabile da solo**. Il backend in `backend/` **non è
> un sistema di produzione**: è stato creato per far girare il FE con dati reali
> e per incarnare il **contratto HTTP** (vedi [`backend/CONTRACT.md`](backend/CONTRACT.md)).

---

## Cosa può fare

**Dashboard** (`/dashboard`)
- Riepilogo attivi/completati + **grafico a torta** e barre per processo.
- Tabella **istanze** con filtri (stato, nome/chiave, **data da/a**), ordinamento
  colonne, paginazione, colonna **"avviato da"**.
- **Riassegnazione inline** dell'assegnatario (autocomplete utenti → `setAssignee`).
- Drill-down al **dettaglio istanza** con lo stato evidenziato sul diagramma.

**Task** (`/tasks`)
- 4 tab con **badge/contatori**: *I miei task*, candidati per *utente*/*sito*/*ruolo*.
- Filtri (stato, nome, **processo**, **data**), ordinamento, paginazione.
- Azioni per task: **Esegui** (dispatch all'handler del `kind`), **Completa (debug)**,
  **Prendi in carico** / **Rifiuta**.
- Widget **task rapidi** in toolbar (badge live, polling, "Esegui" inline).

**Processi** (`/processes`) — catalogo delle definizioni deployate
- Avvia (con **variabili iniziali** tipizzate), visualizza BPMN (con metadati:
  id, versione, data deploy), **modifica → pubblica nuova versione**, elimina.
- Filtri chiave/versione, ordinamento, **guardia "startable"** (disabilita l'avvio
  delle versioni superate).

**Dettaglio istanza** (`/processes/:id`)
- Diagramma BPMN con **stato dei nodi** (completato/corrente).
- Tabella step con filtri/ordinamento/paginazione, **auto-refresh** (polling 15s),
  dialog delle **variabili** dell'istanza.

**Editor BPMN** (`/create`, `/upload`, e "Modifica" dai processi)
- Modeler bpmn-js con palette/context-pad/renderer custom + properties panel.
- Gruppi proprietà UserTask: **Assegnazione** (assignee/candidati con autocomplete
  + toggle notifica), **Esecuzione** (`kind` handler + microservizio), **Form**
  (CRUD `camunda:formData`/`formField`), **Listener**.
- **Condizioni** sui SequenceFlow e **default flow** sui gateway (dal provider
  standard bpmn-js) → onorati dal mini-engine.

**Esecuzione dei task** — *task handler registry* (il confine di integrazione)
- `registerTaskHandler(kind, handler)`: un ospite futuro registra i propri esecutori.
- Handler inclusi (di test/demo): `manual` (completa senza dati), `test-vars`
  (form proposta/test/fase), `select-patient` (paziente → encounter), `form`
  (genera il dialog dai `formField` del nodo BPMN a runtime).
- Se per un `kind` non c'è handler → il modulo dice "si esegue altrove" invece di fingere.

---

## Avvio rapido

> 📘 Per istruzioni complete di **avvio, prova e debug** (compreso un giro di prova
> guidato e il troubleshooting) vedi **[GUIDA.md](GUIDA.md)**.

Prerequisiti: **Node 18+** e **Python 3.11**. **Nessun database da installare**:
il backend usa **SQLite** di default e crea/popola il DB da solo al primo avvio
(PostgreSQL è opzionale, vedi [backend/README.md](backend/README.md)).

```bash
git clone https://github.com/johntaurog-wq/workflow.git
cd workflow
./start.sh            # FE :4300 (ng serve) + backend :8080, raggiungibili in LAN
```

Poi apri l'URL stampato dallo script. Altre modalità:

```bash
./start.sh --local    # solo su questa macchina (localhost)
./start.sh --prod     # build di produzione servita dal backend su :8080
```

Lo script rileva l'IP (macOS/Linux), genera `assets/config.json` (config a runtime
del FE), crea il virtualenv del backend, installa le dipendenze e avvia tutto.
`Ctrl+C` ferma entrambi; `./stop.sh` li ferma per porta.

**Avvio manuale** (qualsiasi OS, anche Windows, se non puoi usare gli script):

```bash
# terminale 1 — backend
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --port 8080

# terminale 2 — frontend
cd workflow-app && npm install && npm start -- --port 4300
```

- **Demo offline (senza backend):** metti `"useMock": true` in
  `workflow-app/public/assets/config.json` → il FE usa dati finti (nessuna rete).
- **Reseed dati demo:** `cd backend && ./run.sh --reseed`.

---

## Architettura

```
workflow/
├─ workflow-app/         # Frontend Angular 18 (standalone components, signals)
│  └─ src/app/
│     ├─ core/workflow/  # WorkflowApi (astratta) + impl HTTP/Mock, modelli, task-handlers registry
│     ├─ features/workflow/   # dashboard, tasklist, processes, process-detail, create, upload, task-handlers
│     ├─ layout/         # shell (toolbar+sidenav) + task-widget
│     └─ shared/bpmn/    # editor/viewer bpmn-js + custom-module (palette/renderer/properties/moddle)
├─ backend/              # Dev harness FastAPI + mini-engine BPMN (SQLite/PostgreSQL)
│  └─ app/               # main, models, schemas, bpmn_engine, seed, routers/*, search
├─ start.sh / stop.sh    # avvio/arresto (dev e --prod)
├─ ROADMAP.md            # backlog, decisioni, fasi (stato aggiornato)
└─ backend/CONTRACT.md   # specifica HTTP che un futuro BE reale deve esporre
```

**Frontend.** `WorkflowApi` è un token DI astratto con due implementazioni
(`WorkflowHttpService` / `WorkflowMockService`) scelte da `environment.useMock`.
La configurazione (`useMock`, `baseUrl`) è letta **a runtime** da
`assets/config.json` prima del bootstrap (`main.ts`), quindi si cambia ambiente
senza ricompilare.

**Backend (dev harness).** FastAPI + SQLAlchemy 2, **SQLite** di default (zero config); PostgreSQL opzionale.
Il **mini-engine** (`app/bpmn_engine.py`) parsa il BPMN e fa avanzare un token:
gli *userTask* diventano `Task` attivi; un **exclusive gateway** sceglie il ramo
valutando le `conditionExpression` dei flussi (subset `${var OP literal}`, con
fallback sul `default`). È un *harness*, non produzione: il suo valore è il
**contratto** che implementa.

**Confine di integrazione.** L'unico punto in cui l'ospite si aggancia è il
**task handler registry** (`core/workflow/task-handlers.ts`). Tutto il resto
(disegno, monitoraggio) è indipendente dall'esecuzione.

---

## Test

```bash
# Backend (funzioni pure del mini-engine)
cd backend && .venv/bin/python -m pytest tests/ -q

# Frontend (modelli + AppComponent, headless)
cd workflow-app && CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx ng test --watch=false --browsers=ChromeHeadless
```

---

## Documenti di riferimento

- **[GUIDA.md](GUIDA.md)** — avvio (script e manuale), giro di prova guidato,
  debug, test e troubleshooting. **Parti da qui se vuoi solo farlo girare.**
- **[ROADMAP.md](ROADMAP.md)** — contesto, decisioni architetturali, backlog con
  stato (cosa è fatto e cosa è volutamente rimandato), fasi, rischi.
- **[backend/CONTRACT.md](backend/CONTRACT.md)** — superficie HTTP (endpoint,
  body, risposte) che un backend reale dovrà esporre.
- **[backend/README.md](backend/README.md)** — dettagli di setup/uso del dev harness.

## Stato

Il grosso del backlog (authoring, monitoring, scenario "Form", qualità/infra) è
completato — vedi i ✅ in [ROADMAP.md](ROADMAP.md) §6. Restano volutamente fuori:
**autenticazione** e **i18n** (dipendono dall'ospite reale), la distinzione
*Site vs Role* (richiede un endpoint `um/site` assente nel dev harness) e il tipo
di campo `patient` nel form generico.
