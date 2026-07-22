/**
 * Ambiente di default (produzione) e SCHEMA dei valori. In dev è sostituito da
 * environment.development.ts (fileReplacements); a runtime i valori effettivi
 * arrivano da `assets/config.json` (vedi main.ts), che ha la precedenza.
 */
export const environment = {
  production: true,

  /**
   * Se true, WorkflowApi usa l'implementazione mock (dati finti, nessuna rete).
   * Default `false`: senza config.json una build servita punta all'API reale
   * (stessa origine) e fallisce in modo evidente, invece di mostrare in silenzio
   * dati finti. La demo offline si attiva con `config.json` `{ "useMock": true }`.
   */
  useMock: false,

  api: {
    /** URL base del backend. Vuoto = stessa origine; sovrascritto da config.json. */
    baseUrl: '',
  },
};
