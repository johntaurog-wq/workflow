"""Router dei task: /wf/task/*"""
from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from .. import bpmn_engine
from ..config import CURRENT_USER
from ..db import get_db
from ..models import AppUser, ProcessInstance, ProcessVariable, Task
from ..schemas import CompleteTaskBody, SearchQuery
from ..search import get_query_field, paginate

router = APIRouter(prefix="/wf/task", tags=["task"])


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------
def _csv_list(value: str | None) -> list[str]:
    """Converte una stringa csv in lista pulita."""
    if not value:
        return []
    return [v.strip() for v in value.split(",") if v.strip()]


def _current_user_roles(db: Session) -> list[str]:
    user = db.get(AppUser, CURRENT_USER)
    return _csv_list(user.roles) if user else []


def _instance_variables(db: Session, instance_id: str) -> list[dict]:
    """Variabili di un'istanza nella forma {varName, varValue}."""
    rows = (
        db.query(ProcessVariable)
        .filter(ProcessVariable.instance_id == instance_id)
        .all()
    )
    return [{"varName": r.name, "varValue": r.value} for r in rows]


def _serialize_task(db: Session, task: Task) -> dict:
    """Serializza un Task nella forma attesa dal FE."""
    instance: ProcessInstance | None = task.instance
    process_key = instance.key if instance else ""
    process_id = instance.definition_id if instance else ""
    # naive-UTC → epoch UTC (vedi _epoch in processes.py)
    created_epoch = int(task.created.replace(tzinfo=timezone.utc).timestamp()) if task.created else 0
    # durata in secondi dal momento di creazione
    end = task.completed_at or datetime.utcnow()
    duration = int((end - task.created).total_seconds()) if task.created else 0
    kind = task.type_of_kind or "Activity"
    target = task.type_of_target or task.name
    return {
        "taskId": task.id,
        "taskName": task.name,
        "taskKey": task.node_id,  # id dell'elemento BPMN (per evidenziare sul diagramma)
        "typeOf": [kind, target],
        "taskVariables": _instance_variables(db, task.instance_id),
        "taskCandidateUsers": _csv_list(task.candidate_users),
        "taskGroupUsers": _csv_list(task.candidate_groups),
        "processKey": process_key,
        "processId": process_id,
        "instanceId": task.instance_id,
        "status": task.status,
        "assignee": task.assignee,
        "duration": duration,
        "created": created_epoch,
    }


def _apply_common_filters(query, q) -> list:
    """Applica i filtri comuni (status, processKey, taskName, dateStart)
    a una query SQLAlchemy su Task (joined con ProcessInstance)."""
    status = get_query_field(q, "status")
    if status:
        query = query.filter(Task.status == status)

    process_key = get_query_field(q, "processKey")
    if process_key:
        query = query.filter(ProcessInstance.key == process_key)

    task_name = get_query_field(q, "taskName")
    if task_name:
        query = query.filter(Task.name.ilike(f"%{task_name}%"))

    date_start = get_query_field(q, "dateStart")
    if date_start:
        parsed = _parse_date(date_start)
        if parsed is not None:
            query = query.filter(Task.created >= parsed)

    return query


def _parse_date(value):
    """Parsa una data ISO o epoch (ms/s) in datetime; None se non parsabile."""
    try:
        if isinstance(value, (int, float)):
            v = float(value)
            if v > 1e12:  # millisecondi
                v /= 1000.0
            return datetime.utcfromtimestamp(v)
        s = str(value).strip()
        if s.isdigit():
            v = float(s)
            if v > 1e12:
                v /= 1000.0
            return datetime.utcfromtimestamp(v)
        # ISO 8601 (gestisce eventuale Z)
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except (ValueError, TypeError, OverflowError):
        return None


def _base_query(db: Session):
    return db.query(Task).join(ProcessInstance, Task.instance_id == ProcessInstance.id)


# ---------------------------------------------------------------------------
# Liste task
# ---------------------------------------------------------------------------
@router.post("/MyTaskList")
def my_task_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Task ACTIVE assegnati a CURRENT_USER."""
    query = _base_query(db).filter(Task.assignee == CURRENT_USER)
    query = _apply_common_filters(query, q)
    rows = [_serialize_task(db, t) for t in query.all()]
    return paginate(rows, q)


@router.post("/MyCandidateTaskList")
def my_candidate_task_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Task NON assegnati con CURRENT_USER tra i candidate_users."""
    query = _base_query(db).filter(
        Task.status == "ACTIVE",
        (Task.assignee.is_(None)) | (Task.assignee == ""),
    )
    query = _apply_common_filters(query, q)
    rows = []
    for t in query.all():
        if CURRENT_USER in _csv_list(t.candidate_users):
            rows.append(_serialize_task(db, t))
    return paginate(rows, q)


