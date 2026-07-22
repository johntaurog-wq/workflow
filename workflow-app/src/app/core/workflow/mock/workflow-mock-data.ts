/**
 * Dati mock per far girare l'app senza backend.
 * Forme allineate ai modelli del dominio (vedi ../models).
 */
import {
  CandidatesCount,
  Listener,
  Microservice,
  Patient,
  Process,
  ProcessGroup,
  ProcessHistory,
  ProcessVariable,
  Task,
  User,
} from '../models';

/** epoch (secondi) di riferimento fisso, per dati riproducibili. */
const NOW = 1_717_500_000; // ~2024-06-04
const HOUR = 3600;

export const MOCK_TASKS: Task[] = [
  {
    taskId: 'task-1001',
    taskName: 'Validazione referto',
    typeOf: ['Activity', 'com.example.activity.report'],
    taskVariables: [
      { varName: 'priority', varValue: 'high' },
      { varName: 'encounterId', varValue: 'enc-8b357304' },
    ],
    taskCandidateUsers: ['m.rossi', 'g.bianchi'],
    taskGroupUsers: ['radiologi'],
    processKey: 'radiology-review',
    processId: 'proc-5001',
    status: 'ACTIVE',
    assignee: null,
    duration: 2 * HOUR,
    created: NOW - 2 * HOUR,
  },
  {
    taskId: 'task-1002',
    taskName: 'Compila anamnesi',
    typeOf: ['RAD', 'emr.encounter.patientHistory'],
    taskVariables: [
      { varName: 'radBeanName', varValue: 'emr.encounter.patientHistory' },
      { varName: 'radBeanOwnerModule', varValue: 'EngAppHealthEmrModule' },
      { varName: 'encounterId', varValue: 'enc-8b357304' },
      { varName: 'radBeanMode', varValue: 'EDIT' },
    ],
    taskCandidateUsers: ['m.rossi'],
    taskGroupUsers: [],
    processKey: 'admission',
    processId: 'proc-5002',
    status: 'ACTIVE',
    assignee: 'm.rossi',
    duration: 30 * 60,
    created: NOW - 30 * 60,
  },
  {
    taskId: 'task-1003',
    taskName: 'Approvazione dimissione',
    typeOf: ['Activity', 'com.example.activity.admission'],
    taskVariables: [{ varName: 'wardId', varValue: 'CARD-02' }],
    taskCandidateUsers: [],
    taskGroupUsers: ['medici-reparto'],
    processKey: 'discharge',
    processId: 'proc-5003',
    status: 'COMPLETED',
    assignee: 'g.bianchi',
    duration: 5 * HOUR,
    created: NOW - 5 * HOUR,
  },
];

export const MOCK_CANDIDATE_TASKS: Task[] = [
  {
    taskId: 'task-2001',
    taskName: 'Revisione prescrizione',
    typeOf: ['Activity', 'com.example.activity.report'],
    taskVariables: [],
    taskCandidateUsers: ['m.rossi', 'a.verdi'],
    taskGroupUsers: ['farmacisti'],
    processKey: 'pharmacy-review',
    processId: 'proc-6001',
    status: 'ACTIVE',
    assignee: null,
    duration: HOUR,
    created: NOW - HOUR,
  },
];

export const MOCK_CANDIDATES_COUNT: CandidatesCount = {
  userItems: 3,
  siteItems: 5,
  roleItems: 2,
  totalItems: 10,
};

export const MOCK_PROCESSES: Process[] = [
  {
    processId: 'proc-5001',
    processKey: 'radiology-review',
    processName: 'Revisione Radiologica',
    status: 'ACTIVE',
    version: 3,
  },
  {
    processId: 'proc-5002',
    processKey: 'admission',
    processName: 'Ricovero',
    status: 'ACTIVE',
    version: 1,
  },
  {
    processId: 'proc-5003',
    processKey: 'discharge',
    processName: 'Dimissione',
    status: 'COMPLETED',
    version: 2,
  },
];

export const MOCK_HISTORY: ProcessHistory[] = [
  {
    processId: 'proc-5003',
    instanceId: 'inst-9003',
    processKey: 'discharge',
    processName: 'Dimissione',
    status: 'COMPLETED',
    startTime: NOW - 8 * HOUR,
    endTime: NOW - 3 * HOUR,
    duration: 5 * HOUR,
  },
  {
    processId: 'proc-5001',
    instanceId: 'inst-9001',
    processKey: 'radiology-review',
    processName: 'Revisione Radiologica',
    status: 'ACTIVE',
    startTime: NOW - 2 * HOUR,
    duration: 2 * HOUR,
  },
];

