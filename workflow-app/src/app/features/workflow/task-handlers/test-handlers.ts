import { firstValueFrom } from 'rxjs';

import { registerTaskHandler } from '../../../core/workflow';
import { registerFormTaskHandler } from './form-handler';
import { SelectPatientDialogComponent } from './select-patient-dialog.component';
import { TestVariablesDialogComponent } from './test-variables-dialog.component';

/**
 * Registra gli handler di TEST — porting delle vecchie "activity" del
 * modulo legacy che servivano a chiudere i task in fase di prova
 * (erano pagine che chiamavano `completeTask`). Servono a rendere il modulo
 * dimostrabile senza un'applicazione ospite reale.
 *
 * Un ospite futuro registrerà i propri handler per i propri `kind`.
 */
export function registerTestTaskHandlers(): void {
  // "manual" — completa senza dati (ex `prova`, che era di fatto il tasto debug).
  registerTaskHandler('manual', async () => ({}));

  // "test-vars" — form proposta/test/fase (ex `test-variables`).
  registerTaskHandler('test-vars', async ({ dialog }) => {
    const vars = await firstValueFrom(
      dialog
        .open(TestVariablesDialogComponent, { width: '420px' })
        .afterClosed(),
    );
    return (vars as Record<string, unknown> | null) ?? null;
  });

  // "select-patient" — scegli paziente → encounterId → completa (ex `selectpatient`).
  registerTaskHandler('select-patient', async ({ api, dialog }) => {
    const patients = await firstValueFrom(api.getPatientList());
    const patient = await firstValueFrom(
      dialog
        .open(SelectPatientDialogComponent, {
          width: '640px',
          data: { patients },
        })
        .afterClosed(),
    );
    if (!patient) return null;
    const code = patient.patientCentralCode || patient.patientId || '';
    const encounter = await firstValueFrom(api.getEncounterId(code));
    return { encounterId: encounter.encounterId, patientCentralCode: code };
  });

  // "form" — handler generico che costruisce il dialog dai camunda:formField
  // del nodo BPMN (scenario C). Utile per gli step manuali con un form.
  registerFormTaskHandler();
}
