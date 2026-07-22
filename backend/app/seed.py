"""Seed dei dati iniziali.

Riproduce nel DB il dataset "mock" del frontend (workflow-mock-data.ts) come base
di partenza reale e persistente, ARRICCHITA: piu' pazienti/encounter collegati alle
istanze (via variabili), assegnatari vari e kind di esecuzione diversi.
Conteggi (attive/completate): Rad 4/12, Ricovero 7/3, Dimissione 1/20, Valutazione 3/8.
La "Valutazione Richiesta" e' il processo demo con exclusive gateway che ramifica
sulla variabile `proposta` (vedi EVALUATION_BPMN).
Le istanze sono generate via mini-engine, quindi restano operabili e coerenti.

- Auto-seed all'avvio SOLO se il DB e' vuoto.
- Reseed manuale: `python -m app.seed --reset`  (oppure `./run.sh --reseed`).
"""
import argparse
import random
import uuid
from datetime import datetime, timedelta

from . import bpmn_engine
from .models import (
    AppUser,
    Encounter,
    ListenerDef,
    MicroserviceDef,
    Patient,
    ProcessDefinition,
    ProcessInstance,
    ProcessVariable,
    Task,
)

NOW = datetime.utcnow()
NOTIFY_CLASS = "com.example.workflow.delegates.NotifyAssignedObservers"
# Chi "avvia" le istanze nel seed (colonna started_by / "avviato da").
_STARTERS = ["m.rossi", "l.ferrari", "s.conti", "g.bianchi"]

# ---------------------------------------------------------------------------
# Definizioni BPMN
# ---------------------------------------------------------------------------
RADIOLOGY_BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
    xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
    xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
    xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    id="defs-radiology" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="radiology-review" name="Revisione Radiologica" isExecutable="true">
    <bpmn2:startEvent id="start_rad" name="Avvio">
      <bpmn2:outgoing>flow_rad_1</bpmn2:outgoing>
    </bpmn2:startEvent>
    <bpmn2:userTask id="task_validazione" name="Validazione referto"
        camunda:candidateUsers="m.rossi,g.bianchi" camunda:candidateGroups="radiologi" camunda:typeOf="test-vars">
      <bpmn2:extensionElements>
        <camunda:taskListener class="%s" event="create"/>
      </bpmn2:extensionElements>
      <bpmn2:incoming>flow_rad_1</bpmn2:incoming>
      <bpmn2:outgoing>flow_rad_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="end_rad" name="Fine">
      <bpmn2:incoming>flow_rad_2</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:sequenceFlow id="flow_rad_1" sourceRef="start_rad" targetRef="task_validazione"/>
    <bpmn2:sequenceFlow id="flow_rad_2" sourceRef="task_validazione" targetRef="end_rad"/>
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="diag_rad">
    <bpmndi:BPMNPlane id="plane_rad" bpmnElement="radiology-review">
      <bpmndi:BPMNShape id="start_rad_di" bpmnElement="start_rad">
        <dc:Bounds x="156" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_validazione_di" bpmnElement="task_validazione">
        <dc:Bounds x="260" y="98" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="end_rad_di" bpmnElement="end_rad">
        <dc:Bounds x="432" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="flow_rad_1_di" bpmnElement="flow_rad_1">
        <di:waypoint x="192" y="138"/>
        <di:waypoint x="260" y="138"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_rad_2_di" bpmnElement="flow_rad_2">
        <di:waypoint x="360" y="138"/>
        <di:waypoint x="432" y="138"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn2:definitions>
