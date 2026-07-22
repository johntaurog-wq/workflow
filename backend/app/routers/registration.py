"""Router di registrazione: /wf/registration/*"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import ListenerDef, MicroserviceDef

router = APIRouter(prefix="/wf/registration", tags=["registration"])


@router.get("/getListeners")
def get_listeners(db: Session = Depends(get_db)):
    """Elenco dei listener registrati."""
    rows = db.query(ListenerDef).all()
    return [
        {"name": r.name, "className": r.class_name, "event": r.event}
        for r in rows
    ]


@router.get("/getMicroservices")
def get_microservices(db: Session = Depends(get_db)):
    """Elenco dei microservizi registrati."""
    rows = db.query(MicroserviceDef).all()
    return [
        {"system": r.system, "component": r.component, "name": r.name, "path": r.path}
        for r in rows
    ]
