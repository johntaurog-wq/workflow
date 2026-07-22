"""Setup SQLAlchemy: engine, SessionLocal, Base e dependency get_db."""
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE_URL

# Engine SQLAlchemy 2. Default SQLite (zero-config); PostgreSQL (psycopg v3) se
# DATABASE_URL punta a postgres. Con SQLite serve check_same_thread=False perché
# FastAPI serve le richieste su thread diversi.
_connect_args = (
    {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
)
engine = create_engine(
    DATABASE_URL, pool_pre_ping=True, future=True, connect_args=_connect_args
)

# Factory di sessioni
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


class Base(DeclarativeBase):
    """Base dichiarativa per i modelli."""
    pass


def get_db():
    """Dependency FastAPI: fornisce una sessione e la chiude a fine richiesta.

    In caso di eccezione fa rollback per non lasciare la transazione aperta
    (sessione sporca), poi rilancia.
    """
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