""" % NOTIFY_CLASS

# Ricovero: primo userTask = selezione paziente (handler select-patient).
ADMISSION_BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
    xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
    xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
    xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    id="defs-admission" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="admission" name="Ricovero" isExecutable="true">
    <bpmn2:startEvent id="start_adm" name="Avvio">
      <bpmn2:outgoing>flow_adm_1</bpmn2:outgoing>
    </bpmn2:startEvent>
    <bpmn2:userTask id="task_anamnesi" name="Compila anamnesi"
        camunda:candidateUsers="m.rossi,g.bianchi" camunda:typeOf="select-patient">
      <bpmn2:incoming>flow_adm_1</bpmn2:incoming>
      <bpmn2:outgoing>flow_adm_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:userTask id="task_approvazione" name="Approvazione"
        camunda:candidateGroups="medici-reparto" camunda:typeOf="manual">
      <bpmn2:incoming>flow_adm_2</bpmn2:incoming>
      <bpmn2:outgoing>flow_adm_3</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="end_adm" name="Fine">
      <bpmn2:incoming>flow_adm_3</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:sequenceFlow id="flow_adm_1" sourceRef="start_adm" targetRef="task_anamnesi"/>
    <bpmn2:sequenceFlow id="flow_adm_2" sourceRef="task_anamnesi" targetRef="task_approvazione"/>
    <bpmn2:sequenceFlow id="flow_adm_3" sourceRef="task_approvazione" targetRef="end_adm"/>
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="diag_adm">
    <bpmndi:BPMNPlane id="plane_adm" bpmnElement="admission">
      <bpmndi:BPMNShape id="start_adm_di" bpmnElement="start_adm">
        <dc:Bounds x="156" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_anamnesi_di" bpmnElement="task_anamnesi">
        <dc:Bounds x="250" y="98" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_approvazione_di" bpmnElement="task_approvazione">
        <dc:Bounds x="410" y="98" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="end_adm_di" bpmnElement="end_adm">
        <dc:Bounds x="572" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="flow_adm_1_di" bpmnElement="flow_adm_1">
        <di:waypoint x="192" y="138"/>
        <di:waypoint x="250" y="138"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_adm_2_di" bpmnElement="flow_adm_2">
        <di:waypoint x="350" y="138"/>
        <di:waypoint x="410" y="138"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_adm_3_di" bpmnElement="flow_adm_3">
        <di:waypoint x="510" y="138"/>
        <di:waypoint x="572" y="138"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn2:definitions>
"""

DISCHARGE_BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
    xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
    xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
    xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    id="defs-discharge" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="discharge" name="Dimissione" isExecutable="true">
    <bpmn2:startEvent id="start_dis" name="Avvio">
      <bpmn2:outgoing>flow_dis_1</bpmn2:outgoing>
    </bpmn2:startEvent>
    <bpmn2:userTask id="task_dimissione" name="Approvazione dimissione"
        camunda:candidateGroups="medici-reparto" camunda:typeOf="manual">
      <bpmn2:incoming>flow_dis_1</bpmn2:incoming>
      <bpmn2:outgoing>flow_dis_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="end_dis" name="Fine">
      <bpmn2:incoming>flow_dis_2</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:sequenceFlow id="flow_dis_1" sourceRef="start_dis" targetRef="task_dimissione"/>
    <bpmn2:sequenceFlow id="flow_dis_2" sourceRef="task_dimissione" targetRef="end_dis"/>
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="diag_dis">
    <bpmndi:BPMNPlane id="plane_dis" bpmnElement="discharge">
      <bpmndi:BPMNShape id="start_dis_di" bpmnElement="start_dis">
        <dc:Bounds x="156" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_dimissione_di" bpmnElement="task_dimissione">
        <dc:Bounds x="260" y="98" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="end_dis_di" bpmnElement="end_dis">
        <dc:Bounds x="432" y="120" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="flow_dis_1_di" bpmnElement="flow_dis_1">
        <di:waypoint x="192" y="138"/>
        <di:waypoint x="260" y="138"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_dis_2_di" bpmnElement="flow_dis_2">
        <di:waypoint x="360" y="138"/>
        <di:waypoint x="432" y="138"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn2:definitions>
