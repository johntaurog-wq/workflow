"""Helper generico per ordinamento e paginazione in memoria."""
from typing import Any, Callable


def get_query_field(query: Any, *names: str, default: Any = None) -> Any:
    """Estrae un campo dalla query (oggetto Pydantic o dict), provando piu' nomi."""
    for name in names:
        if isinstance(query, dict):
            if name in query and query[name] is not None:
                return query[name]
        else:
            val = getattr(query, name, None)
            if val is not None:
                return val
            # campi extra Pydantic finiscono in model_extra
            extra = getattr(query, "model_extra", None)
            if extra and name in extra and extra[name] is not None:
                return extra[name]
    return default


def _sort_specs(query: Any) -> list[tuple[str, str]]:
    """Ritorna lista (property, direction) da query.sortBy."""
    sort_by = get_query_field(query, "sortBy", default=[]) or []
    specs: list[tuple[str, str]] = []
    for s in sort_by:
        if isinstance(s, dict):
            prop = s.get("property")
            direction = s.get("direction") or "ASC"
        else:
            prop = getattr(s, "property", None)
            direction = getattr(s, "direction", None) or "ASC"
        if prop:
            specs.append((prop, str(direction).upper()))
    return specs


def paginate(
    rows: list[Any],
    query: Any,
    *,
    key_fn: Callable[[Any], Any] | None = None,
) -> dict:
    """Ordina (opzionale) e pagina una lista di dict gia' serializzati.

    Ritorna la forma standard {items, totalItemsNum, pageStartIndex, pageSize}.
    `rows` sono dict serializzati; l'ordinamento usa le property dei sortBy
    direttamente sui dict, salvo `key_fn` esplicita.
    """
    total = len(rows)

    # Ordinamento: applica i sortBy in ordine inverso per priorita' corretta.
    specs = _sort_specs(query)
    if specs:
        for prop, direction in reversed(specs):
            reverse = direction == "DESC"
            rows = sorted(
                rows,
                key=lambda r, p=prop: (_sort_key(r.get(p) if isinstance(r, dict) else getattr(r, p, None))),
                reverse=reverse,
            )
    elif key_fn is not None:
        rows = sorted(rows, key=key_fn)

    start = int(get_query_field(query, "startIndex", default=0) or 0)
    limit = int(get_query_field(query, "limit", default=20) or 20)
    page = rows[start:start + limit] if limit > 0 else rows[start:]

    return {
        "items": page,
        "totalItemsNum": total,
        "pageStartIndex": start,
        "pageSize": limit,
    }


def _sort_key(value: Any):
    """Chiave di ordinamento robusta a None e tipi misti."""
    if value is None:
        return (0, "")
    if isinstance(value, (int, float)):
        return (1, value)
    return (2, str(value).lower())
