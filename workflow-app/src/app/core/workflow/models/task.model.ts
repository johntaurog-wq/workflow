/**
 * Modelli del dominio "Task" (user task del workflow Camunda/BPMN).
 *
 * Dedotti dall'uso reale nei componenti del vecchio modulo
 * (tasklist.component.ts): le risposte del BE erano `any`, qui le tipizziamo.
 */

/** Coppia variabile di task (`taskVariables[]`). */
export interface TaskVariable {
  varName: string;
  varValue: unknown;
  type?: string;
}

/**
 * Discrimina come va "aperto/completato" il task.
 * Nel vecchio codice era `typeOf: [kind, target]`:
 *  - kind:   "Activity" (apre un'activity) | "RAD" (apre un form dinamico RAD)
 *  - target: nome dell'activity / componente da avviare
 */
export type TaskKind = 'Activity' | 'RAD' | string;
export type TaskTypeOf = [TaskKind, string];

export type TaskStatus = 'ACTIVE' | 'COMPLETED' | string;

export interface Task {
  taskId: string;
  taskName: string;
  /** id dell'elemento BPMN (per evidenziare il nodo sul diagramma). */
  taskKey?: string;
  /** [kind, target] — vedi {@link TaskTypeOf}. */
  typeOf: TaskTypeOf;
  taskVariables: TaskVariable[];
  /** utenti candidati (claim singolo). */
  taskCandidateUsers: string[];
  /** gruppi candidati. */
  taskGroupUsers: string[];

  processKey?: string;
  processId?: string;
  instanceId?: string;
  status?: TaskStatus;
  assignee?: string | null;
  /** durata in secondi dall'avvio. */
  duration?: number;
  /** epoch in secondi. */
  created?: number;

  // tolleranza verso campi extra restituiti dal BE
  [key: string]: unknown;
}

/**
 * Conteggi dei task candidati mostrati nei badge delle tab.
 * Valori numerici; il vecchio codice metteva "!" in caso di errore.
 */
export interface CandidatesCount {
  userItems: number | string;
  roleItems: number | string;
  siteItems: number | string;
  totalItems: number | string;
}

/** Tipo di lista candidati (mappa sui path REST del BE). */
export type CandidateListKind = 'user' | 'site' | 'role';

/** payload di `completeTask`. */
export interface CompleteTaskRequest {
  taskId: string;
  taskVariables: Record<string, unknown>;
}
