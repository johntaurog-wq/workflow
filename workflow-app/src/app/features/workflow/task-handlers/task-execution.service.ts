import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { Task, WorkflowApi, getTaskHandler } from '../../../core/workflow';

export interface TaskExecutionOutcome {
  /** true se il task è stato completato. */
  completed: boolean;
  /** messaggio da mostrare (vuoto se annullato senza feedback). */
  message: string;
}

/**
 * Esegue un task facendo dispatch all'handler registrato per il suo `kind`
 * (`typeOf[0]`), poi lo completa con le variabili restituite. Centralizza la
 * logica usata sia dalla tasklist sia dal widget task rapidi (tl-lite).
 */
@Injectable({ providedIn: 'root' })
export class TaskExecutionService {
  private readonly api = inject(WorkflowApi);
  private readonly dialog = inject(MatDialog);

  async execute(task: Task): Promise<TaskExecutionOutcome> {
    const kind = task.typeOf?.[0] || 'manual';
    const handler = getTaskHandler(kind);
    if (!handler) {
      return {
        completed: false,
        message: `"${task.taskName}" si esegue altrove: nessun handler per «${kind}».`,
      };
    }
    const variables = await handler({ task, api: this.api, dialog: this.dialog });
    if (variables == null) {
      return { completed: false, message: '' }; // annullato / gestito altrove
    }
    const message = await firstValueFrom(
      this.api.completeTask(task.taskId, variables),
    );
    return { completed: true, message };
  }
}
