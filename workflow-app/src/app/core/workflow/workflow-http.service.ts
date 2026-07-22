import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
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
  toDatastoreQuery,
} from './models';

/** Mappa il "kind" della lista candidati sul path REST del BE. */
const CANDIDATE_PATHS: Record<CandidateListKind, string> = {
  user: 'wf/task/MyCandidateTaskList',
  site: 'wf/task/MyCandidateSiteTaskList',
  role: 'wf/task/MyCandidateRoleTaskList',
};

/**
 * Implementazione HTTP reale di {@link WorkflowApi}.
 *
 * Porting di `WorkflowService` (modulo legacy) su Angular 18:
 *  - le vecchie Promise diventano Observable;
 *  - i `SearchDataProvider`/`Datastore` diventano semplici POST di ricerca
 *    verso `{baseUrl}/{path}` con body = query appiattita;
 *  - l'auth è un Bearer letto da sessionStorage (come faceva l'upload originale).
 *
 * NB: la forma esatta della risposta di ricerca del BE non è nota con certezza
 * (il vecchio `DataResult.fromJsonResponse` era opaco): {@link mapSearchResult}
 * è volutamente tollerante e va rifinita quando il backend sarà disponibile.
 */
@Injectable()
export class WorkflowHttpService extends WorkflowApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.api.baseUrl;

  // ---------------------------------------------------------------- Task ----

  getMyTaskList(filters: SearchFilters): Observable<SearchResult<Task>> {
    return this.search<Task>('wf/task/MyTaskList', filters);
  }

  getCandidateTaskList(
    kind: CandidateListKind,
    filters: SearchFilters,
  ): Observable<SearchResult<Task>> {
    return this.search<Task>(CANDIDATE_PATHS[kind], filters);
  }

  getCandidatesCount(): Observable<CandidatesCount> {
    return this.http.get<CandidatesCount>(this.url('wf/task/CandidatesCount'), {
      headers: this.authHeaders(),
    });
  }

  claimTask(taskId: string): Observable<string> {
    return this.http.post(this.url(`wf/task/ClaimingTask/${taskId}`), null, {
      headers: this.authHeaders(),
      responseType: 'text',
    });
  }

  completeTask(
    taskId: string,
    taskVariables: Record<string, unknown>,
  ): Observable<string> {
    return this.http.post(
      this.url('wf/task/CompleteTask'),
      { taskId, taskVariables },
      { headers: this.authHeaders(), responseType: 'text' },
    );
  }

  setAssignee(payload: Array<string | null>): Observable<string> {
    return this.http.post(this.url('wf/task/SettingAssignee'), payload, {
      headers: this.authHeaders(),
      responseType: 'text',
    });
  }

  // ------------------------------------------------------------- Process ----

  getProcessesList(filters: SearchFilters): Observable<SearchResult<Process>> {
    return this.search<Process>('wf/process/ProcessesList', filters);
  }

  getHistoryList(
    filters: SearchFilters,
  ): Observable<SearchResult<ProcessHistory>> {
    return this.search<ProcessHistory>('wf/process/HistoryList', filters);
  }

  getVariablesList(
    filters: SearchFilters,
  ): Observable<SearchResult<ProcessVariable>> {
    return this.search<ProcessVariable>('wf/process/VariableList', filters);
  }

  getProcessHistoryTasks(
    filters: SearchFilters,
  ): Observable<SearchResult<Task>> {
    return this.search<Task>('wf/task/ProcessHistoryTasks', filters);
  }

  groupByProcess(): Observable<ProcessGroup> {
    return this.http.get<ProcessGroup>(this.url('wf/process/GroupByProcess'), {
      headers: this.authHeaders(),
    });
  }

  getProcessXml(processId: string): Observable<string> {
    return this.http.get(this.url(`wf/process/BPMNtoXML/${processId}`), {
      headers: this.authHeaders(),
      responseType: 'text',
    });
  }

  startProcess(request: StartProcessRequest): Observable<string> {
    return this.http.post(this.url('wf/process/StartProcess'), request, {
      headers: this.authHeaders(),
      responseType: 'text',
    });
  }

  deleteProcess(processId: string): Observable<string> {
    return this.http.delete(this.url(`wf/process/DeleteProcess/${processId}`), {
      headers: this.authHeaders(),
      responseType: 'text',
    });
  }

  uploadProcess(file: File): Observable<UploadResult> {
    const formData = new FormData();
    formData.append('file', file);
    // multipart: non impostare Content-Type, lascia che lo faccia il browser
    return this.http
      .post(this.url('wf/process/ProcessUpload'), formData, {
        headers: this.authHeaders(),
        observe: 'response',
        responseType: 'text',
      })
      .pipe(
        map((res) => ({
          ok: res.ok,
          status: res.status,
          message: res.body ?? undefined,
        })),
      );
  }

  // ------------------------------------------------------------ Registry ----

  searchUsers(query = ''): Observable<User[]> {
    const body = {
      startIndex: 0,
      userUsernameLike: query,
      sortBy: [{ property: 'username', direction: 'ASC' }],
      limit: 10,
    };
    return this.http
      .post<{ items?: User[]; data?: User[] }>(this.url('um/user'), body, {
        headers: this.authHeaders(),
      })
      .pipe(map((res) => res.items ?? res.data ?? (res as unknown as User[])));
  }

  searchGroups(query = ''): Observable<string[]> {
    const body = {
      startIndex: 0,
      roleDescriptionLike: query,
      sortBy: [{ property: 'description', direction: 'ASC' }],
      limit: 20,
    };
    return this.http
      .post<{ items?: { name?: string; description?: string }[] }>(
        this.url('um/role'),
        body,
        { headers: this.authHeaders() },
      )
      .pipe(
        map((res) =>
          (res.items ?? [])
            .map((r) => r.name ?? r.description ?? '')
            .filter(Boolean),
        ),
      );
  }

  getListeners(): Observable<Listener[]> {
    return this.http.get<Listener[]>(this.url('wf/registration/getListeners'), {
      headers: this.authHeaders(),
    });
  }

  getMicroservices(): Observable<Microservice[]> {
    return this.http.get<Microservice[]>(
      this.url('wf/registration/getMicroservices'),
      { headers: this.authHeaders() },
    );
  }

  getModdleExtension(): Observable<ModdleExtension> {
    // asset statico servito dall'app, non dal backend
    return this.http.get<ModdleExtension>(
      'assets/workflow/customModdleExtension.json',
    );
  }

  // -------------------------------------------------------- Clinico/ADT ----

  getPatientList(): Observable<Patient[]> {
    const payload = {
      status: 'admitted',
      offset: 0,
      limit: 21,
      year: null,
      inline: true,
      filters: [],
      inlineResults: null,
      speechPatient: null,
      patientRemoteId: null,
      viewPrivacyHistory: '',
      privacyConsent: null,
    };
    return this.http
      .post<{ items?: Patient[]; data?: Patient[] }>(
        this.url('adt/patient-list/search?language=it'),
        payload,
        { headers: this.authHeaders() },
      )
      .pipe(map((res) => res.items ?? res.data ?? (res as unknown as Patient[])));
  }

  getEncounterId(centralCode: string): Observable<Encounter> {
    return this.http.get<Encounter>(
      this.url(`emr/encounter/centralCode/${centralCode}`),
      { headers: this.authHeaders() },
    );
  }

  // --------------------------------------------------------------- utils ----

  /** Ricerca paginata: POST {base}/{path} con body = query appiattita. */
  private search<T>(
    path: string,
    filters: SearchFilters,
  ): Observable<SearchResult<T>> {
    return this.http
      .post<unknown>(this.url(path), toDatastoreQuery(filters), {
        headers: this.authHeaders(),
      })
      .pipe(map((res) => mapSearchResult<T>(res)));
  }

  private url(path: string): string {
    const base = this.baseUrl?.replace(/\/+$/, '') ?? '';
    return base ? `${base}/${path}` : path;
  }

  private authHeaders(): HttpHeaders {
    const token = sessionStorage.getItem('#auth_jwt_token');
    return token
      ? new HttpHeaders({ Authorization: `Bearer ${token}` })
      : new HttpHeaders();
  }
}

/**
 * Normalizza la risposta di ricerca del BE in {@link SearchResult}.
 * Tollerante verso diverse forme: `{items,totalItemsNum}`, `{data,total}`,
 * oppure un array nudo.
 */
function mapSearchResult<T>(res: unknown): SearchResult<T> {
  if (Array.isArray(res)) {
    return { items: res as T[], totalItemsNum: res.length };
  }
  const r = (res ?? {}) as Record<string, unknown>;
  const items = (r['items'] ?? r['data'] ?? []) as T[];
  const totalItemsNum =
    (r['totalItemsNum'] as number) ??
    (r['total'] as number) ??
    items.length;
  return {
    items,
    totalItemsNum,
    pageStartIndex: r['pageStartIndex'] as number | undefined,
    pageSize: r['pageSize'] as number | undefined,
  };
}
