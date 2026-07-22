/**
 * Modelli del dominio clinico (ADT / EMR) usati come contesto del workflow:
 * selezione paziente e risoluzione dell'encounter prima di avviare un processo.
 *
 * Dedotti da `getPatientList()` / `getEncounterId()` del vecchio WorkflowService.
 */

export interface Patient {
  patientId?: string;
  patientRemoteId?: string;
  patientCentralCode?: string;
  name?: string;
  surname?: string;
  birthDate?: string;
  status?: string; // es. "admitted"
  [key: string]: unknown;
}

export interface Encounter {
  encounterId: string;
  encounterCentralCode?: string;
  patientCentralCode?: string;
  [key: string]: unknown;
}

/** Filtri della lista pazienti (POST /adt/patient-list/search). */
export interface PatientListQuery {
  status?: string; // default "admitted"
  offset?: number;
  limit?: number;
  year?: number | null;
  inline?: boolean;
  filters?: unknown[];
  patientRemoteId?: string | null;
  [key: string]: unknown;
}
