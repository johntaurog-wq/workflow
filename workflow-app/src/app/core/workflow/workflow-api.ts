import { Observable } from 'rxjs';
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

/**
 * Contratto del servizio workflow.
 *
 * È una `abstract class` (non un'interface) così da poter fungere anche da
 * token di Dependency Injection: i componenti iniettano `WorkflowApi` e a
 * runtime ricevono l'implementazione HTTP reale oppure quella mock, in base a
 * `environment.useMock` (vedi `workflow.providers.ts`).
 *
 * Porting di `WorkflowService` (modulo legacy) — qui tutto è basato su
 * Observable/HttpClient invece delle vecchie Promise, idiomatico Angular 18.
 */
export abstract class WorkflowApi {
  // ---------------------------------------------------------------- Task ----

  /** Lista dei miei task (wf/task/MyTaskList). */
  abstract getMyTaskList(filters: SearchFilters): Observable<SearchResult<Task>>;

  /**
   * Liste dei task candidati: per utente / sito / ruolo.
   * (wf/task/MyCandidateTaskList | MyCandidateSiteTaskList | MyCandidateRoleTaskList)
   */
  abstract getCandidateTaskList(
    kind: CandidateListKind,
    filters: SearchFilters,
  ): Observable<SearchResult<Task>>;

  /** Conteggi per i badge delle tab candidati (wf/task/CandidatesCount). */
  abstract getCandidatesCount(): Observable<CandidatesCount>;

  /** Prende in carico un task (wf/task/ClaimingTask/{taskId}). */
  abstract claimTask(taskId: string): Observable<string>;

  /** Completa un task con le sue variabili (wf/task/CompleteTask). */
  abstract completeTask(
    taskId: string,
    taskVariables: Record<string, unknown>,
  ): Observable<string>;

  /**
   * Assegna/rifiuta un task (wf/task/SettingAssignee).
   * payload classico: `[taskId, assignee | null]`.
   */
  abstract setAssignee(payload: Array<string | null>): Observable<string>;

  // ------------------------------------------------------------- Process ----

  /** Lista processi (wf/process/ProcessesList). */
  abstract getProcessesList(
    filters: SearchFilters,
  ): Observable<SearchResult<Process>>;

  /** Storico processi (wf/process/HistoryList). */
  abstract getHistoryList(
    filters: SearchFilters,
  ): Observable<SearchResult<ProcessHistory>>;

  /** Variabili di processo (wf/process/VariableList), filtrate per instanceId. */
  abstract getVariablesList(
    filters: SearchFilters,
  ): Observable<SearchResult<ProcessVariable>>;

  /** Task storici di un'istanza (wf/task/ProcessHistoryTasks). */
  abstract getProcessHistoryTasks(
    filters: SearchFilters,
  ): Observable<SearchResult<Task>>;

  /** Conteggi per stato raggruppati per processo (wf/process/GroupByProcess). */
  abstract groupByProcess(): Observable<ProcessGroup>;

  /** XML BPMN di un processo (wf/process/BPMNtoXML/{processId}). */
  abstract getProcessXml(processId: string): Observable<string>;

  /** Avvia un processo (wf/process/StartProcess). */
  abstract startProcess(request: StartProcessRequest): Observable<string>;

  /** Elimina un processo (wf/process/DeleteProcess/{processId}). */
  abstract deleteProcess(processId: string): Observable<string>;

  /** Carica un file .bpmn (wf/process/ProcessUpload). */
  abstract uploadProcess(file: File): Observable<UploadResult>;

  // ------------------------------------------------------------ Registry ----

  /** Ricerca utenti per username (um/user), usata dall'autocomplete assegnatario/candidati. */
  abstract searchUsers(query?: string): Observable<User[]>;

  /** Ricerca gruppi/ruoli (um/role), usata dall'autocomplete dei gruppi candidati. */
  abstract searchGroups(query?: string): Observable<string[]>;

  /** Listener disponibili (wf/registration/getListeners). */
  abstract getListeners(): Observable<Listener[]>;

  /** Microservizi disponibili (wf/registration/getMicroservices). */
  abstract getMicroservices(): Observable<Microservice[]>;

  /** Estensione moddle custom per bpmn-js (assets/customModdleExtension.json). */
  abstract getModdleExtension(): Observable<ModdleExtension>;

  // -------------------------------------------------------- Clinico/ADT ----

  /** Lista pazienti ricoverati (adt/patient-list/search). */
  abstract getPatientList(): Observable<Patient[]>;

  /** Risolve l'encounter da un central code (emr/encounter/centralCode/{code}). */
  abstract getEncounterId(centralCode: string): Observable<Encounter>;
}
