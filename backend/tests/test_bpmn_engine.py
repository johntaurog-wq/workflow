"""Test delle funzioni pure del mini-engine BPMN (parsing + routing gateway).

Niente DB: si testano `BpmnModel` (parsing) e le funzioni di valutazione delle
condizioni / selezione del ramo. Eseguire dal root backend:  `pytest`
(o `.venv/bin/python -m pytest`).
"""
from app.bpmn_engine import (
    BpmnModel,
    _compare,
    _eval_condition,
    _parse_literal,
    _select_target,
)

# BPMN con exclusive gateway che ramifica su `proposta` (come il seed demo).
EVAL_BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    id="defs-eval" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="evaluation" name="Valutazione Richiesta" isExecutable="true">
    <bpmn2:startEvent id="start_ev"><bpmn2:outgoing>flow_ev_1</bpmn2:outgoing></bpmn2:startEvent>
    <bpmn2:userTask id="task_valutazione" name="Compila valutazione" camunda:typeOf="test-vars">
      <bpmn2:incoming>flow_ev_1</bpmn2:incoming><bpmn2:outgoing>flow_ev_2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:exclusiveGateway id="gw_ev" name="Esito?" default="flow_ko">
      <bpmn2:incoming>flow_ev_2</bpmn2:incoming>
      <bpmn2:outgoing>flow_ok</bpmn2:outgoing><bpmn2:outgoing>flow_ko</bpmn2:outgoing>
    </bpmn2:exclusiveGateway>
    <bpmn2:userTask id="task_approva" name="Esegui proposta" camunda:typeOf="manual">
      <bpmn2:incoming>flow_ok</bpmn2:incoming><bpmn2:outgoing>flow_ok2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:userTask id="task_respingi" name="Gestisci rifiuto" camunda:typeOf="manual">
      <bpmn2:incoming>flow_ko</bpmn2:incoming><bpmn2:outgoing>flow_ko2</bpmn2:outgoing>
    </bpmn2:userTask>
    <bpmn2:endEvent id="end_ok"><bpmn2:incoming>flow_ok2</bpmn2:incoming></bpmn2:endEvent>
    <bpmn2:endEvent id="end_ko"><bpmn2:incoming>flow_ko2</bpmn2:incoming></bpmn2:endEvent>
    <bpmn2:sequenceFlow id="flow_ev_1" sourceRef="start_ev" targetRef="task_valutazione"/>
    <bpmn2:sequenceFlow id="flow_ev_2" sourceRef="task_valutazione" targetRef="gw_ev"/>
    <bpmn2:sequenceFlow id="flow_ok" name="approva" sourceRef="gw_ev" targetRef="task_approva">
      <bpmn2:conditionExpression xsi:type="bpmn2:tFormalExpression">${proposta == 'approva'}</bpmn2:conditionExpression>
    </bpmn2:sequenceFlow>
    <bpmn2:sequenceFlow id="flow_ko" name="respingi" sourceRef="gw_ev" targetRef="task_respingi"/>
    <bpmn2:sequenceFlow id="flow_ok2" sourceRef="task_approva" targetRef="end_ok"/>
    <bpmn2:sequenceFlow id="flow_ko2" sourceRef="task_respingi" targetRef="end_ko"/>
  </bpmn2:process>
</bpmn2:definitions>
"""

# Processo lineare senza DI, con prefisso bpmn: (non bpmn2:).
LINEAR_BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="d1">
  <bpmn:process id="lin" name="Lineare">
    <bpmn:startEvent id="s"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="t" name="Task" camunda:candidateGroups="g1">
      <bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:endEvent id="e"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t"/>
    <bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="e"/>
  </bpmn:process>
</bpmn:definitions>
"""


# --------------------------- parsing (BpmnModel) ---------------------------
def test_parse_basic():
    m = BpmnModel(EVAL_BPMN)
    assert m.process_id == "evaluation"
    assert m.start_event == "start_ev"
    assert m.node_type["gw_ev"] == "exclusiveGateway"
    assert m.node_type["task_valutazione"] == "userTask"


def test_parse_conditions_and_default():
    m = BpmnModel(EVAL_BPMN)
    assert m.default_flow["gw_ev"] == "flow_ko"
    assert m.flows["flow_ok"]["condition"] == "${proposta == 'approva'}"
    assert m.flows["flow_ko"]["condition"] is None
    assert m.outgoing_flows["gw_ev"] == ["flow_ok", "flow_ko"]


def test_parse_prefix_bpmn_and_usertask_meta():
    m = BpmnModel(LINEAR_BPMN)  # prefisso bpmn: (non bpmn2:), nessun DI
    assert m.process_id == "lin"
    assert m.start_event == "s"
    assert m.user_tasks["t"]["candidate_groups"] == "g1"
    assert m.outgoing_flows["s"] == ["f1"]


# ------------------------------ literal/compare ----------------------------
def test_parse_literal():
    assert _parse_literal("'approva'") == "approva"
    assert _parse_literal('"x"') == "x"
    assert _parse_literal("true") is True
    assert _parse_literal("false") is False
    assert _parse_literal("42") == 42
    assert _parse_literal("3.5") == 3.5
    assert _parse_literal("bare") == "bare"


def test_compare():
    assert _compare("approva", "==", "approva") is True
    assert _compare("approva", "!=", "respingi") is True
    assert _compare("1500", ">", 1000) is True
    assert _compare("1500", "<=", 1000) is False
    assert _compare(None, "==", "x") is False
    assert _compare("notnum", ">", 5) is False  # non numerico vs numero


# ------------------------------- conditions --------------------------------
def test_eval_condition():
    assert _eval_condition("${proposta == 'approva'}", {"proposta": "approva"}) is True
    assert _eval_condition("${proposta == 'approva'}", {"proposta": "respingi"}) is False
    assert _eval_condition("${proposta == 'approva'}", {}) is False  # var mancante
    assert _eval_condition("${amount > 1000}", {"amount": "1500"}) is True
    assert _eval_condition("${approved == true}", {"approved": "true"}) is True
    assert _eval_condition("garbage", {}) is False  # espressione non valida


# --------------------------- routing (gateway) -----------------------------
def test_select_target_routing():
    m = BpmnModel(EVAL_BPMN)
    gw = m.outgoing_flows["gw_ev"]
    assert _select_target(m, "gw_ev", gw, {"proposta": "approva"}) == "task_approva"
    assert _select_target(m, "gw_ev", gw, {"proposta": "respingi"}) == "task_respingi"
    assert _select_target(m, "gw_ev", gw, {}) == "task_respingi"  # default


def test_select_target_linear():
    m = BpmnModel(LINEAR_BPMN)
    assert _select_target(m, "s", m.outgoing_flows["s"], {}) == "t"
    assert _select_target(m, "t", m.outgoing_flows["t"], {}) == "e"
