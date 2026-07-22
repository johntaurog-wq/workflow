# Workflow Backend

Backend minimo ma reale in **Python 3.11 + FastAPI**, con mini-engine BPMN.
Implementa il contratto HTTP atteso dal frontend Angular. Gira su `localhost:8080`.

## Requisiti

- **Python 3.11** — e basta.

Il database di default è **SQLite** (file `backend/workflow.db`, creato da solo):
non serve installare né configurare nulla. **PostgreSQL è opzionale.**

## Configurazione (opzionale)

Senza `.env` funziona tutto con SQLite. Crea un `.env` (vedi `.env.example`) solo
per cambiare qualcosa — ad esempio usare PostgreSQL:

```
DATABASE_URL=postgresql+psycopg://workflow:LA_TUA_PASSWORD@localhost:5432/workflow
API_PORT=8080
CURRENT_USER=m.rossi
```

> Le credenziali stanno **solo** in `.env` (gitignorato), mai nel codice.

## Avvio

```bash
./run.sh
```

Lo script crea il virtualenv `.venv`, installa le dipendenze da `requirements.txt`
e avvia `uvicorn` sulla porta 8080. All'avvio l'app crea le tabelle (`create_all`)
e popola i dati iniziali (`seed`) se il DB e' vuoto.

## Note

- Nessuna autenticazione: l'header `Authorization` viene ignorato.
- CORS aperto a tutte le origini.
- Utente corrente fittizio: `m.rossi`.

## Struttura

- `app/config.py` — configurazione (DATABASE_URL, API_PORT, CURRENT_USER).
- `app/db.py` — engine, SessionLocal, Base, dependency `get_db`.
- `app/models.py` — modelli SQLAlchemy.
- `app/schemas.py` — modelli Pydantic v2.
- `app/search.py` — helper di ricerca/paginazione.
- `app/bpmn_engine.py` — parser BPMN + mini-engine di esecuzione.
- `app/seed.py` — seed dati iniziali.
- `app/main.py` — app FastAPI, CORS, create_all, seed, router, serving statico del FE prod.
- `app/routers/` — router HTTP (tasks, processes, registration, users, adt).
- `tests/` — test pytest delle funzioni pure del mini-engine (`.venv/bin/python -m pytest tests/`).

## Contratto HTTP

La superficie HTTP che il frontend si aspetta è documentata in
**[CONTRACT.md](CONTRACT.md)** (endpoint, body, risposte). È la specifica che un
futuro backend reale dovrà rispettare: il FE non cambierà, basterà puntarlo al
nuovo `baseUrl`.

## Test

```bash
.venv/bin/pip install -r requirements-dev.txt   # una volta (aggiunge pytest)
.venv/bin/python -m pytest tests/ -q
```
