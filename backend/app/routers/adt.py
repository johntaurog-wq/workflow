"""Router ADT/EMR: /adt/* e /emr/*"""
import uuid
from typing import Any

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Encounter, Patient

router = APIRouter(tags=["adt"])


@router.post("/adt/patient-list/search")
def patient_list_search(
    body: Any = Body(default=None),
    language: str | None = None,
    db: Session = Depends(get_db),
):
    """Lista pazienti. Body qualsiasi; param query 'language' opzionale e ignorato."""
    rows = db.query(Patient).all()
    items = [
        {
            "patientId": p.patient_id,
            "patientCentralCode": p.patient_central_code,
            "name": p.name,
            "surname": p.surname,
            "birthDate": p.birth_date,
            "status": p.status,
        }
        for p in rows
    ]
    return {"items": items}


@router.get("/emr/encounter/centralCode/{code}")
def encounter_by_central_code(code: str, db: Session = Depends(get_db)):
    """Encounter per central code. Se non trovato, ne restituisce uno sintetico."""
    enc = (
        db.query(Encounter)
        .filter(Encounter.encounter_central_code == code)
        .first()
    )
    if enc is not None:
        return {
            "encounterId": enc.encounter_id,
            "encounterCentralCode": enc.encounter_central_code,
            "patientCentralCode": enc.patient_central_code,
        }
    # Encounter sintetico
    return {
        "encounterId": f"enc-{uuid.uuid4().hex[:8]}",
        "encounterCentralCode": code,
        "patientCentralCode": "",
    }
