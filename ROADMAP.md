# Roadmap — Modulo Workflow (estrazione dal gestionale legacy)

> **Obiettivo**: salvare il più possibile del lavoro frontend fatto sul modulo workflow del
> vecchio gestionale, trasformandolo in un'applicazione Angular 18 autonoma, coerente e
> manutenibile.

---

## 1. Contesto e vincoli

| Vincolo | Implicazione |
|---|---|
| Il **sistema legacy è dismesso** | Non esistono più `Activity`, `ActivityManager`, `PageDef`, né il framework a plugin. Tutto ciò che vi si appoggiava non è portabile "com'era". |
| Il sottosistema **RAD / Sandbox è dismesso** | Non ci sono più "RAD bean" o form dinamici da aprire. Ogni funzione che apriva una RAD activity è **morta**. |
| **Non esiste un backend reale** | Il backend FastAPI in `backend/` è stato creato **solo per testare il FE**. Non è il sistema di produzione. |
| Le **vecchie API sono spente** | Il contratto HTTP è ricostruito dal codice FE. Serve come *specifica*, non come integrazione esistente. |
| Il modulo **non eseguiva i task** | Era uno strumento di **authoring + monitoring**: si disegnavano i processi e si osservavano le istanze. L'**esecuzione** avveniva nelle *activity* / *RAD* del gestionale ospite. Il pulsante "Completa" era di fatto un **debug** (e la via legittima per uno step manuale). |
| Il valore da preservare è il **frontend** | UI, editor BPMN, modello di dominio, logica di presentazione. |

### Ruolo del modulo (importante)
Il modulo workflow è, per progetto, un **workflow designer + console di monitoraggio**:

1. **Authoring** — si disegna il processo BPMN, si configurano gli step: candidati (utenti/gruppi,
   es. *"tutti gli operatori del pronto soccorso"*), listener, microservizi, e **a chi è agganciata
   l'esecuzione** di ogni task.
2. **Monitoring** — dashboard, istanze, stato sul diagramma, liste task.

Le **istanze venivano avviate ed eseguite altrove**. Es.: un processo *"Ricovero paziente"*
(`registrazione pronto soccorso → assegnazione medico → somministrazione cure → controllo e
dimissione`) veniva modellato qui, ma il task *"registrazione pronto soccorso"* — coi suoi candidati —
veniva **eseguito dalla schermata del pronto soccorso**, che a fine lavoro chiamava `completeTask`.

> Quindi "il task non apre un form" **non è un bug**: è il confine di integrazione. Vedi §5.1.

### Conseguenza principale
Il backend attuale va considerato un **backend di sviluppo (mock/dev harness)**: serve a far girare
e dimostrare il FE. Il suo vero valore è il **contratto HTTP documentato** (vedi §7), che un domani
un backend reale potrà implementare.

---

## 2. Stato attuale — cosa è già stato salvato

### Applicazione (Angular 18, standalone + signals, Angular Material)
- **Shell** con sidenav e routing.
- **Dashboard**: riepilogo attivi/completati, grafico per processo, **tabella Istanze** con filtro
  stato (Attive/Completate/Tutte) e drill-down.
- **Dettaglio istanza**: diagramma BPMN con **stato del token** (verde = completato, azzurro =
  corrente) + avanzamento testuale + variabili.
- **Task**: tab "I miei task" e candidati (utente/sito/ruolo), filtri stato e nome, azioni
  claim / complete / refuse.
- **Processi**: catalogo definizioni con Avvia, Vedi BPMN, **Modifica → pubblica nuova versione**, Elimina.
- **Crea processo**: editor BPMN completo (bpmn-js 18).
- **Carica processo**: upload `.bpmn`.

### Core dati
- **`WorkflowApi`** come contratto (abstract class = token DI) con due implementazioni:
  `WorkflowHttpService` e `WorkflowMockService`, selezionate da `environment.useMock`.
- Modelli di dominio tipizzati (Task, Process, ProcessInstance, Variable, User, Patient…).

### Porting del `bpmnCustomModule`
- **CustomPalette** (crea User Task), **CustomContextPad** (aggiungi User Task).
- **CustomRenderer**: etichetta assegnatario + badge notifica sul nodo.
- **Properties panel** custom sullo UserTask:
  - *Assegnazione*: assignee (autocomplete), utenti candidati e gruppi candidati
    (**liste con rimozione + autocomplete**), toggle Notifica.
  - *Esecuzione*: `typeOf`, microservizio.
  - *Listener*: lista di TaskListener/ExecutionListener con evento e classe (add/remove).
