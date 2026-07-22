/**
 * Modelli per il "registry" usato dal pannello proprietà BPMN custom:
 * listener ed esecuzioni di microservizi collegabili ai nodi del diagramma.
 *
 * Dedotti da `getListeners()` / `getMicroservices()` del vecchio WorkflowService
 * e dagli accessi `.system` / `.component` nei componenti.
 */

export interface Listener {
  name: string;
  className?: string;
  event?: string;
  [key: string]: unknown;
}

export interface Microservice {
  /** sistema/applicazione che espone il microservizio. */
  system: string;
  /** componente/operazione invocabile. */
  component: string;
  name?: string;
  path?: string;
  [key: string]: unknown;
}

/**
 * Estensione "moddle" custom per bpmn-js (schema delle proprietà aggiuntive).
 * Caricata a runtime da assets/customModdleExtension.json; la forma è quella
 * attesa da bpmn-js, qui lasciata generica.
 */
export type ModdleExtension = Record<string, unknown>;
