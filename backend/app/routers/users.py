"""Router utenti: /um/user"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AppUser
from ..schemas import UserSearchQuery
from ..search import get_query_field

router = APIRouter(tags=["users"])


@router.post("/um/user")
def search_users(q: UserSearchQuery, db: Session = Depends(get_db)):
    """Ricerca utenti per userUsernameLike (substring su username/displayName),
    ordina per username e applica limit."""
    like = get_query_field(q, "userUsernameLike")
    users = db.query(AppUser).all()

    items = [
        {
            "username": u.username,
            "displayName": u.display_name,
            "firstName": u.first_name,
            "lastName": u.last_name,
        }
        for u in users
    ]

    # Filtro substring case-insensitive su username/displayName
    if like:
        needle = str(like).lower()
        items = [
            it for it in items
            if needle in it["username"].lower() or needle in it["displayName"].lower()
        ]

    # Ordinamento per username
    items.sort(key=lambda it: it["username"].lower())

    total = len(items)

    # Paginazione (startIndex + limit)
    start = int(get_query_field(q, "startIndex", default=0) or 0)
    limit = int(get_query_field(q, "limit", default=20) or 20)
    if limit > 0:
        items = items[start:start + limit]
    else:
        items = items[start:]

    return {"items": items, "totalItemsNum": total}


@router.post("/um/role")
def search_roles(q: UserSearchQuery, db: Session = Depends(get_db)):
    """Ricerca gruppi/ruoli distinti (ricavati dai ruoli degli utenti).

    Usato dall'autocomplete dei "gruppi candidati" nel pannello proprietà BPMN
    (nel vecchio applicativo era l'endpoint um/role).
    """
    like = get_query_field(q, "roleDescriptionLike", "userUsernameLike")

    roles: set[str] = set()
    for u in db.query(AppUser).all():
        for r in (u.roles or "").split(","):
            r = r.strip()
            if r:
                roles.add(r)

    items = [{"name": r, "description": r} for r in sorted(roles)]

    if like:
        needle = str(like).lower()
        items = [it for it in items if needle in it["name"].lower()]

    total = len(items)

    start = int(get_query_field(q, "startIndex", default=0) or 0)
    limit = int(get_query_field(q, "limit", default=20) or 20)
    items = items[start:start + limit] if limit > 0 else items[start:]

    return {"items": items, "totalItemsNum": total}
