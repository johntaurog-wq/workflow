"""Parser BPMN minimale + mini-engine di esecuzione.

Gestisce processi lineari (start -> userTask -> ... -> end), robusto a XML
con/senza diagram interchange (DI) e ai prefissi bpmn:/bpmn2:.
"""
import re
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime
from typing import Any

from .models import ProcessInstance, ProcessVariable, Task

# Namespace Camunda per gli attributi di estensione
CAMUNDA_NS = "http://camunda.org/schema/1.0/bpmn"


# ---------------------------------------------------------------------------
# Utility di parsing
# ---------------------------------------------------------------------------
def _local(tag: str) -> str:
    """Ritorna il local-name di un tag (rimuove eventuale namespace)."""
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _camunda_attr(el: ET.Element, name: str) -> str | None:
    """Legge un attributo Camunda provando namespace e forme con prefisso."""
    # Forma con namespace risolto
    val = el.get(f"{{{CAMUNDA_NS}}}{name}")
    if val is not None:
        return val
    # Fallback: prefisso letterale (XML senza dichiarazione del ns risolta)
    for key, value in el.attrib.items():
        if _local(key) == name:
            return value
    return None


def _iter_local(root: ET.Element, *local_names: str):
    """Itera ricorsivamente gli elementi con uno dei local-name indicati."""
    wanted = set(local_names)
    for el in root.iter():
        if _local(el.tag) in wanted:
            yield el


# Tipi di nodo
USER_TASK = "userTask"
START_EVENT = "startEvent"
END_EVENT = "endEvent"
AUTO_TYPES = {
    "task",
    "serviceTask",
    "sendTask",
    "scriptTask",
    "manualTask",
    "businessRuleTask",
    "exclusiveGateway",
    "parallelGateway",
    "inclusiveGateway",
}


class BpmnModel:
    """Modello BPMN parsato: nodi, tipi, flussi uscenti e metadati userTask."""

    def __init__(self, xml: str):
        self.xml = xml
        self.process_id: str | None = None
        self.process_name: str | None = None
        self.node_type: dict[str, str] = {}          # nodeId -> local type
        self.outgoing: dict[str, list[str]] = {}     # nodeId -> [targetRef]
        self.outgoing_flows: dict[str, list[str]] = {}   # nodeId -> [flowId] (ordine doc)
        self.flows: dict[str, dict[str, Any]] = {}   # flowId -> {source, target, condition}
        self.default_flow: dict[str, str] = {}       # nodeId -> flowId di default
        self.start_event: str | None = None
        self.user_tasks: dict[str, dict[str, Any]] = {}  # nodeId -> meta
        self._parse()

    def _parse(self) -> None:
        root = ET.fromstring(self.xml)

        # Processo (id -> key, name -> name)
        for proc in _iter_local(root, "process"):
            self.process_id = proc.get("id")
            self.process_name = proc.get("name") or self.process_id
            break

        # Cerca il process element per scope del parsing
        proc_el = None
        for proc in _iter_local(root, "process"):
            proc_el = proc
            break
        scope = proc_el if proc_el is not None else root

        # Nodi: registra tipo per ogni elemento rilevante
        for el in scope.iter():
            lname = _local(el.tag)
            node_id = el.get("id")
            if not node_id:
                continue
            if lname == START_EVENT:
                self.node_type[node_id] = START_EVENT
                if self.start_event is None:
                    self.start_event = node_id
            elif lname == END_EVENT:
                self.node_type[node_id] = END_EVENT
            elif lname == USER_TASK:
                self.node_type[node_id] = USER_TASK
                self.user_tasks[node_id] = self._user_task_meta(el)
            elif lname in AUTO_TYPES:
                self.node_type[node_id] = lname
                # Gateway divergenti: memorizza il flusso di default (attributo BPMN)
                default = el.get("default")
                if default:
                    self.default_flow[node_id] = default

        # Flussi uscenti (con eventuale conditionExpression per i gateway)
        for flow in _iter_local(scope, "sequenceFlow"):
            fid = flow.get("id")
            src = flow.get("sourceRef")
            tgt = flow.get("targetRef")
            if not (src and tgt):
                continue
            condition = None
            for child in flow:
                if _local(child.tag) == "conditionExpression":
                    condition = (child.text or "").strip() or None
                    break
            self.flows[fid] = {"source": src, "target": tgt, "condition": condition}
            self.outgoing.setdefault(src, []).append(tgt)
            self.outgoing_flows.setdefault(src, []).append(fid)

    @staticmethod
    def _user_task_meta(el: ET.Element) -> dict[str, Any]:
        """Estrae metadati di uno userTask."""
        name = el.get("name") or el.get("id") or ""
        assignee = _camunda_attr(el, "assignee")
        candidate_users = _camunda_attr(el, "candidateUsers") or ""
        candidate_groups = _camunda_attr(el, "candidateGroups") or ""
        type_of = _camunda_attr(el, "typeOf")
        return {
            "name": name,
            "assignee": assignee or None,
            "candidate_users": candidate_users,
            "candidate_groups": candidate_groups,
            "type_of": type_of,
        }


