import { MatDialog } from '@angular/material/dialog';

import { Task } from './models';
import { WorkflowApi } from './workflow-api';

/**
 * PUNTO DI ESTENSIONE del modulo workflow.
 *
 * Il modulo, per progetto, DISEGNA e MONITORA i processi; NON esegue i task.
 * L'esecuzione di un task avviene tramite un "handler" registrato per il suo
 * `kind` (= `task.typeOf[0]`). Nel vecchio gestionale gli handler erano le
 * activity/RAD dell'applicazione ospite; qui l'ospite (o gli handler di test)
 * si agganciano tramite `registerTaskHandler`.
 *
 * Un handler riceve il task + gli strumenti (API, MatDialog) e restituisce le
 * variabili con cui completare il task, oppure `null` se l'operazione è stata
 * annullata / gestita altrove (in tal caso il task NON viene completato).
 * Il chiamante (la tasklist) si occupa di invocare `completeTask`.
 */

export interface TaskHandlerContext {
  task: Task;
  api: WorkflowApi;
  dialog: MatDialog;
}

/** Variabili con cui completare il task, oppure `null` per annullare. */
export type TaskHandlerResult = Record<string, unknown> | null;

export type TaskHandler = (
  ctx: TaskHandlerContext,
) => Promise<TaskHandlerResult>;

const handlers = new Map<string, TaskHandler>();

/** Registra (o sostituisce) l'esecutore per un tipo di task. */
export function registerTaskHandler(kind: string, handler: TaskHandler): void {
  handlers.set(kind, handler);
}

/** Restituisce l'handler per un kind, se registrato. */
export function getTaskHandler(kind: string): TaskHandler | undefined {
  return handlers.get(kind);
}

/** Elenco dei kind attualmente registrati (utile per l'editor). */
export function registeredTaskKinds(): string[] {
  return [...handlers.keys()];
}
