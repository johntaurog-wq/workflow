import { firstValueFrom } from 'rxjs';

import { registerTaskHandler } from '../../../core/workflow';
import { FormDialogComponent, FormFieldDef } from './form-dialog.component';

const CAMUNDA_NS = 'http://camunda.org/schema/1.0/bpmn';

/**
 * Estrae i `camunda:formField` del nodo BPMN con id == taskKey dall'XML del
 * processo. Robusto a namespace risolto o prefisso letterale.
 */
export function parseFormFields(xml: string, taskKey?: string): FormFieldDef[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  // Nodo del task (getElementById non funziona su XML senza DTD → querySelector).
  const node = taskKey ? doc.querySelector(`*[id="${taskKey}"]`) : null;
  // Nodo non risolto (taskKey assente o non trovato) → NESSUN campo: mai
  // ripiegare sull'intero documento (raccoglierebbe i field di altri nodi).
  if (!node) return [];

  let els: Element[] = Array.from(node.getElementsByTagNameNS(CAMUNDA_NS, 'formField'));
  if (!els.length) {
    els = Array.from(node.getElementsByTagName('camunda:formField'));
  }
  return els.map((el) => ({
    id: el.getAttribute('id') || '',
    label: el.getAttribute('label') || el.getAttribute('id') || '',
    type: el.getAttribute('type') || 'string',
    defaultValue: el.getAttribute('defaultValue') ?? '',
  }));
}

/**
 * Handler generico "form" (scenario C): a runtime recupera il BPMN del processo,
 * estrae i formField del nodo del task e apre un dialog generato al volo; le
 * variabili raccolte completano il task. Un nodo senza formField si completa
 * senza dati (come "manual"). Zero modifiche al backend.
 */
export function registerFormTaskHandler(): void {
  registerTaskHandler('form', async ({ task, api, dialog }) => {
    const pid = task.processId || task.instanceId;
    // Senza processo non possiamo recuperare il form: aborta (non completare).
    if (!pid) return null;

    let fields: FormFieldDef[];
    try {
      const xml = await firstValueFrom(api.getProcessXml(pid));
      fields = parseFormFields(xml, task.taskKey);
    } catch {
      // errore di rete: ABORTA (return null), NON completare con dati vuoti —
      // altrimenti un errore transitorio chiuderebbe il task in modo irreversibile.
      return null;
    }
    if (!fields.length) return {}; // fetch ok ma nodo senza form → completa senza dati

    const vars = await firstValueFrom(
      dialog
        .open(FormDialogComponent, {
          width: '480px',
          data: { title: task.taskName, fields },
        })
        .afterClosed(),
    );
    return (vars as Record<string, unknown> | null) ?? null;
  });
}