# ---------------------------------------------------------------------------
# Funzioni di engine
# ---------------------------------------------------------------------------
def _now() -> datetime:
    return datetime.utcnow()


# ---------------------------------------------------------------------------
# Valutazione condizioni sui sequence flow (routing dei gateway)
# ---------------------------------------------------------------------------
# Subset di espressioni supportate: `${var OP literal}` con OP in
# == != > < >= <= e literal = stringa quotata / numero / boolean. Sufficiente
# per il routing di un exclusive gateway in base a una variabile d'istanza.
_COND_RE = re.compile(r"^\s*(\w+)\s*(==|!=|>=|<=|>|<)\s*(.+?)\s*$")


def _parse_literal(token: str) -> Any:
    """Interpreta il lato destro: 'x'/\"x\" -> str, true/false -> bool, numero -> int/float."""
    t = token.strip()
    if len(t) >= 2 and t[0] in "'\"" and t[-1] == t[0]:
        return t[1:-1]
    low = t.lower()
    if low == "true":
        return True
    if low == "false":
        return False
    try:
        return float(t) if "." in t else int(t)
    except ValueError:
        return t  # identificatore nudo: confrontato come stringa


def _compare(left: Any, op: str, right: Any) -> bool:
    if isinstance(right, bool):
        lb = str(left).strip().lower() in ("true", "1", "yes") if left is not None else False
        return lb == right if op == "==" else (lb != right if op == "!=" else False)
    if isinstance(right, (int, float)):
        try:
            lv = float(left)
        except (TypeError, ValueError):
            return op == "!="  # variabile non numerica: diversa da un numero
        rv = float(right)
        return {"==": lv == rv, "!=": lv != rv, ">": lv > rv,
                "<": lv < rv, ">=": lv >= rv, "<=": lv <= rv}[op]
    ls = "" if left is None else str(left)
    rs = str(right)
    return {"==": ls == rs, "!=": ls != rs, ">": ls > rs,
            "<": ls < rs, ">=": ls >= rs, "<=": ls <= rs}[op]


def _eval_condition(expr: str, variables: dict[str, Any]) -> bool:
    """Valuta un'espressione di condizione contro le variabili d'istanza."""
    s = expr.strip()
    if (s.startswith("${") or s.startswith("#{")) and s.endswith("}"):
        s = s[2:-1].strip()
    m = _COND_RE.match(s)
    if not m:
        return False
    name, op, rhs = m.group(1), m.group(2), m.group(3)
    return _compare(variables.get(name), op, _parse_literal(rhs))


def _select_target(model: "BpmnModel", node: str, flows: list[str], variables: dict[str, Any]) -> str | None:
    """Sceglie il target uscente da `node` valutando le condizioni sui flussi.

    Ordine: primo flusso condizionato che risulta vero (o non condizionato) ->
    flusso di default del gateway -> primo flusso (fallback per grafi lineari).
    """
    default_id = model.default_flow.get(node)
    for fid in flows:
        if fid == default_id:
            continue
        cond = model.flows.get(fid, {}).get("condition")
        if cond is None:
            return model.flows[fid]["target"]  # flusso incondizionato (percorso lineare)
        if _eval_condition(cond, variables):
            return model.flows[fid]["target"]
    if default_id and default_id in model.flows:
        return model.flows[default_id]["target"]
    return model.flows[flows[0]]["target"] if flows else None


def _vtype(value: Any) -> str:
    """Determina un type-name per la variabile."""
    if isinstance(value, bool):
        return "Boolean"
    if isinstance(value, int):
        return "Integer"
    if isinstance(value, float):
        return "Double"
    return "String"