@router.post("/MyCandidateRoleTaskList")
def my_candidate_role_task_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Task NON assegnati i cui candidate_groups intersecano i ruoli di CURRENT_USER."""
    roles = set(_current_user_roles(db))
    query = _base_query(db).filter(
        Task.status == "ACTIVE",
        (Task.assignee.is_(None)) | (Task.assignee == ""),
    )
    query = _apply_common_filters(query, q)
    rows = []
    for t in query.all():
        groups = set(_csv_list(t.candidate_groups))
        if roles & groups:
            rows.append(_serialize_task(db, t))
    return paginate(rows, q)


@router.post("/MyCandidateSiteTaskList")
def my_candidate_site_task_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Approssimazione 'site': task NON assegnati con candidate_groups non vuoto."""
    query = _base_query(db).filter(
        Task.status == "ACTIVE",
        (Task.assignee.is_(None)) | (Task.assignee == ""),
    )
    query = _apply_common_filters(query, q)
    rows = []
    for t in query.all():
        if _csv_list(t.candidate_groups):
            rows.append(_serialize_task(db, t))
    return paginate(rows, q)


@router.get("/CandidatesCount")
def candidates_count(db: Session = Depends(get_db)):
    """Conteggi delle tre liste candidati; totalItems = distinti."""
    roles = set(_current_user_roles(db))
    unassigned = (
        _base_query(db)
        .filter(Task.status == "ACTIVE")
        .filter((Task.assignee.is_(None)) | (Task.assignee == ""))
        .all()
    )
    user_ids, site_ids, role_ids = set(), set(), set()
    for t in unassigned:
        users = _csv_list(t.candidate_users)
        groups = _csv_list(t.candidate_groups)
        if CURRENT_USER in users:
            user_ids.add(t.id)
        if groups:
            site_ids.add(t.id)
        if roles & set(groups):
            role_ids.add(t.id)
    total = user_ids | site_ids | role_ids
    return {
        "userItems": len(user_ids),
        "siteItems": len(site_ids),
        "roleItems": len(role_ids),
        "totalItems": len(total),
    }


# ---------------------------------------------------------------------------
# Azioni sui task
# ---------------------------------------------------------------------------
@router.post("/ClaimingTask/{task_id}", response_class=PlainTextResponse)
def claim_task(task_id: str, db: Session = Depends(get_db)):
    """Assegna il task a CURRENT_USER."""
    task = db.get(Task, task_id)
    if task is None:
        return PlainTextResponse(f"Task {task_id} non trovato", status_code=404)
    task.assignee = CURRENT_USER
    db.commit()
    return PlainTextResponse(f"Task {task_id} preso in carico da {CURRENT_USER}")


@router.post("/CompleteTask", response_class=PlainTextResponse)
def complete_task(body: CompleteTaskBody, db: Session = Depends(get_db)):
    """Completa il task, salva le variabili e fa avanzare il mini-engine."""
    task = db.get(Task, body.taskId)
    if task is None:
        return PlainTextResponse(f"Task {body.taskId} non trovato", status_code=404)
    if task.status != "ACTIVE":
        return PlainTextResponse(
            f"Task {body.taskId} non e' attivo", status_code=409
        )
    if task.instance is None:
        # Task orfano (dati inconsistenti): evita AttributeError nell'engine
        return PlainTextResponse(
            f"Task {body.taskId} senza istanza", status_code=409
        )
    bpmn_engine.complete(db, task, body.taskVariables or {})
    db.commit()
    return PlainTextResponse(f"Task {body.taskId} completato")


@router.post("/SettingAssignee", response_class=PlainTextResponse)
def setting_assignee(body: list[str | None] = Body(...), db: Session = Depends(get_db)):
    """Imposta/azzera l'assignee. Body = ARRAY top-level [taskId, assignee|null]."""
    if not body:
        return PlainTextResponse("Body non valido", status_code=400)
    task_id = body[0]
    assignee = body[1] if len(body) > 1 else None
    task = db.get(Task, task_id)
    if task is None:
        return PlainTextResponse(f"Task {task_id} non trovato", status_code=404)
    task.assignee = assignee if assignee else None
    db.commit()
    if task.assignee:
        return PlainTextResponse(f"Task {task_id} assegnato a {task.assignee}")
    return PlainTextResponse(f"Assegnazione del task {task_id} rimossa")


@router.post("/ProcessHistoryTasks")
def process_history_tasks(q: SearchQuery, db: Session = Depends(get_db)):
    """Task (anche completati) di un'istanza. Filtro opzionale instanceId."""
    query = _base_query(db)
    instance_id = get_query_field(q, "instanceId")
    if instance_id:
        query = query.filter(Task.instance_id == instance_id)
    query = _apply_common_filters(query, q)
    rows = [_serialize_task(db, t) for t in query.all()]
    return paginate(rows, q)