"""

# Valutazione Richiesta: dimostra il ROUTING per variabile.
# start -> "Compila valutazione" (test-vars: setta `proposta`) -> exclusive gateway
#   -> ${proposta == 'approva'}  -> "Esegui proposta"  (ramo approva)
#   -> default                    -> "Gestisci rifiuto" (ramo respingi)
EVALUATION_BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
    xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
    xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
    xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    id="defs-evaluation" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="evaluation" name="Valutazione Richiesta" isExecutable="true">
    <bpmn2:startEvent id="start_ev" name="Avvio">
      <bpmn2:outgoing>flow_ev_1</bpmn2:outgoing>
    </bpmn2:startEvent>
    <bpmn2:userTask id="task_valutazione" name="Compila valutazione"
        camunda:candidateGroups="medici-reparto" camunda:typeOf="test-vars">
      <bpmn2:incoming>flow_ev_1</bpmn2:incoming>
      <bpmn2:outgoing>flow_ev_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:exclusiveGateway id="gw_ev" name="Esito?" default="flow_ko">
      <bpmn2:incoming>flow_ev_2</bpmn2:incoming>
      <bpmn2:outgoing>flow_ok</bpmn2:outgoing>
      <bpmn2:outgoing>flow_ko</bpmn2:outgoing>
    </bpmn2:exclusiveGateway>
    <bpmn2:userTask id="task_approva" name="Esegui proposta"
        camunda:candidateGroups="medici-reparto" camunda:typeOf="manual">
      <bpmn2:incoming>flow_ok</bpmn2:incoming>
      <bpmn2:outgoing>flow_ok2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:userTask id="task_respingi" name="Gestisci rifiuto"
        camunda:candidateGroups="medici-reparto" camunda:typeOf="manual">
      <bpmn2:incoming>flow_ko</bpmn2:incoming>
      <bpmn2:outgoing>flow_ko2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="end_ok" name="Approvata">
      <bpmn2:incoming>flow_ok2</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:endEvent id="end_ko" name="Respinta">
      <bpmn2:incoming>flow_ko2</bpmn2:incoming>
    </bpmn2:endEvent>
    <bpmn2:sequenceFlow id="flow_ev_1" sourceRef="start_ev" targetRef="task_valutazione"/>
    <bpmn2:sequenceFlow id="flow_ev_2" sourceRef="task_valutazione" targetRef="gw_ev"/>
    <bpmn2:sequenceFlow id="flow_ok" name="approva" sourceRef="gw_ev" targetRef="task_approva">
      <bpmn2:conditionExpression xsi:type="bpmn2:tFormalExpression">${proposta == 'approva'}</bpmn2:conditionExpression>
    </bpmn2:sequenceFlow>
    <bpmn2:sequenceFlow id="flow_ko" name="respingi" sourceRef="gw_ev" targetRef="task_respingi"/>
    <bpmn2:sequenceFlow id="flow_ok2" sourceRef="task_approva" targetRef="end_ok"/>
    <bpmn2:sequenceFlow id="flow_ko2" sourceRef="task_respingi" targetRef="end_ko"/>
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="diag_ev">
    <bpmndi:BPMNPlane id="plane_ev" bpmnElement="evaluation">
      <bpmndi:BPMNShape id="start_ev_di" bpmnElement="start_ev">
        <dc:Bounds x="160" y="180" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_valutazione_di" bpmnElement="task_valutazione">
        <dc:Bounds x="250" y="158" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="gw_ev_di" bpmnElement="gw_ev" isMarkerVisible="true">
        <dc:Bounds x="410" y="173" width="50" height="50"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_approva_di" bpmnElement="task_approva">
        <dc:Bounds x="530" y="80" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="task_respingi_di" bpmnElement="task_respingi">
        <dc:Bounds x="530" y="260" width="100" height="80"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="end_ok_di" bpmnElement="end_ok">
        <dc:Bounds x="700" y="102" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="end_ko_di" bpmnElement="end_ko">
        <dc:Bounds x="700" y="282" width="36" height="36"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="flow_ev_1_di" bpmnElement="flow_ev_1">
        <di:waypoint x="196" y="198"/>
        <di:waypoint x="250" y="198"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_ev_2_di" bpmnElement="flow_ev_2">
        <di:waypoint x="350" y="198"/>
        <di:waypoint x="410" y="198"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_ok_di" bpmnElement="flow_ok">
        <di:waypoint x="435" y="173"/>
        <di:waypoint x="435" y="120"/>
        <di:waypoint x="530" y="120"/>
        <bpmndi:BPMNLabel><dc:Bounds x="443" y="95" width="44" height="14"/></bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_ko_di" bpmnElement="flow_ko">
        <di:waypoint x="435" y="223"/>
        <di:waypoint x="435" y="300"/>
        <di:waypoint x="530" y="300"/>
        <bpmndi:BPMNLabel><dc:Bounds x="443" y="303" width="48" height="14"/></bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_ok2_di" bpmnElement="flow_ok2">
        <di:waypoint x="630" y="120"/>
        <di:waypoint x="700" y="120"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="flow_ko2_di" bpmnElement="flow_ko2">
        <di:waypoint x="630" y="300"/>
        <di:waypoint x="700" y="300"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn2:definitions>
"""

