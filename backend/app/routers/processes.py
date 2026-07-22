"""Router dei processi: /wf/process/*"""
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from sqlalchemy import or_

from .. import bpmn_engine
from ..bpmn_engine import BpmnModel
from ..config import CURRENT_USER
from ..db import get_db
from ..models import ProcessDefinition, ProcessInstance, ProcessVariable, Task
from ..schemas import SearchQuery, StartProcessBody
from ..search import get_query_field, paginate

router = APIRouter(prefix="/wf/process", tags=["process"])


def _epoch(dt: datetime | None) -> int | None:
    # i datetime sono naive-UTC (datetime.utcnow): interpretali come UTC, non
    # come ora locale, altrimenti l'epoch è sfasato dell'offset del server.
    return int(dt.replace(tzinfo=timezone.utc).timestamp()) if dt else None


def _parse_date(value) -> datetime | None:
    """Parsa una data ISO o epoch (ms/s) in datetime; None se non parsabile."""
    try:
        if isinstance(value, (int, float)) or str(value).strip().isdigit():
            v = float(value)
            if v > 1e12:  # millisecondi
                v /= 1000.0
            return datetime.utcfromtimestamp(v)
        s = str(value).strip()
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except (ValueError, TypeError, OverflowError):
        return None


def _instance_duration(inst: ProcessInstance) -> int:
    end = inst.end_time or datetime.utcnow()
    if not inst.start_time:
        return 0
    return int((end - inst.start_time).total_seconds())


# ---------------------------------------------------------------------------
# Liste
# ---------------------------------------------------------------------------
@router.post("/ProcessesList")
def processes_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Lista delle definizioni di processo (deployate)."""
    query = db.query(ProcessDefinition)
    process_key = get_query_field(q, "processKey")
    if process_key:
        query = query.filter(ProcessDefinition.key == process_key)
    version = get_query_field(q, "version")
    if version:
        try:
            query = query.filter(ProcessDefinition.version == int(version))
        except (ValueError, TypeError):
            pass
    rows = [
        {
            "processId": d.id,
            "processKey": d.key,
            "processName": d.name,
            "version": d.version,
            "deployedAt": _epoch(d.deployed_at),
            "status": "DEPLOYED",
        }
        for d in query.all()
    ]
    return paginate(rows, q)


@router.post("/HistoryList")
def history_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Storico delle istanze di processo."""
    query = db.query(ProcessInstance)
    process_key = get_query_field(q, "processKey")
    if process_key:
        query = query.filter(ProcessInstance.key == process_key)
    status = get_query_field(q, "status")
    if status:
        query = query.filter(ProcessInstance.status == status)
    name = get_query_field(q, "name", "processName", "nameLike")
    if name:
        like = f"%{name}%"
        query = query.filter(or_(ProcessInstance.name.ilike(like), ProcessInstance.key.ilike(like)))
    date_from = _parse_date(get_query_field(q, "dateStart", "dateFrom"))
    if date_from is not None:
        query = query.filter(ProcessInstance.start_time >= date_from)
    date_to = _parse_date(get_query_field(q, "dateEnd", "dateTo"))
    if date_to is not None:
        query = query.filter(ProcessInstance.start_time <= date_to)

    def _active_task(instance_id: str) -> Task | None:
        # primo task ACTIVE dell'istanza: assignee corrente + id per riassegnare.
        return (
            db.query(Task)
            .filter(Task.instance_id == instance_id, Task.status == "ACTIVE")
            .order_by(Task.created)
            .first()
        )

    rows = []
    for i in query.all():
        active = _active_task(i.id)
        rows.append({
            "processId": i.id,
            "instanceId": i.id,
            "processKey": i.key,
            "processName": i.name,
            "status": i.status,
            "startedBy": i.started_by,
            "assignee": active.assignee if active else None,
            "activeTaskId": active.id if active else None,
            "startTime": _epoch(i.start_time),
            "endTime": _epoch(i.end_time),
            "duration": _instance_duration(i),
        })
    return paginate(rows, q)


@router.post("/VariableList")
def variable_list(q: SearchQuery, db: Session = Depends(get_db)):
    """Variabili di un'istanza (tutte se manca instanceId)."""
    query = db.query(ProcessVariable)
    instance_id = get_query_field(q, "instanceId")
    if instance_id:
        query = query.filter(ProcessVariable.instance_id == instance_id)
    rows = [
        {
            "varName": v.name,
            "varValue": v.value,
            "type": v.vtype,
            "instanceId": v.instance_id,
        }
        for v in query.all()
    ]
    return paginate(rows, q)