- **Viewer BPMN** riutilizzabile (dialog + inline) con evidenziazione stato istanza.
- **Editor di un processo deployato** → pubblica nuova versione (il backend incrementa la `version`).
- Icone **Font Awesome** del vecchio progetto (incluso il subset Pro via classe `pro_icon`).

### Punto di estensione: esecuzione dei task (scenario ibrido §5.5)
- **Registry dei task handler** (`registerTaskHandler(kind, handler)`) — confine di integrazione.
- **Handler di test** riportati dalle vecchie activity: `manual` (completa senza dati),
  `test-vars` (form proposta/test/fase), `select-patient` (scegli paziente → encounterId).
- Tasklist: azione **"Esegui"** (dispatch per `kind`) + **"Completa (debug)"**; se il `kind` non ha
  handler → il task "si esegue altrove".
- **Badge/contatori** sui tab della tasklist (`getCandidatesCount`).
- **Widget task rapidi (tl-lite)** in toolbar: badge live (polling 60s), "Esegui" inline, "Vedi tutti".
- `TaskExecutionService` condiviso (dispatch handler → completeTask) usato da tasklist e widget.

### Infrastruttura
- Backend di sviluppo FastAPI + PostgreSQL con **mini-engine BPMN** (start/claim/complete,
  avanzamento token su processi multi-task, versionamento all'upload).
- Dataset di seed che riproduce i dati mock (3 processi, 47 istanze, pazienti, utenti, ruoli).
- Script `start.sh` / `stop.sh` (avvio autonomo, anche esposto in LAN).

---

## 3. Principi guida per il completamento

1. **Il modulo disegna e monitora; l'esecuzione la delega.** Non deve farsi carico del lavoro degli
   step: deve offrire un **punto di estensione esplicito** a chi lo esegue.
2. **Nessuna dipendenza dal framework legacy.** Il modulo compila e gira da solo.
3. **Ogni feature che dipendeva da RAD/Activity va reinterpretata come punto di estensione**, oppure
   scartata. Mai "portata" com'era.
4. **Preferire soluzioni che non richiedono backend nuovo.** Se una funzione si può realizzare
   leggendo il BPMN già disponibile, si fa lato FE.
5. **Due confini netti**: il **contratto HTTP** verso il backend (`WorkflowApi`, mock e http
   intercambiabili) e il **registry degli handler** verso l'applicazione ospite.
6. **Standard BPMN/Camunda invece di concetti proprietari.**

---

## 4. Cosa NON ha più senso portare (da scartare)

| Elemento legacy | Perché si scarta |
|---|---|
| `openrad` (launcher sandbox RAD) | Non esiste più il sistema RAD. |
| **Dialog "Select Intent"** (picker gerarchia risorse → `radBeanName`, `radBeanOwnerModule`) | Puntava a moduli/activity del gestionale legacy, inesistenti. |
| `buildTaskActivityStartingParams`, `SandboxRadActivityStartingParams` | API del framework dismesso. |
| `prova`, `test-variables` | Form ad-hoc di completamento task: superati dal form dinamico generico (§5.1). |
| `fratfem` | Tabella demo statica, senza valore. |
| `wfsecond` | Stub vuoto. |
| `customImageViewer` | Non referenziato nemmeno nel legacy. |
| `customPaginator` | Sostituito da `mat-paginator`. |
| `refuseTask` (activity dedicata) | Il rifiuto è già un'azione nella tasklist. |
| I **valori fissi** `typeOf` = `Activity` / `RAD` | I *valori* non hanno più un referente. L'**attributo resta**: è la chiave con cui l'ospite decide chi esegue il task (§5.1). |

---

## 5. Cosa va REINTERPRETATO (il cuore del lavoro)

### 5.1 Esecuzione dei task — **delegata per progetto**, non un buco ⭐

**Chiarimento fondamentale.** Il modulo non ha mai eseguito i task. Il task porta con sé
`typeOf = [kind, target]` (es. `["Activity", "com.example.activity.report"]`) e la tasklist faceva da
**dispatcher**: apriva la schermata dell'ospite che eseguiva davvero il lavoro; a fine lavoro quella
schermata chiamava `completeTask`. Il pulsante **"Completa"** era un **debug** — e resta la via
legittima per uno step manuale.

Con il gestionale legacy dismesso non esiste più nessun destinatario del dispatch. Ma la soluzione **non è**
farsi carico dell'esecuzione: è **rendere esplicito e host-agnostico il punto di integrazione**.

#### Proposta: registry dei *task handler*

Il modulo espone un punto di estensione; l'ospite (oggi nessuno, domani chiunque) vi registra i propri
esecutori.

```ts
// API pubblica del modulo
registerTaskHandler(kind: string, handler: TaskHandler);

type TaskHandler = (task: Task) => Promise<Record<string, unknown> | void>;
// ritorna le variabili con cui completare il task, oppure void per "gestito altrove"
```

- La tasklist, su **"Esegui"**, cerca l'handler per `task.typeOf[0]`.
- **Handler integrato `manual`**: completa il task senza dati (è l'attuale pulsante "Completa").
- **Nessun handler registrato** → il modulo lo dice chiaramente ("nessun esecutore per `<kind>`")
  invece di fingere di completare.
- Un ospite futuro registra i suoi: `registerTaskHandler('Activity', t => apriLaMiaSchermata(t))`.

`typeOf` **non si butta**: diventa una **stringa libera** (chiave di dispatch) + `target` (riferimento
opaco per l'ospite). Nel pannello proprietà smette di essere una select `Activity|RAD` e diventa:
*"Gestito da"* (kind) + *"Riferimento"* (target), con `manual` come default.

#### Handler `form` — **opzionale**, non prioritario

Se e solo se il modulo deve **stare in piedi da solo** (nessun ospite che eseguirà mai i task), ha
senso un handler integrato che generi un form dai campi `camunda:formData`/`formField` (standard
Camunda, già presente nel moddle) letti dal BPMN tramite `taskKey`. Zero modifiche al backend.

> Decisione aperta: vedi §5.5. Da questa dipende la priorità dell'handler `form` e dell'editor
> "Form" nel pannello proprietà.

---

### 5.2 Microservizi — da "Select Task" a **selezione da registry configurabile** P2

Il vecchio dialog navigava microservizio → tipo → task, salvando `activityName` e
`activityOwnerName` (concetti del gestionale legacy). Oggi resta una **select "Microservizio"** alimentata da
`getMicroservices()`.

**Proposta**: mantenere la select, eventualmente arricchirla con una seconda select "operazione"
se/quando il registry esporrà le operazioni. Eliminare `activityOwnerName`.

---

### 5.3 Configurazione input dei Listener P3

Il vecchio dialog generava `formField` speciali (`_inputs_`) con `url`/`option` presi dal registry
dei microservizi. Senza un registry reale è **speculativo**.

**Proposta**: rimandare. Oggi il gruppo "Listener" gestisce già evento + classe (add/remove), che è
il 90% del valore.

---

### 5.4 Contesto clinico (`selectpatient`) P3

Era un task che sceglieva un paziente e ne ricavava l'`encounterId`.

**Proposta**: se si adotta l'handler `form` (§5.1), realizzarlo come **tipo di campo**
(`type: patient`) che usa `getPatientList()` / `getEncounterId()`. Altrimenti è un handler che
l'ospite registrerà per conto suo.

---

### 5.5 ❓ Decisione aperta: il modulo è **autonomo** o **ospitato**?

È la domanda che determina metà del backlog.

| Scenario | Cosa comporta |
|---|---|
| **A — Solo designer + monitor** (fedele all'originale) | L'esecuzione resta fuori. Si costruisce il *registry degli handler* e ci si ferma lì. "Completa" resta manuale/debug. Priorità a authoring e monitoring. |
| **B — Modulo autonomo end-to-end** | Serve un esecutore integrato: handler `form` + editor "Form" nel pannello proprietà. Il modulo diventa usabile da solo, ma esce dal ruolo originale. |
| **C — Ibrido (raccomandato)** | Core = designer + monitor + registry handler. Handler `manual` integrato. Handler `form` come **estensione opzionale**, utile per prototipare e per gli step manuali. |

**Raccomandazione: C.** Preserva l'architettura originale (esecuzione delegata), rende il modulo
riusabile da qualunque ospite futuro, e nel frattempo lo rende dimostrabile da solo.

---

## 6. Backlog — cosa manca, per area

Legenda priorità: **P0** = blocca l'uso reale · **P1** = alto valore · **P2** = utile · **P3** = rifinitura
Stima: **S** ≈ ≤1g · **M** ≈ 2-4g · **L** ≈ >1 settimana

### 6.1 Integrazione / esecuzione (punto di estensione)

| # | Item | Prio | Stima | Stato | Note |
|---|---|---|---|---|---|
| 1 | **Registry dei task handler** (`registerTaskHandler`) + dispatch da "Esegui"; messaggio esplicito se per quel `kind` non c'è esecutore | P0 | S | ✅ | `core/workflow/task-handlers.ts`; tasklist con "Esegui" + "Completa (debug)". |
| 2 | `typeOf` come **stringa libera** (kind); pannello: *"Gestito da (kind)"* con i kind registrati | P0 | S | ✅ | Campo *target* separato: rimandato (serve solo all'ospite). |
| — | **Handler di test** `manual` / `test-vars` / `select-patient` (porting di prova/test-variables/selectpatient) | P0 | S | ✅ | `features/workflow/task-handlers/`; rende il modulo dimostrabile senza ospite. |
| 3 | *(scenario B/C)* Editor **"Form"** nel pannello BPMN (CRUD `camunda:formData`/`formField`) | P2 | M | ✅ | Gruppo "Form" in `user-task-properties-provider.ts` (add/remove field, id/label/type/default). |
| 4 | *(scenario B/C)* Handler generico **`form`**: genera il form dal BPMN via `taskKey` → `completeTask(id, valori)` | P2 | M | ✅ | `form-handler.ts` + `form-dialog.component.ts`: parsa i `formField` del nodo da `getProcessXml`. Zero modifiche BE. |
| 5 | *(opzionale)* Tipo campo `patient` riutilizzabile nel form generico | P3 | M | ⬜ | RIMANDATO: generalizza l'handler `select-patient` in un tipo di campo form. |

### 6.2 Tasklist

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 6 | ✅ **Badge/contatori per tab** (`getCandidatesCount`) | P1 | S | FATTO: badge sui 4 tab della tasklist. |
| 7 | ✅ Filtro **processKey** | P2 | S | FATTO: campo "Processo (key)" nella tasklist. |
| 8 | ✅ Filtro **data (dateStart)** | P2 | S | FATTO: input data "Creato dopo" (epoch → `dateStart`). |
| 9 | ✅ **Ordinamento colonne** (duration, ecc.) | P2 | S | FATTO: `matSort` server-side (`sortBy`). |
| 10 | ✅ Colonne **startDate** e **assegnatario** | P3 | S | FATTO: colonne `Creato` e `Assegnatario`. |

### 6.3 Dashboard

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 11 | ✅ **Riassegnazione assegnatario inline** (autocomplete + `setAssignee`) | P1 | M | FATTO: autocomplete utenti (debounced) sulle righe ACTIVE; `HistoryList` arricchito con `assignee`/`activeTaskId`. |
| 12 | ✅ Filtro **nome / processKey** sulle istanze | P2 | S | FATTO: filtro `name` (match nome **o** key) su HistoryList. |
| 13 | ✅ Filtri **data da / data a** | P2 | S | FATTO: `dateStart`/`dateEnd` su `start_time` (BE). |
| 14 | ✅ **Ordinamento colonne** | P2 | S | FATTO: `matSort` server-side. |
| 15 | ✅ Colonna **"avviato da"** (`startedBy`) | P3 | S | FATTO: colonna `ProcessInstance.started_by` (BE + seed + StartProcess). |
| 16 | ✅ Grafico a torta dei totali | P3 | S | FATTO: ciambella CSS `conic-gradient` (attivi vs completati). |

### 6.4 Dettaglio istanza

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 17 | ✅ Filtri + ordinamento + paginazione sulla tabella step/task | P2 | S | FATTO: vista client-side (computed) su `tasks()` completo (diagramma/stato restano corretti). |
| 18 | ✅ Auto-refresh dell'istanza attiva (polling) | P3 | S | FATTO: polling 15s con toggle + refresh manuale; wired anche `VariablesDialogComponent` (era morto). |

### 6.5 Processi (catalogo)

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 19 | ✅ Guardia **"startable"**: disabilita Avvia se esiste una versione più recente | P2 | S | FATTO: `isStartable()` (computed `latestByKey`); Avvia disabilitato + icona `history` sulle versioni superate. |
| 20 | ✅ **Avvia con variabili** (dialog key/value tipizzato) | P2 | M | FATTO: `StartVariablesDialogComponent` (righe nome/tipo/valore, String/Number/Boolean) aperto dal pulsante Avvia; zero righe = avvio senza variabili. |
| 21 | ✅ Filtro **versione** | P3 | S | FATTO: campo Versione (BE filtra `ProcessDefinition.version`). |
| 22 | ✅ Ordinamento colonne | P3 | S | FATTO: `matSort` server-side. |
| 23 | ✅ Metadati nel viewer (id, versione, data deploy) | P3 | S | FATTO: riga meta nel viewer BPMN; `deployedAt` in ProcessesList. |

### 6.6 Editor BPMN / properties panel

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 24 | ✅ Gruppo **"Condizioni"** su SequenceFlow (`conditionExpression`) | P2 | S | Già fornito dal `BpmnPropertiesProviderModule` standard (attivo in Crea/Modifica); l'engine ora onora le condizioni. |
| 25 | ⬜ Distinzione **Site vs Role** nei gruppi candidati | P3 | M | RIMANDATO: richiede il concetto di "site" (`um/site`), assente nel dev harness. |
| 26 | ✅ Entry **ID** editabile con validazione | P3 | S | Già fornito dal gruppo "General" del `BpmnPropertiesProviderModule` standard (come #24). |
| 27 | ✅ Supporto **gateway** nel mini-engine dev | P2 | M | FATTO: `advance()` valuta `conditionExpression` + `default` (subset `${var OP literal}`). Demo: processo "Valutazione Richiesta" (ramifica su `proposta`). |

### 6.7 Notifiche / task rapidi

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 28 | ✅ **`tl-lite`**: pannello task rapido in toolbar con **badge live** e polling (60s) | P1 | M | FATTO: `layout/task-widget`, con "Esegui" inline e "Vedi tutti". |

### 6.8 Qualità, industrializzazione, debito tecnico

| # | Item | Prio | Stima | Note |
|---|---|---|---|---|
| 29 | ✅ **Configurazione a runtime** (`baseUrl` da file JSON, non compilato) | P1 | S | FATTO: `main.ts` fa fetch di `assets/config.json` e muta `environment` prima del bootstrap (import dinamico di `app.config`). |
| 30 | ⬜ **i18n** (il legacy usava chiavi `WF_*`; oggi stringhe italiane hardcoded) | P2 | M | RIMANDATO: grande e prematuro finché non c'è un ospite reale. |
| 31 | ✅ **Test**: unit sui modelli/mock, sull'engine BPMN | P1 | M | FATTO: 8 test pytest (parsing/routing engine) + 5 test Karma (AppComponent + `toDatastoreQuery`). |
| 32 | ✅ Pulizia **codice morto** | P2 | S | FATTO: `PlaceholderComponent` rimosso; `VariablesDialogComponent` **wired** nel dettaglio istanza. |
| 33 | ✅ Rimuovere l'hook di debug `window.bpmnModeler` | P2 | S | FATTO. |
| 34 | ⬜ Decidere il **diagramma di default** dell'editor | P3 | S | Scelta di prodotto: mantenuto l'esempio didattico (start → userTask → end). |
| 35 | ⬜ **Autenticazione**: oggi assente (Bearer letto da `sessionStorage`, vuoto) | P1 | M | RIMANDATO: dipende da dove verrà ospitato il modulo. |
| 36 | ✅ **Build di produzione** + servire il FE staticamente | P1 | S | FATTO: `./start.sh --prod` (build prod + FE servito da FastAPI same-origin con SPA fallback). |
| 37 | ✅ Documentare il **contratto HTTP** | P1 | S | FATTO: [backend/CONTRACT.md](backend/CONTRACT.md). |

---

## 7. Il backend: cosa farne

Il backend attuale (`backend/`, FastAPI + PostgreSQL + mini-engine BPMN) **non è il sistema di
produzione**. Ha due scopi legittimi:

1. **Dev harness**: far girare il FE con dati reali e persistenti, senza mock.
2. **Specifica eseguibile**: incarna il contratto HTTP che il FE si aspetta.

### Contratto (superficie che un futuro backend deve esporre)

> Specifica canonica e aggiornata: **[backend/CONTRACT.md](backend/CONTRACT.md)**.
> La tabella qui sotto ne è una sintesi.


| Area | Endpoint |
|---|---|
| Task | `POST wf/task/MyTaskList`, `…/MyCandidate{,Site,Role}TaskList`, `GET wf/task/CandidatesCount`, `POST wf/task/ClaimingTask/{id}`, `POST wf/task/CompleteTask`, `POST wf/task/SettingAssignee` *(body array)*, `POST wf/task/ProcessHistoryTasks` |
| Process | `POST wf/process/{ProcessesList,HistoryList,VariableList}`, `GET wf/process/GroupByProcess`, `GET wf/process/BPMNtoXML/{id}`, `POST wf/process/StartProcess`, `DELETE wf/process/DeleteProcess/{id}`, `POST wf/process/ProcessUpload` |
| Registry | `GET wf/registration/{getListeners,getMicroservices}` |
| Utenti/Ruoli | `POST um/user`, `POST um/role` |
| Clinico | `POST adt/patient-list/search`, `GET emr/encounter/centralCode/{code}` |

- **Ricerca**: `POST` con body `{…filtri, startIndex, limit, sortBy}` → `{items, totalItemsNum}`.
- Risposte `text/plain` per claim/complete/setAssignee/StartProcess/BPMNtoXML/upload.
- I task espongono `taskKey` = id del nodo BPMN (necessario per stato sul diagramma e form dinamico).

### Raccomandazione
Mantenerlo come **mock backend versionato insieme al FE**, con `useMock: true` come alternativa
completamente offline. Se un giorno arriverà un backend reale, il FE non cambierà: basterà
`useMock: false` e il `baseUrl`.

---

## 8. Fasi proposte

| Fase | Contenuto | Item | Esito |
|---|---|---|---|
| **0 — Consolidamento** | Pulizia debito, config a runtime, build prod, test di base | 29, 31, 32, 33, 36 | Base solida e distribuibile |
| **1 — Confine di integrazione** ⭐ | Registry dei task handler + handler `manual` + `typeOf` generico | 1, 2 | Il modulo dichiara **cosa fa e cosa delega** |
| **2 — Monitoring / operatività** | Badge e contatori, `tl-lite`, riassegnazione inline, filtri e ordinamenti | 6–14, 17, 28 | Console di monitoraggio pari al legacy |
| **3 — Authoring completo** | ~~Condizioni su SequenceFlow~~✅, ~~avvio con variabili~~✅, ~~gateway nel dev engine~~✅ — resta la guardia *startable* | 19 (20, 24, 27 ✅) | Si modellano processi reali (con biforcazioni) — **operativo** |
| **4 — Esecuzione integrata** *(solo scenario B/C, §5.5)* | Editor "Form" + handler `form` | 3, 4 | Il modulo sta in piedi anche da solo |
| **5 — Industrializzazione** | i18n, auth, documentazione del contratto, rifiniture | 30, 35, 37, resto P3 | Pronto al riuso da parte di un ospite |

**Percorso minimo per un modulo coerente**: Fase 0 → Fase 1 → Fase 2.
La Fase 4 è **opzionale** e dipende dalla decisione in §5.5.

---

## 9. Rischi

| Rischio | Mitigazione |
|---|---|
| **Scambiare il modulo per un esecutore di task** e costruire funzioni fuori dal suo ruolo | Registry degli handler come confine esplicito (§5.1); l'handler `form` resta opzionale. |
| Il modulo resta **non dimostrabile** perché nessuno esegue i task | Handler `manual` integrato + (scenario C) handler `form` per prototipare. |
| Il backend dev viene scambiato per quello di produzione | Documentarlo (questo file) e tenerlo separato; `useMock` sempre funzionante. |
| Le funzioni legate ai microservizi restano teoriche | Sono P2/P3: non bloccano l'uso del modulo. |
| Deriva rispetto al BPMN standard | Preferire sempre attributi `camunda:*` standard a concetti proprietari. |
| Perdita di conoscenza del legacy | il codice legacy resta fuori dal repository come riferimento locale di sola lettura; questo file traccia le decisioni. |

---

## 10. Riferimenti

- Codice legacy: fuori dal repository (riferimento locale di sola lettura)
- Frontend: `workflow-app/`
- Backend di sviluppo: `backend/` — avvio: `./start.sh` (LAN) o `./start.sh --local`
- Reseed dataset: `cd backend && ./run.sh --reseed`