# Pazienti (HC40-001 con encounter del mock; gli altri arricchiscono la base).
PATIENTS = [
    ("HC40-001", "Mario", "Esposito", "1962-03-12", "admitted", "enc-8b357304"),
    ("HC40-002", "Anna", "Ferrari", "1978-11-05", "admitted", "enc-HC40-002"),
    ("HC40-003", "Giuseppe", "Romano", "1955-08-30", "admitted", "enc-HC40-003"),
    ("HC40-004", "Lucia", "Marino", "1990-01-17", "discharged", "enc-HC40-004"),
    ("HC40-005", "Francesco", "Greco", "1971-06-09", "admitted", "enc-HC40-005"),
    ("HC40-006", "Maria", "Bruno", "1948-12-02", "admitted", "enc-HC40-006"),
    ("HC40-007", "Antonio", "Gallo", "1983-04-25", "discharged", "enc-HC40-007"),
    ("HC40-008", "Elena", "Costa", "2001-09-14", "admitted", "enc-HC40-008"),
]

# Tabelle in ordine FK-safe (figli -> padri) per il reset.
_ALL_MODELS = [
    ProcessVariable,
    Task,
    ProcessInstance,
    ProcessDefinition,
    Encounter,
    Patient,
    MicroserviceDef,
    ListenerDef,
    AppUser,
]


def _is_empty(db) -> bool:
    return (
        db.query(AppUser).first() is None
        and db.query(ProcessDefinition).first() is None
    )


def reset(db) -> None:
    """Svuota tutte le tabelle del dominio (per un reseed pulito)."""
    for model in _ALL_MODELS:
        db.query(model).delete()
    db.flush()


def _backdate(db, instance: ProcessInstance, hours_ago: int) -> None:
    """Retrodata istanza e relativi task per durate/storico realistici."""
    base = NOW - timedelta(hours=hours_ago)
    instance.start_time = base
    tasks = db.query(Task).filter(Task.instance_id == instance.id).all()
    last_completed = base
    for t in tasks:
        t.created = base + timedelta(minutes=random.randint(0, 30))
        if t.status == "COMPLETED":
            t.completed_at = t.created + timedelta(minutes=random.randint(20, 600))
            last_completed = max(last_completed, t.completed_at)
    if instance.status == "COMPLETED":
        instance.end_time = last_completed