@router.get("/GroupByProcess")
def group_by_process(db: Session = Depends(get_db)):
    """Aggrega le istanze per nome di definizione: {name:{ACTIVE,COMPLETED}}."""
    result: dict[str, dict[str, int]] = {}
    for inst in db.query(ProcessInstance).all():
        bucket = result.setdefault(inst.name, {"ACTIVE": 0, "COMPLETED": 0})
        if inst.status in bucket:
            bucket[inst.status] += 1
        else:
            bucket[inst.status] = 1
    return result


@router.get("/BPMNtoXML/{process_id}", response_class=PlainTextResponse)
def bpmn_to_xml(process_id: str, db: Session = Depends(get_db)):
    """XML BPMN da id di definizione oppure di istanza."""
    definition = db.get(ProcessDefinition, process_id)
    if definition is None:
        instance = db.get(ProcessInstance, process_id)
        if instance is not None:
            definition = db.get(ProcessDefinition, instance.definition_id)
    if definition is None:
        return PlainTextResponse(f"Processo {process_id} non trovato", status_code=404)
    return PlainTextResponse(definition.bpmn_xml, media_type="text/plain")


# ---------------------------------------------------------------------------
# Azioni
# ---------------------------------------------------------------------------
@router.post("/StartProcess", response_class=PlainTextResponse)
def start_process(body: StartProcessBody, db: Session = Depends(get_db)):
    """Avvia un'istanza dalla definizione con la process key indicata."""
    definition = (
        db.query(ProcessDefinition)
        .filter(ProcessDefinition.key == body.processKey)
        .order_by(ProcessDefinition.version.desc())
        .first()
    )
    if definition is None:
        return PlainTextResponse(
            f"Definizione {body.processKey} non trovata", status_code=404
        )
    variables = dict(body.startVariables or {})
    if body.encounterId:
        variables.setdefault("encounterId", body.encounterId)
    try:
        instance = bpmn_engine.start(db, definition, variables, started_by=CURRENT_USER)
        db.commit()
    except Exception:
        # XML in DB malformato o errore di commit: rollback ed errore controllato
        db.rollback()
        return PlainTextResponse(
            f"Impossibile avviare il processo {body.processKey}", status_code=400
        )
    return PlainTextResponse(
        f"Processo {body.processKey} avviato (istanza {instance.id})"
    )


@router.delete("/DeleteProcess/{process_id}", response_class=PlainTextResponse)
def delete_process(process_id: str, db: Session = Depends(get_db)):
    """Elimina una definizione (cascata su istanze) oppure una singola istanza."""
    definition = db.get(ProcessDefinition, process_id)
    if definition is not None:
        db.delete(definition)  # cascade su istanze/task/variabili
        db.commit()
        return PlainTextResponse(f"Definizione {process_id} eliminata")

    instance = db.get(ProcessInstance, process_id)
    if instance is not None:
        db.delete(instance)  # cascade su task/variabili
        db.commit()
        return PlainTextResponse(f"Istanza {process_id} eliminata")

    return PlainTextResponse(f"Processo {process_id} non trovato", status_code=404)


@router.post("/ProcessUpload")
async def process_upload(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Deploya una nuova definizione parsando il file .bpmn caricato."""
    raw = await file.read()

    try:
        xml = raw.decode("utf-8")  # file non UTF-8 -> UnicodeDecodeError
        model = BpmnModel(xml)
    except Exception:  # decode fallito o XML non parsabile
        return PlainTextResponse("File BPMN non valido", status_code=400)

    key = model.process_id or (file.filename or "processo").rsplit(".", 1)[0]
    name = model.process_name or key

    # Versionamento: incrementa se esiste gia' una definizione con la stessa key.
    existing = (
        db.query(ProcessDefinition)
        .filter(ProcessDefinition.key == key)
        .order_by(ProcessDefinition.version.desc())
        .first()
    )
    version = (existing.version + 1) if existing else 1

    definition = ProcessDefinition(
        id=str(uuid.uuid4()),
        key=key,
        name=name,
        bpmn_xml=xml,
        version=version,
        deployed_at=datetime.utcnow(),
    )
    db.add(definition)
    db.commit()

    return PlainTextResponse(
        f"File {file.filename} caricato/deployato",
        status_code=200,
        media_type="text/plain",
    )
