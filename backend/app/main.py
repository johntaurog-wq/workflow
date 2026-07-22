"""Applicazione FastAPI: CORS, create_all, seed all'avvio, include dei router."""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .db import Base, SessionLocal, engine
from .routers import adt, processes, registration, tasks, users
from .seed import seed

# Cartella del FE buildato in produzione (nuovo builder → sottocartella browser).
FE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "workflow-app", "dist", "workflow-app", "browser")
)
# Prefissi API da NON servire come SPA (li gestiscono i router / FastAPI).
_API_PREFIXES = ("wf/", "um/", "adt/", "emr/", "health", "docs", "redoc", "openapi.json")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Crea le tabelle (idempotente) e popola il seed se il DB e' vuoto.
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Workflow Backend", version="1.0.0", lifespan=lifespan)

# CORS aperto: il FE gira su http://localhost:4300
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=False,
)

# Router
app.include_router(tasks.router)
app.include_router(processes.router)
app.include_router(registration.router)
app.include_router(users.router)
app.include_router(adt.router)


@app.get("/health")
def health():
    return {"status": "ok"}


# --- Serve il FE buildato (roadmap #36): stessa origine di API, SPA fallback. ---
# Attivo SOLO se esiste una build in FE_DIR (in dev con ng serve non c'è → no-op).
if os.path.isdir(FE_DIR):

    _FE_ROOT = os.path.realpath(FE_DIR)

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        # le API sono già state registrate prima e hanno la precedenza; qui si
        # serve un file statico se esiste, altrimenti index.html (deep-link SPA).
        if full_path.startswith(_API_PREFIXES):
            raise HTTPException(status_code=404, detail="Not found")
        # containment check: blocca il path traversal (es. ../../etc/passwd)
        candidate = os.path.realpath(os.path.join(_FE_ROOT, full_path))
        if (
            full_path
            and (candidate == _FE_ROOT or candidate.startswith(_FE_ROOT + os.sep))
            and os.path.isfile(candidate)
        ):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_FE_ROOT, "index.html"))