def _seed_instances(
    db,
    definition: ProcessDefinition,
    n_active: int,
    n_completed: int,
    assign_active: int = 0,
    assignees: list[str] | None = None,
    base_vars=None,
    complete_vars=None,
) -> None:
    """Genera istanze attive/completate via mini-engine, ognuna collegata a un
    paziente/encounter (variabili) e con tempi retrodatati.

    `complete_vars`: callable che ritorna le variabili con cui completare i task
    di un'istanza (default `{"esito": "validato"}`); usato per pilotare il ramo
    dei processi con gateway (es. Valutazione: `proposta` = approva/respingi)."""
    assignees = assignees or ["m.rossi"]

    def vars_for():
        pid, _, _, _, _, enc = random.choice(PATIENTS)
        v = {"patientCentralCode": pid, "encounterId": enc}
        if base_vars:
            v.update(base_vars())
        return v

    for i in range(n_active):
        inst = bpmn_engine.start(db, definition, vars_for(), started_by=random.choice(_STARTERS))
        db.flush()
        if i < assign_active:
            t = (
                db.query(Task)
                .filter(Task.instance_id == inst.id, Task.status == "ACTIVE")
                .first()
            )
            if t:
                t.assignee = assignees[i % len(assignees)]
        _backdate(db, inst, random.randint(1, 72))

    for i in range(n_completed):
        inst = bpmn_engine.start(db, definition, vars_for(), started_by=random.choice(_STARTERS))
        db.flush()
        # Variabili di completamento decise una volta per istanza (ramo coerente).
        cvars = complete_vars() if complete_vars else {"esito": "validato"}
        guard = 0
        while guard < 50:
            guard += 1
            t = (
                db.query(Task)
                .filter(Task.instance_id == inst.id, Task.status == "ACTIVE")
                .first()
            )
            if t is None:
                break
            bpmn_engine.complete(db, t, cvars)
        db.flush()
        _backdate(db, inst, random.randint(24, 24 * 30))