export const MOCK_VARIABLES: ProcessVariable[] = [
  { varName: 'priority', varValue: 'high', type: 'String', instanceId: 'inst-9001' },
  { varName: 'encounterId', varValue: 'enc-8b357304', type: 'String', instanceId: 'inst-9001' },
  { varName: 'approved', varValue: true, type: 'Boolean', instanceId: 'inst-9003' },
];

/** GroupByProcess: nome processo → conteggi per stato (per il grafico a barre). */
export const MOCK_GROUP_BY_PROCESS: ProcessGroup = {
  'Revisione Radiologica': { ACTIVE: 4, COMPLETED: 12 },
  Ricovero: { ACTIVE: 7, COMPLETED: 3 },
  Dimissione: { ACTIVE: 1, COMPLETED: 20 },
};

export const MOCK_USERS: User[] = [
  { username: 'm.rossi', firstName: 'Mario', lastName: 'Rossi', displayName: 'Mario Rossi' },
  { username: 'g.bianchi', firstName: 'Giulia', lastName: 'Bianchi', displayName: 'Giulia Bianchi' },
  { username: 'a.verdi', firstName: 'Anna', lastName: 'Verdi', displayName: 'Anna Verdi' },
  { username: 'l.ferrari', firstName: 'Luca', lastName: 'Ferrari', displayName: 'Luca Ferrari' },
  { username: 's.conti', firstName: 'Sara', lastName: 'Conti', displayName: 'Sara Conti' },
  { username: 'p.greco', firstName: 'Paolo', lastName: 'Greco', displayName: 'Paolo Greco' },
];

/** Gruppi/ruoli candidati (equivalente di um/role). */
export const MOCK_GROUPS: string[] = [
  'radiologi',
  'medici-reparto',
  'farmacisti',
  'infermieri',
];

export const MOCK_LISTENERS: Listener[] = [
  { name: 'AuditListener', className: 'com.example.workflow.listeners.AuditListener', event: 'end' },
  { name: 'NotifyListener', className: 'com.example.workflow.listeners.NotifyListener', event: 'start' },
];

export const MOCK_MICROSERVICES: Microservice[] = [
  { system: 'EMR', component: 'encounter-service', name: 'Crea Encounter', path: '/emr/encounter' },
  { system: 'ADT', component: 'patient-service', name: 'Cerca Paziente', path: '/adt/patient-list' },
];

export const MOCK_PATIENTS: Patient[] = [
  {
    patientId: 'pat-001',
    patientCentralCode: 'HC40-001',
    name: 'Mario',
    surname: 'Esposito',
    birthDate: '1962-03-12',
    status: 'admitted',
  },
  {
    patientId: 'pat-002',
    patientCentralCode: 'HC40-002',
    name: 'Anna',
    surname: 'Ferrari',
    birthDate: '1978-11-05',
    status: 'admitted',
  },
];

/**
 * XML BPMN restituito da getProcessXml in mock.
 * Include uno UserTask con `camunda:assignee` e un TaskListener di notifica:
 * serve a mostrare il CustomRenderer (etichetta assegnatario + badge notifica).
 */
export const MOCK_BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
  id="Definitions_mock" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="mock_process" isExecutable="true">
    <bpmn2:startEvent id="StartEvent_1" name="Inizio">
      <bpmn2:outgoing>Flow_1</bpmn2:outgoing>
    </bpmn2:startEvent>
    <bpmn2:userTask id="Task_1" name="Validazione referto" camunda:assignee="m.rossi">
      <bpmn2:extensionElements>
        <camunda:taskListener class="com.example.workflow.delegates.NotifyAssignedObservers" event="create"/>
      </bpmn2:extensionElements>
      <bpmn2:incoming>Flow_1</bpmn2:incoming>
      <bpmn2:outgoing>Flow_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="EndEvent_1" name="Fine">
      <bpmn2:incoming>Flow_2</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="Task_1"/>
    <bpmn2:sequenceFlow id="Flow_2" sourceRef="Task_1" targetRef="EndEvent_1"/>
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="mock_process">
      <bpmndi:BPMNShape id="StartEvent_1_di" bpmnElement="StartEvent_1">
        <dc:Bounds x="156" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
        <dc:Bounds x="260" y="98" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="EndEvent_1_di" bpmnElement="EndEvent_1">
        <dc:Bounds x="432" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1">
        <di:waypoint x="192" y="138"/>
        <di:waypoint x="260" y="138"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_2_di" bpmnElement="Flow_2">
        <di:waypoint x="360" y="138"/>
        <di:waypoint x="432" y="138"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn2:definitions>`;
