import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';

import { WorkflowApi } from './workflow-api';
import {
  CandidateListKind,
  CandidatesCount,
  Encounter,
  Listener,
  Microservice,
  ModdleExtension,
  Patient,
  Process,
  ProcessGroup,
  ProcessHistory,
  ProcessVariable,
  SearchFilters,
  SearchResult,
  StartProcessRequest,
  Task,
  UploadResult,
  User,
} from './models';
import {
  MOCK_BPMN_XML,
  MOCK_CANDIDATES_COUNT,
  MOCK_CANDIDATE_TASKS,
  MOCK_GROUPS,
  MOCK_GROUP_BY_PROCESS,
  MOCK_HISTORY,
  MOCK_LISTENERS,
  MOCK_MICROSERVICES,
  MOCK_PATIENTS,
  MOCK_PROCESSES,
  MOCK_TASKS,
  MOCK_USERS,
  MOCK_VARIABLES,
} from './mock/workflow-mock-data';

/** Latenza simulata (ms) per avvicinarsi al comportamento di rete. */
const LATENCY = 250;

/**
 * Implementazione mock di {@link WorkflowApi}: nessuna rete, dati in-memory.
 * Applica filtri/paginazione lato client così le liste si comportano in modo
 * credibile durante lo sviluppo della UI.
 */
@Injectable()
export class WorkflowMockService extends WorkflowApi {
  /** usato solo per caricare l'asset moddle statico. */
  private readonly http = inject(HttpClient);

  // ---------------------------------------------------------------- Task ----

  getMyTaskList(filters: SearchFilters): Observable<SearchResult<Task>> {
    return this.ok(paginate(filterTasks(MOCK_TASKS, filters), filters));
  }

  getCandidateTaskList(
    _kind: CandidateListKind,
    filters: SearchFilters,
  ): Observable<SearchResult<Task>> {
    return this.ok(paginate(filterTasks(MOCK_CANDIDATE_TASKS, filters), filters));
  }

  getCandidatesCount(): Observable<CandidatesCount> {
    return this.ok(MOCK_CANDIDATES_COUNT);
  }

  claimTask(taskId: string): Observable<string> {
    return this.ok(`Task ${taskId} preso in carico (mock).`);
  }

  completeTask(
    taskId: string,
    _taskVariables: Record<string, unknown>,
  ): Observable<string> {
    return this.ok(`Task ${taskId} completato (mock).`);
  }

  setAssignee(payload: Array<string | null>): Observable<string> {
    return this.ok(`Assegnatario aggiornato per ${payload[0]} (mock).`);
  }

  // ------------------------------------------------------------- Process ----

  getProcessesList(filters: SearchFilters): Observable<SearchResult<Process>> {
    return this.ok(paginate(filterByProcessKey(MOCK_PROCESSES, filters), filters));
  }

  getHistoryList(
    filters: SearchFilters,
  ): Observable<SearchResult<ProcessHistory>> {
    return this.ok(paginate(filterByProcessKey(MOCK_HISTORY, filters), filters));
  }

  getVariablesList(
    filters: SearchFilters,
  ): Observable<SearchResult<ProcessVariable>> {
    const instanceId = filters['instanceId'] as string | undefined;
    const rows = instanceId
      ? MOCK_VARIABLES.filter((v) => v.instanceId === instanceId)
      : MOCK_VARIABLES;
    return this.ok(paginate(rows, filters));
  }

  getProcessHistoryTasks(
    filters: SearchFilters,
  ): Observable<SearchResult<Task>> {
    return this.ok(paginate(MOCK_TASKS, filters));
  }

  groupByProcess(): Observable<ProcessGroup> {
    return this.ok(MOCK_GROUP_BY_PROCESS);
  }

  getProcessXml(_processId: string): Observable<string> {
    return this.ok(MOCK_BPMN_XML);
  }

  startProcess(request: StartProcessRequest): Observable<string> {
    return this.ok(`Processo "${request.processKey}" avviato (mock).`);
  }

  deleteProcess(processId: string): Observable<string> {
    return this.ok(`Processo ${processId} eliminato (mock).`);
  }

  uploadProcess(file: File): Observable<UploadResult> {
    return this.ok({
      ok: true,
      status: 200,
      message: `File "${file.name}" caricato (mock).`,
    });
  }

  // ------------------------------------------------------------ Registry ----

  searchUsers(query = ''): Observable<User[]> {
    const q = query.trim().toLowerCase();
    const users = q
      ? MOCK_USERS.filter(
          (u) =>
            u.username.toLowerCase().includes(q) ||
            (u.displayName || '').toLowerCase().includes(q),
        )
      : MOCK_USERS;
    return this.ok(users);
  }

  searchGroups(query = ''): Observable<string[]> {
    const q = query.trim().toLowerCase();
    return this.ok(
      q ? MOCK_GROUPS.filter((g) => g.toLowerCase().includes(q)) : MOCK_GROUPS,
    );
  }

  getListeners(): Observable<Listener[]> {
    return this.ok(MOCK_LISTENERS);
  }

  getMicroservices(): Observable<Microservice[]> {
    return this.ok(MOCK_MICROSERVICES);
  }

  getModdleExtension(): Observable<ModdleExtension> {
    // l'asset esiste davvero (copiato dal vecchio modulo): lo serviamo realmente
    return this.http.get<ModdleExtension>(
      'assets/workflow/customModdleExtension.json',
    );
  }

  // -------------------------------------------------------- Clinico/ADT ----

  getPatientList(): Observable<Patient[]> {
    return this.ok(MOCK_PATIENTS);
  }

  getEncounterId(centralCode: string): Observable<Encounter> {
    return this.ok({
      encounterId: 'enc-8b357304',
      encounterCentralCode: centralCode,
      patientCentralCode: 'HC40-001',
    });
  }

  // --------------------------------------------------------------- utils ----

  /** Restituisce un Observable con latenza simulata. */
  private ok<T>(value: T): Observable<T> {
    return of(value).pipe(delay(LATENCY));
  }
}

// ----------------------------------------------------------- helpers ----

function filterTasks(tasks: Task[], f: SearchFilters): Task[] {
  return tasks.filter((t) => {
    if (f.status && t.status !== f.status) return false;
    if (f.processKey && t.processKey !== f.processKey) return false;
    if (
      f.taskName &&
      !t.taskName.toLowerCase().includes(String(f.taskName).toLowerCase())
    )
      return false;
    return true;
  });
}

function filterByProcessKey<T extends { processKey?: string }>(
  rows: T[],
  f: SearchFilters,
): T[] {
  if (!f.processKey) return rows;
  return rows.filter((r) => r.processKey === f.processKey);
}

function paginate<T>(rows: T[], f: SearchFilters): SearchResult<T> {
  const start = f.startIndex ?? 0;
  const size = f.maxSize ?? rows.length;
  return {
    items: rows.slice(start, start + size),
    totalItemsNum: rows.length,
    pageStartIndex: start,
    pageSize: size,
  };
}
