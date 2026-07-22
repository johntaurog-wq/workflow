/**
 * Modelli del dominio "Process" (definizioni e istanze di processo BPMN).
 *
 * Dedotti dall'uso in list-ap / homepage / create-np del vecchio modulo.
 * Il BE è Camunda-like: i processi sono diagrammi BPMN serializzati in XML.
 */

/** Riga della lista processi (ProcessesList). */
export interface Process {
  processId: string;
  processKey?: string;
  processName?: string;
  status?: string;
  version?: number;
  /** epoch in secondi del deploy. */
  deployedAt?: number;
  [key: string]: unknown;
}

/** Riga dello storico processi (HistoryList). */
export interface ProcessHistory {
  processId: string;
  instanceId?: string;
  processKey?: string;
  processName?: string;
  status?: string;
  /** chi ha avviato l'istanza. */
  startedBy?: string | null;
  /** assegnatario del task attivo corrente (per riassegnazione inline). */
  assignee?: string | null;
  /** id del task attivo su cui agisce la riassegnazione. */
  activeTaskId?: string | null;
  /** epoch in secondi. */
  startTime?: number;
  /** epoch in secondi. */
  endTime?: number;
  duration?: number;
  [key: string]: unknown;
}

/** Variabile di processo (VariableList), filtrata per `instanceId`. */
export interface ProcessVariable {
  varName: string;
  varValue: unknown;
  type?: string;
  instanceId?: string;
  [key: string]: unknown;
}

/**
 * Risultato di `groupByProcess()`: mappa nome-processo → conteggi per stato.
 * Usato per il grafico a barre (ACTIVE vs COMPLETED) della homepage.
 */
export type ProcessGroupCounts = Record<string, number> & {
  ACTIVE?: number;
  COMPLETED?: number;
};
export type ProcessGroup = Record<string, ProcessGroupCounts>;

/** payload di `startProcess`. */
export interface StartProcessRequest {
  processKey: string;
  startVariables: Record<string, unknown>;
  encounterId?: string;
}

/** Risultato di un upload di file `.bpmn`. */
export interface UploadResult {
  ok: boolean;
  status?: number;
  message?: string;
  /** id/chiave del processo creato, se restituito dal BE. */
  processId?: string;
  processKey?: string;
}
