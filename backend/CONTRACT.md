# Contratto HTTP del modulo workflow

Specifica della superficie HTTP che il frontend `workflow-app` si aspetta. Il
backend in `backend/` la implementa come **dev harness / specifica eseguibile**:
non è il sistema di produzione, ma incarna il contratto che un futuro BE reale
dovrà esporre. I path autorevoli sono quelli usati da
`workflow-app/src/app/core/workflow/workflow-http.service.ts`.

## Convenzioni generali

- **Ricerca/paginazione** (`POST`): body `{ ...filtri, startIndex, limit, sortBy }`
  → risposta `{ items, totalItemsNum, pageStartIndex, pageSize }`.
  - `sortBy`: `[{ property, direction: 'ASC' | 'DESC' }]` (property = chiave del
    record di *risposta*, es. `startTime`, `created`, `duration`).
  - Il FE appiattisce i filtri via `toDatastoreQuery` (mappa `maxSize` → `limit`).
    Filtri extra arbitrari sono ammessi (il BE li legge se li conosce).
- **Risposte `text/plain`** (non JSON) per le azioni: `ClaimingTask`,
  `CompleteTask`, `SettingAssignee`, `StartProcess`, `BPMNtoXML`, `ProcessUpload`.
- **Auth**: header `Authorization: Bearer <jwt>` letto da `sessionStorage`
  (chiave `#auth_jwt_token`). Nel dev harness l'auth è ignorata; l'utente
  corrente è `config.CURRENT_USER` (`m.rossi`).
- **`taskKey`** = id del nodo BPMN dello userTask (serve a evidenziare lo stato
  sul diagramma e a costruire il form dinamico dell'handler `form`).
- CORS aperto (`*`); porta di default **8080**.

## Task — `/wf/task/*`

| Metodo | Path | Body | Risposta |
|---|---|---|---|
| POST | `MyTaskList` | filtri ricerca | `{items: Task[], totalItemsNum}` — task assegnati all'utente |
| POST | `MyCandidateTaskList` | filtri ricerca | task candidati per utente (non assegnati) |
| POST | `MyCandidateSiteTaskList` | filtri ricerca | task candidati per "sito" |
| POST | `MyCandidateRoleTaskList` | filtri ricerca | task candidati per ruolo |
| GET | `CandidatesCount` | — | `{userItems, siteItems, roleItems, totalItems}` |
| POST | `ClaimingTask/{taskId}` | — | `text/plain` — prende in carico il task |
| POST | `CompleteTask` | `{taskId, taskVariables}` | `text/plain` — completa + avanza il mini-engine |
| POST | `SettingAssignee` | **array** `[taskId, assignee \| null]` | `text/plain` — (ri)assegna / rimuove |
| POST | `ProcessHistoryTasks` | `{instanceId, ...filtri}` | task (anche completati) di un'istanza |

Filtri comuni applicati (task): `status` (esatto), `processKey`, `taskName`
(ilike), `dateStart` (su `created`). Campi del `Task` serializzato: `taskId,
taskName, taskKey, typeOf:[kind,target], taskVariables, taskCandidateUsers,
taskGroupUsers, processKey, processId, instanceId, status, assignee, duration,
created`.

## Process — `/wf/process/*`

| Metodo | Path | Body | Risposta |
|---|---|---|---|
| POST | `ProcessesList` | filtri (`processKey`, `version`) | definizioni: `{processId, processKey, processName, version, deployedAt, status}` |
| POST | `HistoryList` | filtri (`processKey`, `status`, `name`/`nameLike`, `dateStart`/`dateEnd`) | istanze: `{processId, instanceId, processKey, processName, status, startedBy, assignee, activeTaskId, startTime, endTime, duration}` |
| POST | `VariableList` | `{instanceId}` | `{varName, varValue, type, instanceId}[]` |
| GET | `GroupByProcess` | — | `{ [nomeProcesso]: {ACTIVE, COMPLETED} }` |
| GET | `BPMNtoXML/{id}` | — | `text/plain` — XML BPMN (accetta id di definizione **o** di istanza) |
| POST | `StartProcess` | `{processKey, startVariables, encounterId?}` | `text/plain` — avvia un'istanza (versione più recente) |
| DELETE | `DeleteProcess/{id}` | — | `text/plain` — elimina definizione + istanze |
| POST | `ProcessUpload` | multipart file `.bpmn` | `{ok, status, message, processId?, processKey?}` — deploy (nuova versione della stessa key) |

`HistoryList` arricchisce ogni istanza con l'assegnatario del primo task ACTIVE
(`assignee`) e il suo id (`activeTaskId`), per la riassegnazione inline dalla
dashboard.

## Registry — `/wf/registration/*`

| Metodo | Path | Risposta |
|---|---|---|
| GET | `getListeners` | listener registrati `{name, className, event}[]` |
| GET | `getMicroservices` | microservizi `{system, component, name, path}[]` |

## Utenti / Ruoli / Clinico

| Metodo | Path | Body | Risposta |
|---|---|---|---|
| POST | `um/user` | `{userUsernameLike?}` o filtri | `User[]` (`username, displayName, ...`) |
| POST | `um/role` | filtri | ruoli distinti |
| POST | `adt/patient-list/search` | filtri | `Patient[]` |
| GET | `emr/encounter/centralCode/{code}` | — | `{encounterId, ...}` |

## Note sul mini-engine

`StartProcess`/`CompleteTask` avanzano un token sul BPMN: gli **userTask**
diventano `Task` ACTIVE; un **exclusive gateway** sceglie il ramo valutando le
`conditionExpression` dei sequence flow (subset `${var OP literal}`, con fallback
sul flusso `default`). Vedi `app/bpmn_engine.py` e i test in `tests/`.

---

*Fonte di verità per i path: `workflow-http.service.ts`. Sintesi tabellare anche
in [ROADMAP.md](../ROADMAP.md) §7.*