def _save_variables(db, instance: ProcessInstance, variables: dict[str, Any]) -> None:
    """Salva/aggiorna le variabili sull'istanza."""
    if not variables:
        return
    existing = {v.name: v for v in instance.variables}
    for name, value in variables.items():
        sval = "" if value is None else str(value)
        if name in existing:
            existing[name].value = sval
            existing[name].vtype = _vtype(value)
        else:
            # Append via relazione: mantiene coerente instance.variables (letta dal
            # routing dei gateway subito dopo il salvataggio) e persiste via cascade.
            instance.variables.append(
                ProcessVariable(name=name, value=sval, vtype=_vtype(value))
            )


def start(db, definition, variables: dict[str, Any] | None = None,
          started_by: str | None = None) -> ProcessInstance:
    """Avvia una nuova istanza dalla definizione e avanza dal startEvent."""
    model = BpmnModel(definition.bpmn_xml)
    instance = ProcessInstance(
        id=str(uuid.uuid4()),
        definition_id=definition.id,
        key=definition.key,
        name=definition.name,
        status="ACTIVE",
        start_time=_now(),
        end_time=None,
        started_by=started_by,
    )
    db.add(instance)
    db.flush()  # assegna id/relazioni
    _save_variables(db, instance, variables or {})

    if model.start_event is not None:
        advance(db, instance, model.start_event, model=model)
    else:
        # Nessuno start event: istanza subito completata
        instance.status = "COMPLETED"
        instance.end_time = _now()

    db.flush()
    return instance


def advance(db, instance: ProcessInstance, from_node_id: str, model: BpmnModel | None = None) -> None:
    """Segue il flusso uscente da `from_node_id` e processa il target.

    Su un gateway divergente sceglie il ramo valutando le `conditionExpression`
    dei flussi (con fallback sul `default`); altrimenti segue l'unico flusso.

    Iterativo (no ricorsione) con un set di nodi gia' visitati per evitare
    cicli infiniti su grafi di nodi automatici (es. gateway -> serviceTask ->
    gateway). Su revisita di un nodo, ferma e completa l'istanza.

    - userTask -> crea Task ACTIVE e si ferma (token in attesa).
    - endEvent -> completa l'istanza.
    - nodo auto -> continua l'avanzamento.
    - nessun flusso uscente -> completa l'istanza.
    """
    if model is None:
        model = BpmnModel(instance.definition.bpmn_xml)

    variables = {v.name: v.value for v in instance.variables}

    visited: set[str] = set()
    node = from_node_id
    while True:
        flows = model.outgoing_flows.get(node, [])
        if not flows:
            # Token senza uscita: istanza completata
            instance.status = "COMPLETED"
            instance.end_time = _now()
            return

        # Sceglie il ramo valutando le condizioni (gateway) o il primo flusso.
        target = _select_target(model, node, flows, variables)
        if target is None:
            instance.status = "COMPLETED"
            instance.end_time = _now()
            return

        # Guardia anti-ciclo: nodo auto gia' attraversato -> completa l'istanza
        if target in visited:
            instance.status = "COMPLETED"
            instance.end_time = _now()
            return
        visited.add(target)

        ttype = model.node_type.get(target)

        if ttype == USER_TASK:
            meta = model.user_tasks.get(target, {})
            type_of = meta.get("type_of")
            name = meta.get("name") or target
            task = Task(
                id=str(uuid.uuid4()),
                instance_id=instance.id,
                node_id=target,
                name=name,
                status="ACTIVE",
                assignee=meta.get("assignee"),
                candidate_users=meta.get("candidate_users") or "",
                candidate_groups=meta.get("candidate_groups") or "",
                type_of_kind=(type_of or "Activity"),
                type_of_target=name,
                created=_now(),
                completed_at=None,
            )
            # Usa la relazione per tenere coerente instance.tasks nella sessione
            instance.tasks.append(task)
            db.flush()
            return  # token in attesa sul task

        if ttype == END_EVENT:
            instance.status = "COMPLETED"
            instance.end_time = _now()
            return

        # Nodo automatico (task/serviceTask/gateway/...) o sconosciuto: continua
        node = target


def complete(db, task: Task, variables: dict[str, Any] | None = None) -> None:
    """Completa un task, salva le variabili e fa avanzare il token.

    Idempotente: se il task e' gia' COMPLETED non fa nulla, evitando di
    riavviare advance() dal medesimo node_id e creare task duplicati.
    """
    if task.status == "COMPLETED":
        return
    task.status = "COMPLETED"
    task.completed_at = _now()
    instance = task.instance
    _save_variables(db, instance, variables or {})
    db.flush()
    advance(db, instance, task.node_id)
    db.flush()
