# workflow-app — Frontend

Frontend del modulo **workflow** (Angular 18, standalone components + signals,
Angular Material 18, bpmn-js 18). Per una panoramica dell'intero progetto
(contesto, cosa fa, architettura, avvio dev/prod) vedi il
**[README radice](../README.md)**.

## Sviluppo

```bash
# Consigliato: avvia FE + backend insieme dal root del progetto
../start.sh            # oppure ../start.sh --local

# Solo il dev server Angular (backend a parte)
npm start -- --port 4300      # → http://localhost:4300
```

> La porta è **4300** (la 4200 è usata da un'altra app sulla macchina di sviluppo).

## Configurazione a runtime

`useMock` e `api.baseUrl` sono letti a runtime da `public/assets/config.json`
(vedi `src/main.ts`), che **sovrascrive** i default compilati in
`src/environments/`. Così si cambia ambiente senza rebuild.

- `useMock: true` → `WorkflowMockService` (dati finti, nessuna rete, demo offline).
- `useMock: false` → `WorkflowHttpService` verso `api.baseUrl` (backend reale).

`start.sh` rigenera `config.json` con l'IP corretto a ogni avvio.

## Build

```bash
npm run build                          # dev
npx ng build --configuration production  # prod → dist/workflow-app/browser
```

In produzione il FE è pensato per essere servito dal backend sulla stessa origine
(`../start.sh --prod`).

## Test

```bash
CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx ng test --watch=false --browsers=ChromeHeadless
```

## Struttura (`src/app/`)

| Cartella | Contenuto |
|---|---|
| `core/workflow/` | `WorkflowApi` (astratta) + impl **HTTP**/**Mock**, modelli di dominio, **task handler registry** |
| `features/workflow/` | pagine: `dashboard`, `tasklist`, `processes`, `process-detail`, `create`, `upload`, e `task-handlers/` (handler + dialog) |
| `layout/` | `shell` (toolbar + sidenav) e `task-widget` |
| `shared/bpmn/` | editor/viewer bpmn-js + `custom-module/` (palette, context-pad, renderer, properties provider, moddle) |
| `shared/dialogs/` | dialog condivisi (conferma, viewer BPMN, variabili, avvio con variabili) |