def seed(db) -> None:
    """Popola i dati iniziali se il DB e' vuoto. Idempotente."""
    if not _is_empty(db):
        return

    random.seed(42)  # dataset riproducibile

    # --- Utenti ---
    db.add_all([
        AppUser(username="m.rossi", display_name="Mario Rossi",
                first_name="Mario", last_name="Rossi", roles="radiologi,medici-reparto"),
        AppUser(username="g.bianchi", display_name="Giulia Bianchi",
                first_name="Giulia", last_name="Bianchi", roles="radiologi"),
        AppUser(username="a.verdi", display_name="Anna Verdi",
                first_name="Anna", last_name="Verdi", roles="farmacisti"),
        AppUser(username="l.ferrari", display_name="Luca Ferrari",
                first_name="Luca", last_name="Ferrari", roles="medici-reparto"),
        AppUser(username="s.conti", display_name="Sara Conti",
                first_name="Sara", last_name="Conti", roles="infermieri"),
        AppUser(username="p.greco", display_name="Paolo Greco",
                first_name="Paolo", last_name="Greco", roles=""),
    ])

    # --- Listener ---
    db.add_all([
        ListenerDef(name="AuditListener", class_name="com.example.workflow.listeners.AuditListener", event="end"),
        ListenerDef(name="NotifyListener", class_name="com.example.workflow.listeners.NotifyListener", event="start"),
        ListenerDef(name="NotifyAssignedObservers", class_name=NOTIFY_CLASS, event="create"),
    ])

    # --- Microservizi ---
    db.add_all([
        MicroserviceDef(system="EMR", component="encounter-service",
                        name="Crea Encounter", path="/emr/encounter"),
        MicroserviceDef(system="ADT", component="patient-service",
                        name="Cerca Paziente", path="/adt/patient-list"),
    ])

    # --- Pazienti + Encounter (collegati) ---
    for pid, name, surname, birth, status, enc in PATIENTS:
        db.add(Patient(patient_id=pid, patient_central_code=pid,
                       name=name, surname=surname, birth_date=birth, status=status))
        db.add(Encounter(encounter_id=enc, encounter_central_code=pid,
                         patient_central_code=pid))

    # --- Definizioni di processo (versioni come nel mock) ---
    rad_def = ProcessDefinition(id=str(uuid.uuid4()), key="radiology-review",
                                name="Revisione Radiologica", bpmn_xml=RADIOLOGY_BPMN,
                                version=3, deployed_at=NOW)
    adm_def = ProcessDefinition(id=str(uuid.uuid4()), key="admission",
                                name="Ricovero", bpmn_xml=ADMISSION_BPMN,
                                version=1, deployed_at=NOW)
    dis_def = ProcessDefinition(id=str(uuid.uuid4()), key="discharge",
                                name="Dimissione", bpmn_xml=DISCHARGE_BPMN,
                                version=2, deployed_at=NOW)
    eval_def = ProcessDefinition(id=str(uuid.uuid4()), key="evaluation",
                                 name="Valutazione Richiesta", bpmn_xml=EVALUATION_BPMN,
                                 version=1, deployed_at=NOW)
    db.add_all([rad_def, adm_def, dis_def, eval_def])
    db.flush()

    priorities = ["high", "media", "bassa"]

    # Revisione Radiologica: 4 attive (3 assegnate: 2 a m.rossi, 1 a g.bianchi), 12 completate
    _seed_instances(db, rad_def, n_active=4, n_completed=12,
                    assign_active=3, assignees=["m.rossi", "m.rossi", "g.bianchi"],
                    base_vars=lambda: {"priority": random.choice(priorities)})
    # Ricovero: 7 attive (3 assegnate: 2 a m.rossi, 1 a l.ferrari), 3 completate
    _seed_instances(db, adm_def, n_active=7, n_completed=3,
                    assign_active=3, assignees=["m.rossi", "m.rossi", "l.ferrari"],
                    base_vars=lambda: {"reparto": random.choice(["Medicina", "Cardiologia", "Chirurgia"])})
    # Dimissione: 1 attiva (candidato per ruolo medici-reparto), 20 completate
    _seed_instances(db, dis_def, n_active=1, n_completed=20,
                    assign_active=0, base_vars=lambda: {"approved": "true"})
    # Valutazione Richiesta: 3 attive assegnate a m.rossi (ferme sul task test-vars,
    # pronte per provare il routing "Esegui"), 8 completate divise sui due rami
    # in base a `proposta` (approva -> "Esegui proposta", respingi -> "Gestisci rifiuto").
    _seed_instances(db, eval_def, n_active=3, n_completed=8,
                    assign_active=3, assignees=["m.rossi", "m.rossi", "m.rossi"],
                    complete_vars=lambda: {"proposta": random.choice(["approva", "respingi"])})

    db.commit()


def _summary(db) -> str:
    from collections import Counter
    insts = db.query(ProcessInstance).all()
    by_name = Counter()
    for x in insts:
        by_name[(x.name, x.status)] += 1
    tasks = db.query(Task).all()
    act = [t for t in tasks if t.status == "ACTIVE"]
    mine = [t for t in act if t.assignee == "m.rossi"]
    lines = [
        f"Definizioni: {db.query(ProcessDefinition).count()}",
        f"Istanze: {len(insts)}  Task: {len(tasks)} (attivi {len(act)}, miei {len(mine)})",
        f"Utenti: {db.query(AppUser).count()}  Pazienti: {db.query(Patient).count()}  "
        f"Encounter: {db.query(Encounter).count()}  Variabili: {db.query(ProcessVariable).count()}",
    ]
    for name in sorted({n for n, _ in by_name}):
        lines.append(f"  {name}: ACTIVE={by_name[(name,'ACTIVE')]} COMPLETED={by_name[(name,'COMPLETED')]}")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed/reseed del DB workflow")
    parser.add_argument("--reset", action="store_true", help="svuota le tabelle prima di seedare")
    args = parser.parse_args()

    from .db import Base, SessionLocal, engine

    if args.reset:
        # Reset a livello di SCHEMA (non solo righe): recepisce le modifiche ai
        # modelli, es. nuove colonne, che create_all da solo non aggiungerebbe.
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        seed(db)
        print("Seed completato.\n" + _summary(db))
    finally:
        db.close()
