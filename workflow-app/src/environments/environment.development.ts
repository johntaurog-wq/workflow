/** Ambiente di sviluppo (ng serve). */
export const environment = {
  production: false,

  /** Backend FastAPI reale attivo su :8080 → mock disattivato. */
  useMock: false,

  api: {
    /**
     * Fallback compilato. Il valore EFFETTIVO arriva a runtime da
     * `assets/config.json` (vedi main.ts), che `start.sh` rigenera con l'IP
     * corretto — così l'app è raggiungibile anche dagli altri PC della LAN.
     */
    baseUrl: 'http://localhost:8080',
  },
};
